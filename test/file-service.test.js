'use strict'
const cds = require('@sap/cds')
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')

process.env.LAP_URL = 'mock'

const EXTRACTION_BASE = '/odata/v4/api/extraction'
const OP = { auth: { username: 'operator1', password: '' } }

const SCENARIO_ID = 'b0000000-0000-0000-0000-000000000001'
const RUN_ACTION  = `${EXTRACTION_BASE}/ScenarioActions(ID=${SCENARIO_ID})/ExtractionService.runExtraction`

describe('FileService', () => {
  const app = cds.test(__dirname + '/..', '--with-mocks')

  async function runExtraction() {
    const res = await app.post(RUN_ACTION, { dryRun: false }, OP)
    assert.equal(res.status, 200, `runExtraction failed: ${JSON.stringify(res.data)}`)
    return res.data
  }

  it('FS-01: GET /available returns runs with PENDING_INGEST status', async () => {
    const run = await runExtraction()
    assert.equal(run.status_code, 'COMPLETED')

    const res = await app.get('/api/executions/available')
    assert.equal(res.status, 200)
    const { executions } = res.data
    assert.ok(Array.isArray(executions), 'executions should be an array')
    assert.ok(executions.length > 0, 'Should have at least one available execution')

    const exec = executions.find(e => e.id === run.ID)
    assert.ok(exec, 'Our run should appear in available list')
    assert.ok(exec.scenarioName, 'Should have scenarioName')
    assert.ok(exec.files.length > 0, 'Should have at least one CSV file')
    assert.ok(exec.files.every(f => f.name.startsWith('nodes_')), 'All files should be node CSVs')
    assert.ok(exec.files.every(f => f.url.includes(run.ID)), 'URLs should contain run ID')
  })

  it('FS-02: GET /files/:filename returns text/csv with id column header', async () => {
    const run = await runExtraction()

    const avail = await app.get('/api/executions/available')
    const exec = avail.data.executions.find(e => e.id === run.ID)
    assert.ok(exec?.files.length > 0, 'Need files to download')

    const file = exec.files[0]
    const res = await app.get(`/api/executions/${run.ID}/files/${file.name}`)
    assert.equal(res.status, 200)

    const body = typeof res.data === 'string' ? res.data : String(res.data)
    const firstLine = body.split('\n')[0]
    assert.ok(firstLine.startsWith('id'), `CSV header should start with 'id', got: ${firstLine}`)
  })

  it('FS-03: GET /files/:filename returns 404 for unknown file', async () => {
    const run = await runExtraction()
    try {
      await app.get(`/api/executions/${run.ID}/files/nodes_Unknown.csv`)
      assert.fail('Expected 404')
    } catch (err) {
      const status = err.response?.status ?? err.status
      assert.equal(status, 404)
    }
  })

  it('FS-04: POST /mark-ingested returns 204 and removes run from available', async () => {
    const run = await runExtraction()

    const markRes = await app.post(`/api/executions/${run.ID}/mark-ingested`, {
      ingestedAt: new Date().toISOString(),
      nodesIngested: run.totalExtracted
    })
    assert.equal(markRes.status, 204)

    const avail = await app.get('/api/executions/available')
    const stillThere = avail.data.executions?.find(e => e.id === run.ID)
    assert.ok(!stillThere, 'Run should no longer appear in available after mark-ingested')
  })

  it('FS-05: POST /mark-ingested returns 404 for unknown run ID', async () => {
    try {
      await app.post('/api/executions/00000000-0000-0000-0000-000000000000/mark-ingested', {})
      assert.fail('Expected 404')
    } catch (err) {
      const status = err.response?.status ?? err.status
      assert.equal(status, 404)
    }
  })

  it('FS-06: dry-run does NOT create available files', async () => {
    const before = await app.get('/api/executions/available')
    const countBefore = before.data.executions?.length ?? 0

    const run = await app.post(RUN_ACTION, { dryRun: true }, OP)
    assert.equal(run.data.status_code, 'COMPLETED')

    const after = await app.get('/api/executions/available')
    const countAfter = after.data.executions?.length ?? 0

    assert.equal(countAfter, countBefore, 'dry-run should not add entries to available list')
  })
})
