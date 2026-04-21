'use strict'
const cds = require('@sap/cds')

// Maps OData entity name → CDS entity definition name in S4Mock namespace
const ENTITY_MAP = {
  'A_BusinessPartner':     'S4Mock.BusinessPartner',
  'A_BusinessPartnerBank': 'S4Mock.BusinessPartnerBank',
  'A_SupplierInvoice':     'S4Mock.SupplierInvoice',
}

/**
 * Fetches all records for an S/4 OData entity from the local mock DB.
 * filter:    optional equality filter string "Field eq 'value'"
 * deltaFrom: optional Date — only records with LastChangeDateTime >= deltaFrom
 */
async function fetchEntity(entityName, { filter, deltaFrom } = {}) {
  const entityKey = ENTITY_MAP[entityName]
  if (!entityKey) throw new Error(`Unknown S4 entity: ${entityName}`)

  const db    = await cds.connect.to('db')
  const defs  = cds.model?.definitions ?? {}
  const Entity = defs[entityKey]
  if (!Entity) throw new Error(`CDS entity not loaded: ${entityKey}`)

  let rows = await db.run(SELECT.from(Entity))
  if (!Array.isArray(rows)) rows = []

  // Simple equality filter (in-process): "Field eq 'value'"
  if (filter) {
    const m = filter.match(/^(\w+)\s+eq\s+'([^']*)'$/)
    if (m) {
      const [, field, value] = m
      rows = rows.filter(r => r[field] === value)
    }
  }

  // Delta filter
  if (deltaFrom) {
    const cutoff = deltaFrom instanceof Date ? deltaFrom : new Date(deltaFrom)
    rows = rows.filter(r => {
      if (!r.LastChangeDateTime) return false
      return new Date(r.LastChangeDateTime) >= cutoff
    })
  }

  return rows
}

module.exports = { fetchEntity }
