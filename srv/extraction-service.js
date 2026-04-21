'use strict'
const cds = require('@sap/cds')
const { executeRunExtraction } = require('./lib/run-extraction')

module.exports = cds.service.impl(async function (srv) {
  const { ScenarioActions } = srv.entities

  const db = await cds.connect.to('db')
  const {
    'lap.integration.ExtractionScenario': Scenario,
    'lap.integration.ExtractionRun':      Run
  } = cds.entities

  // ─── runExtraction ────────────────────────────────────────────────────────

  srv.on('runExtraction', ScenarioActions, async (req) => {
    const scenarioId = req.params[0]?.ID ?? req.params[0]
    return executeRunExtraction(scenarioId, req.data, req)
  })

  // ─── republish ────────────────────────────────────────────────────────────

  srv.on('republish', ScenarioActions, async (req) => {
    const { runId, dryRun = false } = req.data

    const run = await db.run(SELECT.one.from(Run).where({ ID: runId }))
    if (!run) return req.reject(404, `Run ${runId} not found`)
    if (run.status_code !== 'FAILED' && run.status_code !== 'PARTIAL') {
      return req.reject(409, `Cannot republish run in status ${run.status_code}`)
    }

    // Re-run extraction for this run's scenario
    const scenarioId = run.scenario_ID
    return srv.send({ event: 'runExtraction', entity: 'ScenarioActions',
      params: [{ ID: scenarioId }], data: { dryRun, deltaFrom: run.deltaFrom } })
  })

  // ─── getScenarioDashboard ─────────────────────────────────────────────────

  srv.on('getScenarioDashboard', async (req) => {
    const scenarios = await db.run(
      SELECT.from(Scenario).columns('ID', 'name', 'vertical_code', 'lastRunAt', 'lastRunStatus')
    )

    const result = []
    for (const s of scenarios) {
      const countRow = await db.run(
        SELECT.one.from(Run).columns('count(*) as count').where({ scenario_ID: s.ID })
      )
      const count = countRow?.count ?? 0
      result.push({
        scenarioId:    s.ID,
        scenarioName:  s.name,
        vertical:      s.vertical_code,
        lastRunAt:     s.lastRunAt,
        lastRunStatus: s.lastRunStatus,
        totalRuns:     Number(count)
      })
    }
    return result
  })
})
