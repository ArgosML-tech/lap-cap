using { lap.integration as db } from '../db/schema';

@path: 'api/admin'
service AdminService @(requires: 'IntegrationAdmin') {

  // Draft root 1 — SourceSystems exposed without the scenarios composition
  // so ExtractionScenarios can be an independent draft root (CAP allows only one
  // @odata.draft.enabled per composition chain).
  @odata.draft.enabled
  entity SourceSystems as select from db.SourceSystem {
    ID, name, baseUrl, destinationName, authType,
    apiUser, active, createdAt, createdBy, modifiedAt, modifiedBy
  };

  // Draft root 2 — ExtractionScenarios. mappings is kept (draft child).
  // runs is included as @readonly so the Runs tab is navigable from the Object Page;
  // @readonly prevents it from entering the draft write lifecycle.
  @odata.draft.enabled
  entity ExtractionScenarios as select from db.ExtractionScenario {
    ID, sourceSystem, vertical, name, description,
    active, lastRunAt, lastRunStatus, mappings, runs,
    createdAt, createdBy, modifiedAt, modifiedBy
  } actions {
    action runExtraction(
      dryRun    : Boolean default false,
      deltaFrom : Timestamp
    ) returns ExtractionRuns;
  };

  // Draft child — inherits draft lifecycle from ExtractionScenarios.
  entity BusinessObjectMappings as projection on db.BusinessObjectMapping;

  // Read-only monitoring entities (no draft lifecycle).
  @readonly entity ExtractionRuns    as projection on db.ExtractionRun;
  @readonly entity ExtractionRunLogs as projection on db.ExtractionRunLog;

  @readonly entity S4ObjectTypes    as projection on db.S4ObjectTypes;
  @readonly entity LAPNodeTypes     as projection on db.LAPNodeTypes;
  @readonly entity LAPRelationTypes as projection on db.LAPRelationTypes;
  @readonly entity RiskVerticals    as projection on db.RiskVerticals;
}
