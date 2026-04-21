# Plan de trabajo — SAP CAP Integration Suite for Link Analysis (lap-cap)

**Versión:** 0.1 — Documento de trabajo  
**Fecha:** 2026-04-19  
**Spec fuente:** `D:\diazr\Documents\Editor\files\from kindle\link-analysis-platform\docs\SAP-S4-LAP-Integration-Spec.md`  
**Proyecto destino:** `C:\Users\diazr\workspace\cap-agent\newproj-cap\lap-cap\`  
**LAP platform:** `D:\diazr\Documents\Editor\files\from kindle\link-analysis-platform\`

---

## 1. Qué construye este proyecto

Una aplicación **SAP CAP** que actúa como capa de integración gobernada entre **SAP S/4HANA** y la **Link Analysis Platform (LAP)**. No es un connector genérico: es un motor de extracción semántica configurable por escenario de riesgo.

```
S/4HANA (OData)
      │
      │  SAP Cloud SDK / mocked local
      ▼
┌─────────────────────────┐
│    lap-cap (CAP app)    │
│                         │
│  ExtractionScenario     │  ← configuración del escenario
│  BusinessObjectMapping  │  ← reglas de transformación S/4 → LAP
│  ExtractionRun          │  ← bitácora de ejecuciones
│  PublicationResult      │  ← estado de entrega en LAP
│                         │
│  handlers: extract      │  ← lee S/4, transforma, pagina
│  handlers: publish      │  ← POST a LAP REST API
└─────────────────────────┘
      │
      │  REST + JWT
      ▼
LAP Platform (localhost:3000)
  POST /api/ingest/wizard/confirm
  POST /api/analysis/session/:id/confirm
```

---

## 2. Arquitectura de la aplicación CAP

### 2.1 Dos servicios CDS

| Servicio | Path | Rol | Descripción |
|---|---|---|---|
| `AdminService` | `/api/admin` | `IntegrationAdmin` | CRUD de SourceSystems, Scenarios y Mappings |
| `ExtractionService` | `/api/extraction` | `IntegrationOperator`, `IntegrationAdmin` | Ejecutar extracciones, ver runs, publicar a LAP |

**Decisión:** dos servicios porque el perfil que configura (Admin) y el que opera (Operator) son distintos. Un analista no debe poder alterar los mappings mientras ejecuta un run.

### 2.2 Modelo de dominio (`db/schema.cds`)

```
namespace lap.integration;

SourceSystem           ← sistema S/4 de origen (URL, credenciales ref, tipo)
ExtractionScenario     ← escenario (Third-Party Risk, Conflict of Interest...)
BusinessObjectMapping  ← regla: qué objeto S/4 → qué tipo LAP node/edge
ExtractionRun          ← ejecución: cuándo, cuántos registros, estado
ExtractionRunLog       ← log de incidencias de una ejecución
PublicationResult      ← entrega en LAP: session_id, modo, dry_run, respuesta
```

### 2.3 Relaciones entre entidades

```
SourceSystem 1──* ExtractionScenario
ExtractionScenario 1──* BusinessObjectMapping
ExtractionScenario 1──* ExtractionRun
ExtractionRun 1──* ExtractionRunLog
ExtractionRun 1──1 PublicationResult
```

---

## 3. Modelo CDS detallado

### 3.1 Catálogos (seed data)

```cds
// Tipos de objeto S/4 que el sistema puede extraer
entity S4ObjectTypes : CatalogBase {}
// Seed: SUPPLIER, BANK_ACCOUNT, SUPPLIER_INVOICE, CUSTOMER, EMPLOYEE, CONTRACT

// Tipos de nodo/edge compatibles con LAP
entity LAPNodeTypes : CatalogBase {}
// Seed: Vendor, BankAccount, Invoice, Person, Company, Contract

entity LAPRelationTypes : CatalogBase {}
// Seed: VENDOR_HAS_BANK, VENDOR_HAS_INVOICE, PERSON_WORKS_FOR, ...

// Estados de una ejecución
entity RunStatuses : CatalogBase {}
// Seed: PENDING, RUNNING, COMPLETED, FAILED, PARTIAL

// Verticales de riesgo
entity RiskVerticals : CatalogBase {}
// Seed: THIRD_PARTY_RISK, CONFLICT_OF_INTEREST, DUE_DILIGENCE
```

### 3.2 Entidades principales

```cds
entity SourceSystem : cuid, managed {
  name            : String(100);        // "S4HANA PRD"
  baseUrl         : String(500);        // https://s4.company.com
  destinationName : String(100);        // BTP Destination (si aplica)
  authType        : String(20);         // BASIC | OAUTH | DESTINATION
  apiUser         : String(80);         // para dev/mock
  // apiPassword se gestiona fuera del modelo (secreto)
  active          : Boolean default true;
  scenarios       : Composition of many ExtractionScenario on ...;
}

entity ExtractionScenario : cuid, managed {
  sourceSystem    : Association to SourceSystem not null;
  vertical        : Association to RiskVerticals;
  name            : String(150);
  description     : LargeString;
  active          : Boolean default true;
  lastRunAt       : Timestamp;          // clave delta
  lastRunStatus   : String(20);         // desnormalizado para bandeja
  mappings        : Composition of many BusinessObjectMapping on ...;
  runs            : Composition of many ExtractionRun on ...;
}

entity BusinessObjectMapping : cuid, managed {
  scenario        : Association to ExtractionScenario not null;
  s4ObjectType    : Association to S4ObjectTypes;
  s4ODataEntity   : String(200);        // ej: A_BusinessPartner
  s4FilterExpr    : String(500);        // ej: BusinessPartnerCategory eq '2'
  lapOutputType   : String(20);         // 'node' | 'edge'
  lapTypeName     : String(100);        // ej: Vendor
  fieldMappings   : LargeString;        // JSON: { "BusinessPartner": "uuid", "Name1": "name" }
  sortOrder       : Integer default 0;
  active          : Boolean default true;
}

entity ExtractionRun : cuid, managed {
  scenario        : Association to ExtractionScenario not null;
  status          : Association to RunStatuses;
  triggerType     : String(20);         // MANUAL | SCHEDULED
  triggeredBy     : String(80);
  startedAt       : Timestamp;
  finishedAt      : Timestamp;
  totalExtracted  : Integer default 0;
  totalPublished  : Integer default 0;
  totalFailed     : Integer default 0;
  deltaFrom       : Timestamp;          // punto de inicio delta
  errorSummary    : String(1000);
  logs            : Composition of many ExtractionRunLog on ...;
  publication     : Composition of one PublicationResult on ...;
}

entity ExtractionRunLog : cuid, managed {
  run             : Association to ExtractionRun not null;
  level           : String(10);         // INFO | WARN | ERROR
  mappingRef      : String(200);        // qué mapping generó el evento
  message         : String(2000);
  recordRef       : String(200);        // ID del registro S/4 afectado si aplica
}

entity PublicationResult : cuid, managed {
  run             : Association to ExtractionRun not null;
  lapSessionId    : String(200);        // session_id o file_id de LAP
  mode            : String(30);         // model_and_data | wizard
  dryRun          : Boolean default false;
  lapResponse     : LargeString;        // JSON raw de la respuesta LAP
  nodesPublished  : Integer default 0;
  edgesPublished  : Integer default 0;
  nodesRejected   : Integer default 0;
  edgesRejected   : Integer default 0;
  publishedAt     : Timestamp;
}
```

---

## 4. Servicio CDS

### 4.1 AdminService

```cds
@path: 'api/admin'
service AdminService @(requires: 'IntegrationAdmin') {
  entity SourceSystems          as projection on db.SourceSystem;
  entity ExtractionScenarios    as projection on db.ExtractionScenario;
  entity BusinessObjectMappings as projection on db.BusinessObjectMapping;
  @readonly entity S4ObjectTypes     as projection on db.S4ObjectTypes;
  @readonly entity LAPNodeTypes      as projection on db.LAPNodeTypes;
  @readonly entity LAPRelationTypes  as projection on db.LAPRelationTypes;
  @readonly entity RiskVerticals     as projection on db.RiskVerticals;
}
```

### 4.2 ExtractionService

```cds
@path: 'api/extraction'
service ExtractionService @(requires: ['IntegrationOperator','IntegrationAdmin']) {
  @readonly entity ExtractionScenarios as projection on db.ExtractionScenario;
  @readonly entity ExtractionRuns      as projection on db.ExtractionRun;
  @readonly entity ExtractionRunLogs   as projection on db.ExtractionRunLog;
  @readonly entity PublicationResults  as projection on db.PublicationResult;

  entity ExceptionCases as projection on db.ExtractionScenario actions {
    // Acción principal: iniciar extracción completa
    action runExtraction(
      scenarioId : UUID,
      dryRun     : Boolean default false,
      deltaFrom  : Timestamp       // si null → full load
    ) returns ExtractionRun;

    // Republicar un run fallido hacia LAP
    action republish(
      runId  : UUID,
      dryRun : Boolean default false
    ) returns PublicationResult;
  };

  // Vista rápida del estado de todos los escenarios
  function getScenarioDashboard() returns array of ScenarioDashboardItem;

  type ScenarioDashboardItem {
    scenarioId      : UUID;
    scenarioName    : String;
    vertical        : String;
    lastRunAt       : Timestamp;
    lastRunStatus   : String;
    totalRuns       : Integer;
  }
}
```

---

## 5. Lógica de backend — handlers clave

### 5.1 `runExtraction` (acción principal)

```
1. Crear ExtractionRun en estado PENDING
2. Para cada BusinessObjectMapping activo del escenario:
   a. Llamar a S/4HANA OData con paginación ($top=200, $skip)
      → Si deltaFrom: añadir filtro por LastChangeDateTime
   b. Transformar cada registro según fieldMappings JSON
   c. Acumular nodes[] y edges[] en payload LAP
   d. Registrar errores en ExtractionRunLog
3. Llamar a LAP API:
   → POST /api/analysis/session (primer archivo)
   → POST /api/analysis/session/:id/file (archivos adicionales)
   → POST /api/analysis/session/:id/entities
   → POST /api/analysis/session/:id/relationships
   → POST /api/analysis/session/:id/confirm  { mode: "model_and_data", dry_run }
4. Persistir PublicationResult con respuesta LAP
5. Actualizar ExtractionRun: status COMPLETED/FAILED, timestamps, contadores
6. Actualizar ExtractionScenario.lastRunAt y lastRunStatus
```

### 5.2 Módulos lib/

| Archivo | Responsabilidad |
|---|---|
| `lib/s4-client.js` | Abstracción de llamadas OData a S/4 con paginación automática |
| `lib/transformer.js` | Aplica fieldMappings JSON → nodos y edges LAP |
| `lib/lap-client.js` | Llamadas al REST API de LAP con gestión de JWT |
| `lib/delta.js` | Calcula deltaFrom según lastRunAt del escenario |
| `lib/resilience.js` | Timeout, retry con backoff exponencial |

---

## 6. Integración con S/4HANA — MVP (Third-Party Risk)

| Mapping | S/4 OData Entity | Filtro base | LAP Node Type |
|---|---|---|---|
| Supplier | `A_BusinessPartner` | `BusinessPartnerCategory eq '2'` | `Vendor` |
| Bank Account | `A_BusinessPartnerBank` | _(navegación desde Supplier)_ | `BankAccount` |
| Invoice | `A_SupplierInvoice` | _(por proveedor)_ | `Invoice` |

**Field mappings mínimos (Vendor):**
```json
{
  "BusinessPartner": "uuid",
  "BusinessPartnerFullName": "name",
  "Country": "country",
  "CreationDate": "createdAt"
}
```

**Relaciones LAP generadas:**
- `VENDOR_HAS_BANK` — Vendor → BankAccount
- `VENDOR_HAS_INVOICE` — Vendor → Invoice

**Nota crítica:** S/4HANA no está disponible en local. Se mockea con un external service CDS + CSV seed data bajo `srv/external/`. El handler detecta si usa mock o real por `cds.env.requires.S4.credentials.url`.

---

## 7. Integración con LAP — contratos usados

**Auth:** `POST /api/auth/login` → obtener JWT, cachear en memoria durante la sesión

**Flujo de publicación (Analysis Builder — modo rico):**
```
POST /api/analysis/session          ← crea sesión, sube primer dataset
POST /api/analysis/session/:id/entities   ← define tipos de nodo
POST /api/analysis/session/:id/relationships ← define tipos de relación
POST /api/analysis/session/:id/confirm    ← { mode: "model_and_data", dry_run }
```

**Flujo alternativo (Wizard — modo rápido):**
```
POST /api/ingest/wizard/preview     ← sube archivo
POST /api/ingest/wizard/confirm     ← { node_definitions, edge_definitions }
```

**Payload de nodo LAP:**
```json
{
  "uuid": "BP-0001234",
  "type": "Vendor",
  "properties": { "name": "Acme S.A.", "country": "ES" },
  "metadata": { "source": "S4HANA", "extractedAt": "2026-04-19T..." }
}
```

**Payload de edge LAP:**
```json
{
  "uuid": "edge-BP-0001234-BANK-001",
  "source_id": "BP-0001234",
  "target_id": "BANK-001",
  "relation_type": "VENDOR_HAS_BANK",
  "properties": {},
  "metadata": { "source": "S4HANA" }
}
```

---

## 8. Roles y seguridad

| Rol | Puede hacer |
|---|---|
| `IntegrationAdmin` | Configurar SourceSystems, Scenarios, Mappings. Ver y ejecutar runs |
| `IntegrationOperator` | Ejecutar runs, ver resultados, ver logs. No puede tocar configuración |
| `IntegrationAuditor` | Solo lectura de runs y publication results |

Mocked users para desarrollo:
- `admin1` → `IntegrationAdmin`
- `operator1` → `IntegrationOperator`
- `auditor1` → `IntegrationAuditor`

---

## 9. Plan de fases de build

### Fase 1 — Entorno
- `package.json` con `@sap/cds@9`, `@cap-js/sqlite@^2`, `node-fetch` o `axios` para llamadas LAP
- `.cdsrc.json` con auth mocked, sqlite local
- Estructura de carpetas

### Fase 2 — Schema CDS + seed data
- Todas las entidades de §3
- CSVs de catálogos (S4ObjectTypes, LAPNodeTypes, LAPRelationTypes, RunStatuses, RiskVerticals)
- CSV seed de SourceSystem de prueba y Scenario MVP (Third-Party Risk)
- CSV seed de BusinessObjectMappings para Vendor, BankAccount, Invoice

### Fase 3 — Servicios CDS
- `AdminService` + `ExtractionService`
- Verificar compilación

### Fase 4 — Mock de S/4HANA
- `srv/external/s4-mock.cds` con las entidades A_BusinessPartner, A_BusinessPartnerBank, A_SupplierInvoice
- CSVs de datos de prueba realistas (10-20 proveedores, cuentas bancarias, facturas)
- `s4-client.js` que detecta mock vs real

### Fase 5 — Handler `runExtraction`
- `transformer.js`: aplica fieldMappings → payload LAP
- `lap-client.js`: auth JWT + llamadas Analysis Builder
- `delta.js`: cálculo de deltaFrom
- Handler principal: orquesta extracción → transformación → publicación
- `resilience.js`: timeout + retry

### Fase 6 — Tests
- Happy path: crear escenario → runExtraction → PublicationResult con datos
- Error path: S/4 devuelve error → ExtractionRun queda en FAILED con log
- Delta: segunda extracción solo trae registros modificados
- Dry-run: no publica a LAP, solo simula y retorna contadores

### Fase 7 — UI Fiori Elements (AdminService)
- List Report de ExtractionScenarios con acciones runExtraction y republish
- Object Page: secciones de configuración, mappings, runs, logs
- Dashboard básico de escenarios (getScenarioDashboard)
- Validación Playwright

---

## 10. Estructura de carpetas objetivo

```
lap-cap/
├── db/
│   ├── schema.cds
│   └── data/
│       ├── lap.integration-S4ObjectTypes.csv
│       ├── lap.integration-LAPNodeTypes.csv
│       ├── lap.integration-LAPRelationTypes.csv
│       ├── lap.integration-RunStatuses.csv
│       ├── lap.integration-RiskVerticals.csv
│       ├── lap.integration-SourceSystem.csv
│       ├── lap.integration-ExtractionScenario.csv
│       └── lap.integration-BusinessObjectMapping.csv
├── srv/
│   ├── admin-service.cds
│   ├── admin-service.js
│   ├── extraction-service.cds
│   ├── extraction-service.js
│   ├── external/
│   │   ├── s4-mock.cds
│   │   └── data/
│   │       ├── S4Mock-BusinessPartner.csv
│   │       ├── S4Mock-BusinessPartnerBank.csv
│   │       └── S4Mock-SupplierInvoice.csv
│   └── lib/
│       ├── s4-client.js
│       ├── transformer.js
│       ├── lap-client.js
│       ├── delta.js
│       └── resilience.js
├── app/
│   └── integration-admin-ui/
│       ├── annotations.cds
│       └── webapp/
│           ├── manifest.json
│           ├── Component.js
│           ├── index.html
│           └── i18n/i18n.properties
├── test/
│   ├── extraction.test.js
│   └── admin.test.js
├── .cdsrc.json
├── package.json
├── build-log.md
└── README.md
```

---

## 11. Gaps detectados — decisiones por defecto aplicadas

| Gap | Decisión tomada | Razón |
|---|---|---|
| S/4HANA no disponible en local | Mock con `srv/external/` + CSV | Permite desarrollo y tests sin credenciales reales |
| SAP Cloud SDK no disponible en dev local | `s4-client.js` abstrae la llamada; en mock usa SELECT de CDS, en real usa `@sap-cloud-sdk/odata-v2-client` | Mismo handler, comportamiento intercambiable |
| LAP puede no estar corriendo durante tests | `lap-client.js` tiene modo `dry-run` y mock configurable por `LAP_URL=mock` | Tests no dependen de la LAP corriendo |
| Credenciales LAP en local | `LAP_URL`, `LAP_USER`, `LAP_PASS` en `.env` (ignorado en git) | Nunca hardcodeado en código |
| BTP Destinations no disponibles en local | `authType: BASIC` con variables de entorno | `DESTINATION` activado solo en cloud |
| `fieldMappings` como JSON string | LargeString en DB, parseado en `transformer.js` | Flexible, no requiere schema evolutivo para cada S/4 API |
| Paginación S/4 | `$top=200`, loop automático hasta `@odata.nextLink` ausente | Límite conservador para no bloquear S/4 |
| Rate limiting S/4 | `resilience.js`: máx. 3 reintentos con backoff 1s/2s/4s | Cubre timeouts transitorios sin loop infinito |

---

## 12. Criterios de aceptación del MVP

- [ ] Crear un SourceSystem y un ExtractionScenario vía AdminService
- [ ] Ejecutar `runExtraction` manual sobre el escenario Third-Party Risk
- [ ] Extraer datos mockeados de S/4 (10+ proveedores, 20+ cuentas bancarias, 30+ facturas)
- [ ] Transformar correctamente a nodes y edges LAP
- [ ] Publicar en LAP usando Analysis Builder confirm con `mode: "model_and_data"`
- [ ] `ExtractionRun` queda en COMPLETED con contadores correctos
- [ ] Segunda ejecución con `deltaFrom` solo extrae registros modificados
- [ ] Ejecución con S/4 caído → `ExtractionRun` en FAILED con log de error
- [ ] UI Fiori muestra dashboard, list report y object page navegables
- [ ] 0 tests fallando

---

## 13. Variables de entorno requeridas

```bash
# .env (no commitear)
LAP_URL=http://localhost:3000     # URL de la LAP platform
LAP_USER=admin                    # usuario LAP
LAP_PASS=admin123                 # contraseña LAP

# Solo si se conecta a S/4 real:
S4_BASE_URL=https://s4.company.com
S4_API_USER=extuser
S4_API_PASS=secret
```

---

## 14. Pendientes antes de iniciar el build

- [ ] **Confirmar URL y credenciales de LAP local** — ¿está corriendo en `localhost:3000`?
- [ ] **Confirmar si hay S/4HANA real accesible** o el MVP completo se hace contra mock
- [ ] **Confirmar el modo de publicación LAP preferido** — Analysis Builder (rico) o Wizard (rápido)
- [ ] **Confirmar namespace del proyecto** — se propone `lap.integration`
- [ ] **Confirmar si se necesita UI** para el MVP o solo backend + tests

En cuanto se den las confirmaciones, el build puede comenzar siguiendo el playbook greenfield de las referencias del agente.
