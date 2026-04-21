'use strict'

function nodesToCsv(nodes) {
  if (!nodes.length) return 'id\n'
  const propKeys = [...new Set(nodes.flatMap(n => Object.keys(n.properties)))]
  const cols = ['id', ...propKeys]
  const header = cols.join(',')
  const rows = nodes.map(n =>
    cols.map(k => {
      const val = k === 'id' ? n.uuid : (n.properties[k] ?? '')
      return `"${String(val).replace(/"/g, '""')}"`
    }).join(',')
  )
  return [header, ...rows].join('\n')
}

async function prepareFiles({ nodes }) {
  const csvFiles = []
  const nodesByType = {}
  for (const node of nodes) {
    if (!nodesByType[node.type]) nodesByType[node.type] = []
    nodesByType[node.type].push(node)
  }
  for (const [nodeType, typeNodes] of Object.entries(nodesByType)) {
    csvFiles.push({
      filename: `nodes_${nodeType}.csv`,
      content: nodesToCsv(typeNodes)
    })
  }
  return { csvFiles }
}

module.exports = { prepareFiles }
