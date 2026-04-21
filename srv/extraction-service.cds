using { lap.integration as db } from '../db/schema';

@path: 'api/extraction'
service ExtractionService @(requires: ['IntegrationOperator', 'IntegrationAdmin']) {

  @readonly @cds.redirection.target entity ExtractionScenarios as projection on db.ExtractionScenario;
  @readonly entity ExtractionRuns       as projection on db.ExtractionRun;
  @readonly entity ExtractionRunLogs    as projection on db.ExtractionRunLog;
  @readonly entity PublicationResults   as projection on db.PublicationResult;

  // Bound actions on ExtractionScenarios
  entity ScenarioActions as projection on db.ExtractionScenario actions {
    action runExtraction(
      dryRun    : Boolean default false,
      deltaFrom : Timestamp
    ) returns ExtractionRuns;

    action republish(
      runId  : UUID,
      dryRun : Boolean default false
    ) returns PublicationResults;
  };

  // Dashboard overview
  function getScenarioDashboard() returns array of ScenarioDashboardItem;

  type ScenarioDashboardItem {
    scenarioId    : UUID;
    scenarioName  : String;
    vertical      : String;
    lastRunAt     : Timestamp;
    lastRunStatus : String;
    totalRuns     : Integer;
  }
}
