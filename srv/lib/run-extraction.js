'use strict'
const cds = require('@sap/cds')
const { fetchEntity }  = require('./s4-client')
const { transform }    = require('./transformer')
const { prepareFiles } = require('./lap-client')
const { computeDeltaFrom } = require('./delta')

async function executeRunExtraction (scenarioId, { dryRun = false, deltaFrom: deltaFromParam }, req) {
  const db = await cds.connect.to('db')
  const {
    'lap.integration.ExtractionScenario':    Scenario,
    'lap.integration.ExtractionRun':         Run,
    'lap.integration.ExtractionRunLog':      RunLog,
    'lap.integration.ExtractionRunFile':     RunFile,
    'lap.integration.PublicationResult':     PubResult,
    'lap.integration.BusinessObjectMapping': Mapping
  } = cds.entities

  const scenario = await db.run(SELECT.one.from(Scenario).where({ ID: scenarioId }))
  if (!scenario) return req.reject(404, `Scenario ${scenarioId} not found`)

  const mappings = await db.run(
    SELECT.from(Mapping)
      .where({ scenario_ID: scenarioId, active: true })
      .orderBy('sortOrder')
  )

  const runId = cds.utils.uuid()
  await db.run(INSERT.into(Run).entries({
    ID: runId,
    scenario_ID: scenarioId,
    status_code: 'RUNNING',
    triggerType: 'MANUAL',
    triggeredBy: req.user?.id || 'system',
    startedAt: new Date().toISOString(),
    deltaFrom: computeDeltaFrom(scenario, deltaFromParam)?.toISOString() ?? null
  }))

  const deltaFrom = deltaFromParam ? new Date(deltaFromParam) : null
  const nodes = []
  const logEntries = []
  let totalExtracted = 0
  let totalFailed = 0

  for (const mapping of mappings) {
    if (mapping.lapOutputType !== 'node') continue
    try {
      const records = await fetchEntity(mapping.s4ODataEntity, {
        filter: mapping.s4FilterExpr || undefined,
        deltaFrom: deltaFrom || undefined
      })
      for (const record of records) {
        try {
          nodes.push(transform(mapping, record))
          totalExtracted++
        } catch (err) {
          totalFailed++
          logEntries.push({
            ID: cds.utils.uuid(), run_ID: runId, level: 'ERROR',
            mappingRef: mapping.s4ODataEntity,
            message: `Transform error: ${err.message}`,
            recordRef: String(record[Object.keys(record)[0]])
          })
        }
      }
      logEntries.push({
        ID: cds.utils.uuid(), run_ID: runId, level: 'INFO',
        mappingRef: mapping.s4ODataEntity,
        message: `Extracted ${records.length} records from ${mapping.s4ODataEntity}`
      })
    } catch (err) {
      totalFailed++
      logEntries.push({
        ID: cds.utils.uuid(), run_ID: runId, level: 'ERROR',
        mappingRef: mapping.s4ODataEntity,
        message: `Fetch error: ${err.message}`
      })
    }
  }

  let pubData
  let finalStatus = 'COMPLETED'
  let errorSummary = null
  let ingestStatus = null

  try {
    const { csvFiles } = await prepareFiles({ nodes })

    if (!dryRun && csvFiles.length > 0) {
      for (const { filename, content } of csvFiles) {
        await db.run(INSERT.into(RunFile).entries({
          ID: cds.utils.uuid(),
          run_ID: runId,
          filename,
          content,
          contentType: 'text/csv'
        }))
      }
      ingestStatus = 'PENDING_INGEST'
    }

    pubData = {
      lapSessionId:   null,
      nodesPublished: dryRun ? 0 : nodes.length,
      edgesPublished: 0,
      nodesRejected:  0,
      edgesRejected:  0,
      lapResponse: JSON.stringify({ staged: !dryRun, filesCount: dryRun ? 0 : csvFiles.length, dryRun })
    }
  } catch (err) {
    finalStatus = 'FAILED'
    errorSummary = err.message
    pubData = {
      lapSessionId: null,
      nodesPublished: 0, edgesPublished: 0,
      nodesRejected: 0, edgesRejected: 0,
      lapResponse: JSON.stringify({ error: err.message })
    }
    logEntries.push({
      ID: cds.utils.uuid(), run_ID: runId, level: 'ERROR',
      mappingRef: 'STAGE_FILES',
      message: `File staging failed: ${err.message}`
    })
  }

  const finishedAt = new Date().toISOString()

  await db.run(
    UPDATE(Run).set({
      status_code: finalStatus, finishedAt,
      totalExtracted,
      totalPublished: pubData.nodesPublished,
      totalFailed, errorSummary,
      ingestStatus
    }).where({ ID: runId })
  )

  if (logEntries.length) await db.run(INSERT.into(RunLog).entries(logEntries))

  await db.run(INSERT.into(PubResult).entries({
    ID: cds.utils.uuid(), run_ID: runId,
    lapSessionId: null,
    mode: 'staged', dryRun,
    lapResponse: pubData.lapResponse,
    nodesPublished: pubData.nodesPublished,
    edgesPublished: 0,
    nodesRejected:  0,
    edgesRejected:  0,
    publishedAt: finishedAt
  }))

  await db.run(
    UPDATE(Scenario).set({ lastRunAt: finishedAt, lastRunStatus: finalStatus })
      .where({ ID: scenarioId })
  )

  return db.run(SELECT.one.from(Run).where({ ID: runId }))
}

module.exports = { executeRunExtraction }
