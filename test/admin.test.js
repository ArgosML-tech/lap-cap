'use strict'
const cds = require('@sap/cds')
const { describe, it } = require('node:test')
const assert = require('node:assert/strict')

process.env.LAP_URL = 'mock'

const BASE = '/odata/v4/api/admin'
const ADMIN = { auth: { username: 'admin1', password: '' } }

describe('AdminService', () => {
  const app = cds.test(__dirname + '/..', '--with-mocks')

  const SOURCE_SYSTEM_ID = 'a0000000-0000-0000-0000-000000000001'

  it('AD-01: admin can read SourceSystems', async () => {
    const res = await app.get(`${BASE}/SourceSystems`, ADMIN)
    assert.equal(res.status, 200)
    assert.ok(res.data.value.length > 0, 'Should have at least one SourceSystem from seed data')
  })

  it('AD-02: admin can create a new SourceSystem', async () => {
    const res = await app.post(`${BASE}/SourceSystems`, {
      name: 'Test S4 System',
      baseUrl: 'http://test.s4.local',
      authType: 'BASIC',
      apiUser: 'testuser',
      active: true
    }, ADMIN)
    assert.equal(res.status, 201)
    assert.equal(res.data.name, 'Test S4 System')
    assert.ok(res.data.ID, 'Should have generated ID')
  })

  it('AD-03: admin can create an ExtractionScenario', async () => {
    const res = await app.post(`${BASE}/ExtractionScenarios`, {
      sourceSystem_ID: SOURCE_SYSTEM_ID,
      vertical_code: 'DUE_DILIGENCE',
      name: 'Due Diligence Test',
      active: true
    }, ADMIN)
    assert.equal(res.status, 201)
    assert.equal(res.data.name, 'Due Diligence Test')
  })

  it('AD-04: admin can create a BusinessObjectMapping', async () => {
    // bypass_draft: true creates active entity directly via POST
    const scenarioRes = await app.post(`${BASE}/ExtractionScenarios`, {
      sourceSystem_ID: SOURCE_SYSTEM_ID,
      name: 'Mapping Test Scenario',
      active: true
    }, ADMIN)
    assert.equal(scenarioRes.status, 201)
    const scenarioId = scenarioRes.data.ID

    // BusinessObjectMappings is a draft child of ExtractionScenarios; must be
    // created through the root entity navigation, not via direct POST to the set.
    const res = await app.post(
      `${BASE}/ExtractionScenarios(ID=${scenarioId},IsActiveEntity=true)/mappings`,
      {
        s4ObjectType_code: 'SUPPLIER',
        s4ODataEntity: 'A_BusinessPartner',
        s4FilterExpr: "BusinessPartnerCategory eq '2'",
        lapOutputType: 'node',
        lapTypeName: 'Vendor',
        fieldMappings: '{"BusinessPartner":"uuid","BusinessPartnerFullName":"name"}',
        sortOrder: 1,
        active: true
      },
      ADMIN
    )
    // POST via navigation returns 201 or 204 depending on CAP version
    assert.ok([201, 204].includes(res.status), `Expected 201/204, got ${res.status}`)
    if (res.status === 201) assert.equal(res.data.lapTypeName, 'Vendor')
  })

  it('AD-05: admin can read S4ObjectTypes catalog', async () => {
    const res = await app.get(`${BASE}/S4ObjectTypes`, ADMIN)
    assert.equal(res.status, 200)
    const codes = res.data.value.map(v => v.code)
    assert.ok(codes.includes('SUPPLIER'), 'Should have SUPPLIER')
    assert.ok(codes.includes('BANK_ACCOUNT'), 'Should have BANK_ACCOUNT')
  })

  it('AD-06: admin can read RiskVerticals catalog', async () => {
    const res = await app.get(`${BASE}/RiskVerticals`, ADMIN)
    assert.equal(res.status, 200)
    assert.ok(res.data.value.length >= 3, 'Should have at least 3 risk verticals')
  })

  it('AD-07: operator cannot access AdminService', async () => {
    try {
      await app.get(`${BASE}/SourceSystems`, { auth: { username: 'operator1', password: '' } })
      assert.fail('Expected 403')
    } catch (err) {
      const status = err.response?.status ?? err.status
      assert.ok([403, 401].includes(status), `Expected 403/401, got ${status}`)
    }
  })

  it('AD-08: anonymous cannot access AdminService', async () => {
    try {
      await app.get(`${BASE}/SourceSystems`)
      assert.fail('Expected 401')
    } catch (err) {
      const status = err.response?.status ?? err.status
      assert.ok([401, 403].includes(status), `Expected 401/403, got ${status}`)
    }
  })
})
