namespace lap.integration;

using { cuid, managed } from '@sap/cds/common';

// ─── Code Lists ────────────────────────────────────────────────────────────────

@cds.autoexpose @readonly
entity S4ObjectTypes {
  key code : String(50);
      name : String(100);
}

@cds.autoexpose @readonly
entity LAPNodeTypes {
  key code : String(50);
      name : String(100);
}

@cds.autoexpose @readonly
entity LAPRelationTypes {
  key code : String(50);
      name : String(100);
}

@cds.autoexpose @readonly
entity RunStatuses {
  key code : String(20);
      name : String(50);
}

@cds.autoexpose @readonly
entity RiskVerticals {
  key code : String(50);
      name : String(100);
}

// ─── Master / Transactional entities ──────────────────────────────────────────

entity SourceSystem : cuid, managed {
  name            : String(100)  not null;
  baseUrl         : String(500)  not null;
  destinationName : String(100);
  authType        : String(20)   default 'BASIC';
  apiUser         : String(80);
  active          : Boolean      default true;
  scenarios       : Composition of many ExtractionScenario on scenarios.sourceSystem = $self;
}

entity ExtractionScenario : cuid, managed {
  sourceSystem    : Association to SourceSystem not null;
  vertical        : Association to RiskVerticals;
  name            : String(150)  not null;
  description     : LargeString;
  active          : Boolean      default true;
  lastRunAt       : Timestamp;
  lastRunStatus   : String(20);
  mappings        : Composition of many BusinessObjectMapping on mappings.scenario = $self;
  runs            : Composition of many ExtractionRun on runs.scenario = $self;
}

entity BusinessObjectMapping : cuid, managed {
  scenario        : Association to ExtractionScenario not null;
  s4ObjectType    : Association to S4ObjectTypes;
  s4ODataEntity   : String(200)  not null;
  s4FilterExpr    : String(500);
  lapOutputType   : String(20)   not null; // 'node' | 'edge'
  lapTypeName     : String(100)  not null;
  fieldMappings   : LargeString  not null; // JSON: { "S4Field": "lapField" }
  sortOrder       : Integer      default 0;
  active          : Boolean      default true;
}

entity ExtractionRun : cuid, managed {
  scenario        : Association to ExtractionScenario not null;
  status          : Association to RunStatuses;
  triggerType     : String(20)   default 'MANUAL';
  triggeredBy     : String(80);
  startedAt       : Timestamp;
  finishedAt      : Timestamp;
  totalExtracted  : Integer      default 0;
  totalPublished  : Integer      default 0;
  totalFailed     : Integer      default 0;
  deltaFrom       : Timestamp;
  errorSummary    : String(1000);
  ingestStatus    : String(20);  // PENDING_INGEST | INGESTED | SKIPPED
  ingestedAt      : Timestamp;
  logs            : Composition of many ExtractionRunLog on logs.run = $self;
  publication     : Composition of one PublicationResult on publication.run = $self;
  files           : Composition of many ExtractionRunFile on files.run = $self;
}

entity ExtractionRunFile : cuid {
  run         : Association to ExtractionRun not null;
  filename    : String(200) not null;
  content     : LargeString  not null;
  contentType : String(50)   default 'text/csv';
}

entity ExtractionRunLog : cuid, managed {
  run             : Association to ExtractionRun not null;
  level           : String(10)   default 'INFO'; // INFO | WARN | ERROR
  mappingRef      : String(200);
  message         : String(2000) not null;
  recordRef       : String(200);
}

entity PublicationResult : cuid, managed {
  run             : Association to ExtractionRun not null;
  lapSessionId    : String(200);
  mode            : String(30)   default 'wizard';
  dryRun          : Boolean      default false;
  lapResponse     : LargeString;
  nodesPublished  : Integer      default 0;
  edgesPublished  : Integer      default 0;
  nodesRejected   : Integer      default 0;
  edgesRejected   : Integer      default 0;
  publishedAt     : Timestamp;
}
