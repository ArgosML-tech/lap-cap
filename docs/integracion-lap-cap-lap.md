# Especificación de integración: LAP-CAP → LAP

**Versión:** 1.1  
**Fecha:** 2026-04-20  
**Propósito:** Definir el contrato técnico entre LAP-CAP (extractor SAP CAP) y LAP (Link Analysis Platform) para el flujo de ingestión de datos extraídos de S/4HANA.

---

## 1. Contexto y motivación

LAP-CAP extrae entidades de S/4HANA (proveedores, cuentas bancarias, facturas, etc.) y las transforma en datos de nodos para LAP. El flujo original intentaba hacer push directo al wizard API de LAP, lo que presentaba problemas de compatibilidad.

El nuevo diseño separa responsabilidades:

- **LAP-CAP** extrae, transforma y **deja disponibles los datos** como ficheros CSV de nodos.
- **LAP** decide cuándo y cómo ingerir esos datos: su IA analiza los CSVs y **propone** qué nodos crear, qué relaciones detecta y qué riesgos sugiere. El admin de LAP acepta, edita o descarta la propuesta antes de publicar.

**Por qué LAP-CAP no exporta edges:** las relaciones entre entidades no son algo que LAP-CAP deba precomputar. La IA de LAP las infiere directamente de los datos de nodos (campos compartidos, patrones, etc.) y el admin tiene control total para aceptar, modificar o rechazar esa propuesta. Precomputar edges en LAP-CAP sería redundante y restaría flexibilidad al admin de LAP.

---

## 2. Flujo end-to-end

```
[Admin LAP-CAP]                  [LAP-CAP]                      [Admin LAP]        [LAP Wizard + IA]
      │                               │                               │                   │
      │── runExtraction ──────────────▶│                               │                   │
      │                               │── extrae entidades S/4 ─────▶ │                   │
      │                               │── transforma a nodos ───────▶ │                   │
      │                               │── genera CSVs de nodos ─────▶ │                   │
      │                               │── guarda CSVs en DB ────────▶ │                   │
      │                               │── marca run PENDING_INGEST ─▶ │                   │
      │◀── COMPLETED ─────────────────│                               │                   │
      │                               │                               │                   │
      │                               │         [más tarde]           │                   │
      │                               │                               │                   │
      │                               │       ◀── GET /api/executions/available ──────────│
      │                               │       ──── lista de runs disponibles ────────────▶│
      │                               │                               │── selecciona run ─▶│
      │                               │       ◀── GET /api/executions/:id/files/:name ────│
      │                               │       ──── bytes CSV ───────────────────────────▶ │
      │                               │                               │── inyecta CSVs ──▶ │
      │                               │                               │   en wizard paso 1 │
      │                               │                               │── IA propone ─────▶│
      │                               │                               │   nodos, relaciones│
      │                               │                               │   y riesgos        │
      │                               │                               │── Admin revisa ───▶│
      │                               │                               │   acepta / edita   │
      │                               │                               │── Publicar ───────▶│
      │                               │       ◀── POST /api/executions/:id/mark-ingested ──│
      │                               │── marca run INGESTED ───────▶ │                   │
```

---

## 3. Cambios en LAP-CAP

### 3.1 Modelo de datos — nuevas entidades en `db/schema.cds`

#### 3.1.1 Nueva entidad `ExtractionRunFile`

Almacena los CSVs de nodos generados por la extracción como blobs en la base de datos de LAP-CAP.

```cds
entity ExtractionRunFile : cuid {
  run         : Association to ExtractionRun not null;
  filename    : String(200) not null;  // ej: nodes_Vendor.csv, nodes_Invoice.csv
  content     : LargeBinary not null;
  contentType : String(50) default 'text/csv';
  createdAt   : Timestamp;
}
```

Añadir composición e `ingestStatus` en `ExtractionRun`:

```cds
entity ExtractionRun : cuid, managed {
  // ... campos existentes ...
  files         : Composition of many ExtractionRunFile on files.run = $self;
  ingestStatus  : String(20) default 'PENDING_INGEST'; // PENDING_INGEST | INGESTED | SKIPPED
  ingestedAt    : Timestamp;
}
```

**Valores de `ingestStatus`:**

| Valor | Significado |
|---|---|
| `PENDING_INGEST` | Run completado, CSVs disponibles, aún no ingeridos en LAP |
| `INGESTED` | LAP notificó que la ingestión se completó |
| `SKIPPED` | El admin descartó este run (no se ingestará) |

#### 3.1.2 Convención de nombres de fichero

Un fichero CSV por tipo de nodo extraído:

| Patrón | Ejemplo |
|---|---|
| `nodes_{NodeType}.csv` | `nodes_Vendor.csv`, `nodes_Invoice.csv`, `nodes_BankAccount.csv` |

No se generan ficheros de edges. Las relaciones las infiere la IA de LAP.

#### 3.1.3 Eliminación de `lapOutputType = 'edge'`

Los `BusinessObjectMapping` con `lapOutputType = 'edge'` dejan de tener uso. Todos los mappings activos producen nodos (`lapOutputType = 'node'`). El campo `lapOutputType` puede mantenerse en el modelo por compatibilidad, pero los mappings de tipo edge no se procesarán.

### 3.2 Cambios en `srv/lib/lap-client.js`

La función `publishWizard` deja de llamar al API de LAP. Su nueva responsabilidad es generar y devolver los CSVs de nodos:

```js
// Nueva firma de retorno:
// { csvFiles: [{ filename, content }] }
// (en lugar de hacer push a LAP)

// Solo nodos — no se generan edges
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
```

Se eliminan: `edgesToCsv`, `previewFile`, `confirmFile`, `publishWizard` (o se renombra a `prepareFiles`).

### 3.3 Cambios en `srv/lib/run-extraction.js`

Tras obtener los CSVs, persiste los ficheros en `ExtractionRunFile` y actualiza el run:

```js
// Pseudocódigo:
const { csvFiles } = await prepareFiles({ nodes })

for (const { filename, content } of csvFiles) {
  await INSERT.into(ExtractionRunFile).entries({
    ID: cds.utils.uuid(),
    run_ID: runId,
    filename,
    content: Buffer.from(content),
    contentType: 'text/csv',
    createdAt: new Date()
  })
}

await UPDATE(ExtractionRun, runId).with({
  ingestStatus: 'PENDING_INGEST'
})
```

La variable `edges` y toda la lógica de `buildEdges` se eliminan de este módulo.

### 3.4 Nuevo servicio `FileService` en `srv/`

Servicio sin autenticación que expone los endpoints que LAP consume.

```cds
// srv/file-service.cds
@path: 'api/executions'
@(requires: 'any')  // acceso libre
service FileService {
  @readonly entity AvailableRuns as select from db.ExtractionRun {
    ID,
    scenario.name as scenarioName,
    finishedAt,
    totalExtracted,
    ingestStatus,
    files.filename as availableFiles
  } where ingestStatus = 'PENDING_INGEST';
}
```

Los endpoints de descarga de ficheros y de mark-ingested se implementan como handlers Node.js (no OData), porque devuelven `text/csv` puro y reciben un `POST` simple.

---

## 4. API que LAP-CAP expone (contrato para LAP)

### 4.1 `GET /api/executions/available`

Lista las ejecuciones completadas pendientes de ingestión.

**Request:**
```
GET /api/executions/available
(sin autenticación)
```

**Response `200 OK`:**
```json
{
  "executions": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "scenarioName": "SAP S/4 Proveedores EMEA",
      "completedAt": "2026-04-20T10:32:00Z",
      "totalExtracted": 54,
      "files": [
        { "name": "nodes_Vendor.csv",      "url": "/api/executions/550e8400.../files/nodes_Vendor.csv" },
        { "name": "nodes_Invoice.csv",     "url": "/api/executions/550e8400.../files/nodes_Invoice.csv" },
        { "name": "nodes_BankAccount.csv", "url": "/api/executions/550e8400.../files/nodes_BankAccount.csv" }
      ]
    }
  ]
}
```

**Si no hay ejecuciones disponibles:**
```json
{ "executions": [] }
```

### 4.2 `GET /api/executions/:id/files/:filename`

Descarga un fichero CSV de nodos concreto de una ejecución.

**Request:**
```
GET /api/executions/550e8400-e29b-41d4-a716-446655440000/files/nodes_Vendor.csv
(sin autenticación)
```

**Response `200 OK`:**
```
Content-Type: text/csv
Content-Disposition: attachment; filename="nodes_Vendor.csv"

id,name,country,taxId,createdAt
"BP0001001","Acme Corp","DE","DE123456789","2026-01-15T00:00:00Z"
"BP0001002","Globex GmbH","DE","DE987654321","2026-02-01T00:00:00Z"
```

**Error `404`** si el ID o el nombre de fichero no existen:
```json
{ "error": "File not found" }
```

### 4.3 `POST /api/executions/:id/mark-ingested`

LAP notifica a LAP-CAP que el admin completó la ingestión en el wizard. Opcional pero recomendado para trazabilidad.

**Request:**
```
POST /api/executions/550e8400-e29b-41d4-a716-446655440000/mark-ingested
Content-Type: application/json

{
  "ingestedAt": "2026-04-20T11:05:00Z",
  "nodesIngested": 52
}
```

**Response `204 No Content`** en caso de éxito.  
**Response `404`** si el ID no existe.

---

## 5. Cambios en LAP

### 5.1 Configuración

LAP necesita saber la URL base de LAP-CAP. Se configura como variable de entorno:

```
LAP_CAP_URL=http://localhost:4004        # desarrollo
LAP_CAP_URL=https://lap-cap.cfapps.eu10.hana.ondemand.com  # BTP productivo
```

### 5.2 Nueva opción en "Preparar datos" → Paso 1 (Subir ficheros)

En el wizard de preparación de datos, añadir un botón secundario junto al área de carga manual: **"Cargar ejecución de LAP-CAP"**.

**Comportamiento al hacer clic:**

1. LAP llama a `GET {LAP_CAP_URL}/api/executions/available`.
2. Si la respuesta es `{ executions: [] }`, mostrar mensaje: *"No hay ejecuciones disponibles en LAP-CAP."*
3. Si hay ejecuciones, mostrar un diálogo/lista con:
   - Nombre del escenario
   - Fecha de completado
   - Número de registros extraídos
   - Ficheros que se cargarán (nombres de los CSVs)
4. El admin selecciona una ejecución y confirma.
5. LAP descarga cada fichero vía `GET {LAP_CAP_URL}/api/executions/:id/files/:filename`.
6. Los ficheros se inyectan en el wizard exactamente igual que si el admin los hubiera arrastrado manualmente. A partir de aquí, el flujo es idéntico al flujo manual: la IA analiza los datos y propone nodos, relaciones y riesgos; el admin revisa y publica.
7. Al finalizar el wizard (paso "Publicar" completado), LAP llama a `POST {LAP_CAP_URL}/api/executions/:id/mark-ingested`.

### 5.3 Consideraciones para el wizard

- LAP recibe únicamente CSVs de nodos (`nodes_*.csv`). No hay CSVs de edges — las relaciones las propone la IA de LAP a partir de los datos de nodos.
- Los ficheros se cargan todos en el paso 1, igual que una carga manual múltiple con varios CSV.
- No es necesario limpiar la configuración anterior de LAP antes de cargar: esa decisión la toma el admin de LAP, igual que con una carga manual.

---

## 6. Formato de los CSVs de nodos

Primera columna siempre `id` (identificador único del registro en el sistema fuente, ej. BP number). El resto son las propiedades del nodo según el `fieldMappings` configurado en LAP-CAP.

```csv
id,name,country,taxId,createdAt
"BP0001001","Acme Corp","DE","DE123456789","2026-01-15T00:00:00Z"
"BP0001002","Globex GmbH","DE","DE987654321","2026-02-01T00:00:00Z"
```

**Reglas de formato:**
- Todos los valores van entre comillas dobles.
- Las comillas dobles dentro de valores se escapan como `""`.
- Encoding: UTF-8.
- Line endings: `\n`.
- Sin BOM.

---

## 7. Comportamiento por entorno

| Aspecto | MVP / Demo (local) | BTP productivo |
|---|---|---|
| Almacenamiento de CSVs | Blobs en SQLite (LAP-CAP DB) | Object Store (BTP Object Store Service) |
| Cómo LAP descarga los ficheros | `GET /api/executions/:id/files/:name` → bytes directos | Igual (LAP-CAP puede opcionalmente devolver URLs prefirmadas de S3 en el campo `url`) |
| Autenticación | Sin autenticación | Sin autenticación (confianza entre apps en el mismo subaccount BTP) |
| `LAP_CAP_URL` | `http://localhost:4004` | URL de CF app o Kyma service |

---

## 8. Lo que NO cambia

- El modelo de extracción de LAP-CAP (S/4 → entidades → propiedades de nodo) no cambia.
- El wizard de LAP (pasos 1-6) no cambia internamente — solo se añade un punto de entrada alternativo al paso 1.
- Las entidades `ExtractionRun`, `ExtractionRunLog` y `PublicationResult` de LAP-CAP se mantienen.

---

## 9. Resumen de cambios por sistema

### LAP-CAP (implementado por el agente CAP)

| Componente | Cambio |
|---|---|
| `db/schema.cds` | Nueva entidad `ExtractionRunFile`; campos `ingestStatus` e `ingestedAt` en `ExtractionRun` |
| `srv/lib/lap-client.js` | `publishWizard` → `prepareFiles`; eliminar `edgesToCsv`, `previewFile`, `confirmFile` |
| `srv/lib/run-extraction.js` | Persiste CSVs en DB, elimina lógica de edges, actualiza `ingestStatus` |
| `srv/file-service.cds` | Nuevo servicio `FileService` sin auth en `/api/executions` |
| `srv/file-service.js` | Handler para `/available`, `/files/:name`, `/mark-ingested` |

### LAP (implementado por el agente LAP)

| Componente | Cambio |
|---|---|
| Config / env | Variable `LAP_CAP_URL` |
| UI Preparar datos paso 1 | Botón "Cargar ejecución de LAP-CAP" |
| Lógica de carga | Llamada a `/available`, descarga de ficheros, inyección en wizard |
| Post-publicar | Llamada a `/mark-ingested` |
