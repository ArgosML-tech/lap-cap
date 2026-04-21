'use strict'

/**
 * Transforms a raw S/4 record into a LAP node or edge payload.
 * mapping: BusinessObjectMapping row with fieldMappings JSON string
 * record: raw row from S4 mock DB
 */
function transform(mapping, record) {
  let fieldMap
  try {
    fieldMap = typeof mapping.fieldMappings === 'string'
      ? JSON.parse(mapping.fieldMappings)
      : mapping.fieldMappings
  } catch {
    throw new Error(`Invalid fieldMappings JSON in mapping ${mapping.ID}`)
  }

  const properties = {}
  for (const [s4Field, lapField] of Object.entries(fieldMap)) {
    if (lapField === 'uuid') continue // uuid is set below
    const val = record[s4Field]
    if (val !== undefined && val !== null) properties[lapField] = String(val)
  }

  // Determine the UUID field from fieldMappings (mapped to 'uuid')
  const uuidEntry = Object.entries(fieldMap).find(([, v]) => v === 'uuid')
  const uuidField = uuidEntry ? uuidEntry[0] : null
  const uuid = uuidField ? String(record[uuidField] ?? '') : String(record[Object.keys(record)[0]])

  const item = {
    uuid,
    type: mapping.lapTypeName,
    properties,
    metadata: { source: 'S4HANA', extractedAt: new Date().toISOString() }
  }

  if (mapping.lapOutputType === 'edge') {
    // Edges need source_id and target_id from properties
    item.source_id = properties.sourceId || properties.vendorId || ''
    item.target_id = uuid
    item.relation_type = mapping.lapTypeName
    delete item.type
  }

  return item
}

/**
 * Builds edge records linking vendors to their bank accounts and invoices.
 * nodes: array of transformed LAP nodes (all mappings)
 */
function buildEdges(nodes) {
  const edges = []
  const vendors = nodes.filter(n => n.type === 'Vendor')
  const banks   = nodes.filter(n => n.type === 'BankAccount')
  const invoices = nodes.filter(n => n.type === 'Invoice')

  // VENDOR_HAS_BANK
  for (const bank of banks) {
    const vendorId = bank.properties.vendorId
    if (vendorId) {
      edges.push({
        uuid: `edge-${vendorId}-BANK-${bank.uuid}`,
        source_id: vendorId,
        target_id: bank.uuid,
        relation_type: 'VENDOR_HAS_BANK',
        properties: {},
        metadata: { source: 'S4HANA' }
      })
    }
  }

  // VENDOR_HAS_INVOICE
  for (const inv of invoices) {
    const vendorId = inv.properties.vendorId
    if (vendorId) {
      edges.push({
        uuid: `edge-${vendorId}-INV-${inv.uuid}`,
        source_id: vendorId,
        target_id: inv.uuid,
        relation_type: 'VENDOR_HAS_INVOICE',
        properties: {},
        metadata: { source: 'S4HANA' }
      })
    }
  }

  return edges
}

module.exports = { transform, buildEdges }
