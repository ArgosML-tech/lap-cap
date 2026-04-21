'use strict'
const cds = require('@sap/cds')
const { SELECT, UPDATE, INSERT } = cds.ql

cds.on('bootstrap', app => {
  app.get('/api/executions/available', async (req, res) => {
    try {
      const db = await cds.connect.to('db')
      const Run      = cds.entities['lap.integration.ExtractionRun']
      const RunFile  = cds.entities['lap.integration.ExtractionRunFile']
      const Scenario = cds.entities['lap.integration.ExtractionScenario']

      const runs = await db.run(
        SELECT.from(Run)
          .columns('ID', 'scenario_ID', 'finishedAt', 'totalExtracted')
          .where({ ingestStatus: 'PENDING_INGEST' })
      )

      const executions = []
      for (const run of runs) {
        const scenario = await db.run(
          SELECT.one.from(Scenario).columns('name').where({ ID: run.scenario_ID })
        )
        const files = await db.run(
          SELECT.from(RunFile).columns('filename').where({ run_ID: run.ID })
        )
        executions.push({
          id: run.ID,
          scenarioName: scenario?.name ?? 'Unknown',
          completedAt: run.finishedAt,
          totalExtracted: run.totalExtracted,
          files: files.map(f => ({
            name: f.filename,
            url: `/api/executions/${run.ID}/files/${f.filename}`
          }))
        })
      }

      res.json({ executions })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  app.get('/api/executions/:id/files/:filename', async (req, res) => {
    try {
      const db = await cds.connect.to('db')
      const RunFile = cds.entities['lap.integration.ExtractionRunFile']

      const file = await db.run(
        SELECT.one.from(RunFile)
          .where({ run_ID: req.params.id, filename: req.params.filename })
      )

      if (!file) return res.status(404).json({ error: 'File not found' })

      res.setHeader('Content-Type', 'text/csv')
      res.setHeader('Content-Disposition', `attachment; filename="${req.params.filename}"`)
      res.send(file.content)
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  app.post('/api/executions/:id/mark-ingested', async (req, res) => {
    try {
      const db = await cds.connect.to('db')
      const Run = cds.entities['lap.integration.ExtractionRun']

      const run = await db.run(SELECT.one.from(Run).where({ ID: req.params.id }))
      if (!run) return res.status(404).json({ error: 'Run not found' })

      await db.run(
        UPDATE(Run).set({
          ingestStatus: 'INGESTED',
          ingestedAt: req.body?.ingestedAt ?? new Date().toISOString()
        }).where({ ID: req.params.id })
      )

      res.status(204).send()
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })
})

module.exports = cds.server
