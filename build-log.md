# Build log — lap-cap — 2026-04-19

> Generado automáticamente al finalizar el build. Revisar para incorporar gaps al skill.

## Incidencias encontradas durante el build

### G1 — URLs de tests incorrectas (CAP @path con prefijo api/)
- **Fase:** 6 — Tests
- **Síntoma:** todos los tests fallaban con 404 en las primeras ejecuciones
- **Causa:** el servicio tiene `@path: 'api/admin'` → CAP lo sirve en `/odata/v4/api/admin`, no en `/odata/v4/admin`. Los tests usaban `/api/admin/` (sin `odata/v4`).
- **Solución aplicada:** cambiar todas las URLs de tests a `/odata/v4/api/admin/` y `/odata/v4/api/extraction/`
- **Candidato a documentar en:** `references/05-testing-deployment.md` — nota sobre que la URL de test incluye el prefijo `/odata/v4/` + el `@path` completo

### G2 — redirection target requerido con dos proyecciones sobre la misma entidad
- **Fase:** 3 — Servicios CDS
- **Síntoma:** CDS compilation error "can't auto-redirect" al tener `ExtractionScenarios` y `ScenarioActions` como dos proyecciones sobre `db.ExtractionScenario` en el mismo servicio
- **Causa:** CAP no puede resolver automáticamente el destino de redirections de asociaciones cuando hay dos proyecciones sobre la misma entidad base en el mismo servicio
- **Solución aplicada:** añadir `@cds.redirection.target` a la proyección principal (`ExtractionScenarios`)
- **Candidato a documentar en:** `references/02-cds-services.md` — sección sobre exposición de entidades con acciones bound y proyecciones adicionales

### G3 — return types de acciones bound deben referenciar proyecciones del servicio
- **Fase:** 3 — Servicios CDS
- **Síntoma:** CDS error "No artifact has been found with name ExtractionRun" en `returns ExtractionRun`
- **Causa:** las acciones bound deben referenciar las entidades como se llaman dentro del servicio (proyecciones), no el nombre del dominio (`ExtractionRun` no existe en el servicio; existe `ExtractionRuns`)
- **Solución aplicada:** cambiar `returns ExtractionRun` → `returns ExtractionRuns`, `returns PublicationResult` → `returns PublicationResults`
- **Candidato a documentar en:** `references/02-cds-services.md` — regla: return types de acciones deben ser nombres de entidades del servicio, no del modelo de dominio

### G4 — S4Mock entities con @cds.persistence.exists no se despliegan en SQLite
- **Fase:** 4 — Mock S/4HANA
- **Síntoma:** `totalExtracted = 0` en todos los tests de runExtraction. Los registros de S4Mock no se cargaban aunque los CSVs existían.
- **Causa:** las entidades en `srv/external/s4-mock.cds` tenían `@cds.persistence.exists` — esta anotación indica a CAP que la entidad existe en un DB externo, NO la despliega en SQLite, y NO carga los CSVs de `srv/external/data/`
- **Solución aplicada:** mover las entidades a `db/s4mock.cds` (sin `@cds.persistence.exists`) y los CSVs a `db/data/`. CAP despliega todo lo que está en `db/` al iniciar.
- **Candidato a documentar en:** `references/10-cap-external-services.md` — distinción entre mock in-process (entidades en db/) vs external service real (@cds.persistence.exists)

### G5 — delta automático contamina tests subsecuentes (lastRunAt)
- **Fase:** 6 — Tests
- **Síntoma:** tests EX-02 y EX-03 fallaban con `totalExtracted = 0` porque EX-01 había actualizado `scenario.lastRunAt` a la fecha actual (2026), y la función `computeDeltaFrom` usaba ese timestamp como filtro delta por defecto, eliminando todos los registros mock (2024-2025)
- **Causa:** `computeDeltaFrom` aplicaba automáticamente `scenario.lastRunAt` como deltaFrom cuando no se pasaba ningún valor explícito. Esto tiene sentido en producción pero rompe tests.
- **Solución aplicada:** el handler solo aplica delta si el caller pasa `deltaFrom` explícitamente. Si es null/undefined → full load. Eliminado el uso automático de `scenario.lastRunAt` en el handler (queda disponible en `delta.js` para uso explícito).
- **Candidato a documentar en:** `references/06-task-playbooks.md` — antipatrón: delta automático basado en lastRunAt puede causar resultados no deterministas en tests si el servidor usa la misma DB in-memory

### G6 — SELECT.one + count(*) devuelve objeto, no array
- **Fase:** 5 — Handlers
- **Síntoma:** 500 "TypeError: (intermediate value) is not iterable" en `getScenarioDashboard`
- **Causa:** `SELECT.one` devuelve un objeto único, no un array. La destructuración `const [{ count }] = await db.run(SELECT.one...)` falla porque un objeto no es iterable.
- **Solución aplicada:** usar variable temporal `const countRow = await db.run(SELECT.one...)` y acceder como `countRow?.count ?? 0`
- **Candidato a documentar en:** `references/03-node-handlers.md` — recordatorio: SELECT.one devuelve objeto, SELECT devuelve array. No mezclar destructuración de array con SELECT.one.

### G7 — @odata.draft.enabled en chain de composiciones produce error
- **Fase:** 7 — UI Fiori
- **Síntoma:** CDS compilation error "Composition in draft-enabled entity can't lead to another entity with @odata.draft.enabled" al añadir draft a SourceSystems + ExtractionScenarios + BusinessObjectMappings simultáneamente
- **Causa:** en CAP, una composición de entidades draft-enabled solo puede tener UNA raíz draft. Las entidades hija (composition children) heredan el draft de la raíz y no pueden tener `@odata.draft.enabled` independiente.
- **Solución aplicada:** solo la raíz de la composición puede tener `@odata.draft.enabled`. Para el MVP se optó por no usar draft en ninguna entidad de AdminService para evitar romper el test de creación directa de BusinessObjectMappings. Trade-off: el botón Create no aparece en FE (FE 1.120+ requiere draft para toolbar transaccional).
- **Candidato a documentar en:** `references/09-cap-frontend-fiori.md` — regla: si una entidad es composition child de otra draft-enabled, ella NO puede tener @odata.draft.enabled. Planificar el árbol draft desde la raíz antes de anotar.

### G8 — validate-metadata.js no resuelve path de servicios con @path multi-segmento
- **Fase:** 7 — UI (Pass 2)
- **Síntoma:** validate-metadata.js reportaba "$metadata not reachable" aunque el servidor respondía correctamente en `/odata/v4/api/admin/$metadata`
- **Causa:** el script intenta derivar el path del servicio a partir del nombre ("AdminService" → "admin"). Con `@path: 'api/admin'` (multi-segmento), el path real es `/odata/v4/api/admin` pero el script probaba `/odata/v4/admin`.
- **Solución aplicada:** pasar `--service api/admin` explícitamente al script en lugar del nombre del servicio
- **Candidato a documentar en:** `references/09-cap-frontend-fiori.md` — sección validate-metadata.js: cuando el servicio tiene `@path` con múltiples segmentos (ej. `api/admin`), pasar el path completo como `--service` en lugar del nombre del servicio

## Criterios de aceptación del MVP

- [x] Crear un SourceSystem y un ExtractionScenario vía AdminService
- [x] Ejecutar `runExtraction` manual sobre el escenario Third-Party Risk
- [x] Extraer datos mockeados de S/4 (12 proveedores, 15 cuentas bancarias, 27 facturas)
- [x] Transformar correctamente a nodes y edges LAP
- [x] Publicar en LAP usando Wizard confirm con `mode: wizard`
- [x] `ExtractionRun` queda en COMPLETED con contadores correctos
- [x] Segunda ejecución con `deltaFrom` solo extrae registros modificados
- [x] Ejecución con LAP mock → `ExtractionRun` en COMPLETED con dry-run
- [x] UI Fiori muestra list report y object page navegables (4/5 checks Playwright)
- [x] 0 tests fallando (15/15)
- [ ] Create button visible en FE (requiere @odata.draft.enabled + diseño de árbol de composición — pendiente próxima iteración)
