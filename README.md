# lap-cap

SAP CAP integration layer between S/4HANA and Link Analysis Platform (LAP).

## Overview

Extracts entities from S/4HANA, transforms them into node CSVs, and makes them available for LAP to ingest via its own wizard. LAP's AI analyses the data and proposes nodes, relationships and risks; the LAP admin reviews and publishes.

### Services

| Service | Path | Roles |
|---|---|---|
| AdminService | `/odata/v4/api/admin` | IntegrationAdmin |
| ExtractionService | `/odata/v4/api/extraction` | IntegrationAdmin, IntegrationOperator |
| File API | `/api/executions/...` | No auth (consumed by LAP) |

Fiori Elements UI at `/app/integration-admin-ui`.

## Prerequisites

- Node.js 20+
- `@sap/cds-dk` globally installed (`npm i -g @sap/cds-dk`)

## Getting started

```bash
npm install
npm start          # cds watch on port 4004
```

### Test users (mock auth)

| User | Password | Role |
|---|---|---|
| `admin1` | _(empty)_ | IntegrationAdmin |
| `operator1` | _(empty)_ | IntegrationOperator |
| `auditor1` | _(empty)_ | IntegrationAuditor |

## Running tests

```bash
npm test
```

21 tests: 8 admin (AD-01…AD-08) + 7 extraction (EX-01…EX-07) + 6 file service (FS-01…FS-06). All tests run with an in-memory SQLite DB.

## Integration flow with LAP

After `runExtraction` completes, LAP-CAP stages the extracted data as CSV files (one per node type). LAP polls for available executions and loads them into its wizard.

```
runExtraction → nodes extracted → CSVs staged in DB
                                        ↓
                      LAP: GET /api/executions/available
                      LAP: GET /api/executions/:id/files/:name
                      LAP: wizard (AI proposes nodes/relations/risks)
                      LAP: admin reviews and publishes
                      LAP: POST /api/executions/:id/mark-ingested
```

### File API endpoints (consumed by LAP)

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/executions/available` | List runs pending ingestion |
| `GET` | `/api/executions/:id/files/:filename` | Download a node CSV |
| `POST` | `/api/executions/:id/mark-ingested` | Mark run as ingested (returns 204) |

No authentication required. See `docs/integracion-lap-cap-lap.md` for the full integration spec.

## Fiori preview

With the server running:

```
http://localhost:4004/$fiori-preview/AdminService/ExtractionScenarios
```

Log in with `admin1` and empty password. From the Scenario Object Page you can trigger **Run Extraction** and navigate to the Runs tab to monitor results.

## Project structure

```
lap-cap/
├── db/
│   ├── schema.cds          # Domain model (namespace lap.integration)
│   ├── s4mock.cds          # S/4 mock entities (deployed to SQLite)
│   └── data/               # Seed CSVs (code lists + S4Mock records)
├── srv/
│   ├── admin-service.cds
│   ├── extraction-service.cds
│   ├── extraction-service.js
│   └── lib/
│       ├── s4-client.js    # In-process S/4 reader (SQLite mock)
│       ├── transformer.js  # S/4 → LAP node mapping
│       ├── lap-client.js   # CSV generation (prepareFiles)
│       ├── delta.js        # Delta window computation
│       └── resilience.js   # withRetry + withTimeout
├── server.js               # Custom HTTP routes for File API
├── app/
│   └── integration-admin-ui/
│       ├── annotations.cds
│       └── webapp/         # SAP Fiori Elements app (UI5 1.120+)
├── docs/
│   └── integracion-lap-cap-lap.md  # Integration spec for LAP agent
└── test/
    ├── admin.test.js
    ├── extraction.test.js
    └── file-service.test.js
```

## Known limitations

- **S/4 mock only:** `s4-client.js` reads from SQLite; real OData destination integration is out of scope for this MVP.
- **CSV storage in SQLite:** Node CSVs are stored as `LargeString` blobs in the in-memory DB. For BTP production, replace with Object Store (see `docs/integracion-lap-cap-lap.md` section 7).
