'use strict'
const cds = require('@sap/cds')
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')

process.env.LAP_URL = 'mock'

const BASE    = '/odata/v4/api/extraction'
const OP      = { auth: { username: 'operator1', password: '' } }
const ADMIN   = { auth: { username: 'admin1',    password: '' } }
const AUDITOR = { auth: { username: 'auditor1',  password: '' } }

describe('ExtractionService', () => {
  const app = cds.test(__dirname + '/..', '--with-mocks')

  const SCENARIO_ID = 'b0000000-0000-0000-0000-000000000001'
  const RUN_ACTION  = `${BASE}/ScenarioActions(ID=${SCENARIO_ID})/ExtractionService.runExtraction`

  it('EX-01: runExtraction returns a completed run with extracted records', async () => {
    const res = await app.post(RUN_ACTION, { dryRun: false }, OP)
    assert.equal(res.status, 200)
    const run = res.data
    assert.equal(run.status_code, 'COMPLETED', 'Run should be COMPLETED')
    assert.ok(run.totalExtracted > 0, `Expected extracted records > 0, got ${run.totalExtracted}`)
    assert.ok(run.totalPublished > 0, `Expected published > 0, got ${run.totalPublished}`)
    assert.equal(run.totalFailed, 0, 'No failures expected')
  })

  it('EX-02: dry-run completes without publishing', async () => {
    const res = await app.post(RUN_ACTION, { dryRun: true }, ADMIN)
    assert.equal(res.status, 200)
    const run = res.data
    assert.equal(run.status_code, 'COMPLETED')
    assert.ok(run.totalExtracted > 0)

    // Verify PublicationResult has dryRun=true
    const pubs = await app.get(
      `${BASE}/PublicationResults?$filter=run_ID eq '${run.ID}'`, ADMIN
    )
    const pub = pubs.data.value.find(p => p.run_ID === run.ID)
    assert.ok(pub, 'PublicationResult should exist')
    assert.equal(pub.dryRun, true)
  })

  it('EX-03: delta extraction with far-future deltaFrom returns fewer records', async () => {
    const full = await app.post(RUN_ACTION, { dryRun: false }, OP)
    assert.equal(full.status, 200)
    const fullCount = full.data.totalExtracted

    const delta = await app.post(RUN_ACTION,
      { dryRun: false, deltaFrom: '2030-01-01T00:00:00Z' }, OP)
    assert.equal(delta.status, 200)
    assert.ok(delta.data.totalExtracted < fullCount,
      `Delta (${delta.data.totalExtracted}) should be < full (${fullCount})`)
  })

  it('EX-04: auditor cannot call runExtraction', async () => {
    try {
      await app.post(RUN_ACTION, { dryRun: false }, AUDITOR)
      assert.fail('Expected 403')
    } catch (err) {
      const status = err.response?.status ?? err.status
      assert.ok([403, 401].includes(status), `Expected 403/401, got ${status}`)
    }
  })

  it('EX-05: anonymous cannot access ExtractionService', async () => {
    try {
      await app.get(`${BASE}/ExtractionScenarios`)
      assert.fail('Expected 401')
    } catch (err) {
      const status = err.response?.status ?? err.status
      assert.ok([401, 403].includes(status), `Expected 401/403, got ${status}`)
    }
  })

  it('EX-06: getScenarioDashboard returns at least one scenario', async () => {
    const res = await app.get(`${BASE}/getScenarioDashboard()`, OP)
    assert.equal(res.status, 200)
    const items = res.data.value
    assert.ok(Array.isArray(items) && items.length > 0, 'Dashboard should have items')
    assert.ok(items[0].scenarioId, 'Dashboard item should have scenarioId')
  })

  it('EX-07: ExtractionRuns are readable by operator after runExtraction', async () => {
    await app.post(RUN_ACTION, { dryRun: false }, OP)
    const res = await app.get(`${BASE}/ExtractionRuns`, OP)
    assert.equal(res.status, 200)
    assert.ok(res.data.value.length > 0, 'Should have at least one run')
  })
})
