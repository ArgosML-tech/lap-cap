'use strict'
const cds = require('@sap/cds')
const { executeRunExtraction } = require('./lib/run-extraction')

module.exports = cds.service.impl(async function (srv) {
  const { ExtractionScenarios } = srv.entities

  srv.on('runExtraction', ExtractionScenarios, async (req) => {
    const scenarioId = req.params[0]?.ID ?? req.params[0]
    return executeRunExtraction(scenarioId, req.data, req)
  })
})
