using AdminService from '../../srv/admin-service';
using ExtractionService from '../../srv/extraction-service';

// ─── SourceSystems ─────────────────────────────────────────────────────────────

annotate AdminService.SourceSystems with @(
  UI.HeaderInfo : {
    TypeName       : 'Source System',
    TypeNamePlural : 'Source Systems',
    Title          : { Value : name }
  },
  UI.SelectionFields : [ active ],
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : name,            Label : 'Name' },
    { $Type : 'UI.DataField', Value : baseUrl,         Label : 'Base URL' },
    { $Type : 'UI.DataField', Value : authType,        Label : 'Auth Type' },
    { $Type : 'UI.DataField', Value : active,          Label : 'Active' }
  ],
  UI.Facets : [
    { $Type : 'UI.ReferenceFacet', Label : 'Details', Target : '@UI.FieldGroup#Details' }
  ],
  UI.FieldGroup#Details : {
    Label : 'Source System Details',
    Data  : [
      { $Type : 'UI.DataField', Value : name,            Label : 'Name' },
      { $Type : 'UI.DataField', Value : baseUrl,         Label : 'Base URL' },
      { $Type : 'UI.DataField', Value : authType,        Label : 'Auth Type' },
      { $Type : 'UI.DataField', Value : apiUser,         Label : 'API User' },
      { $Type : 'UI.DataField', Value : active,          Label : 'Active' }
    ]
  }
);

// ─── ExtractionScenarios ───────────────────────────────────────────────────────

annotate AdminService.ExtractionScenarios with @(
  UI.HeaderInfo : {
    TypeName       : 'Extraction Scenario',
    TypeNamePlural : 'Extraction Scenarios',
    Title          : { Value : name }
  },
  UI.SelectionFields : [ vertical_code, active ],
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : name,           Label : 'Scenario' },
    { $Type : 'UI.DataField', Value : vertical_code,  Label : 'Vertical' },
    { $Type : 'UI.DataField', Value : active,         Label : 'Active' },
    { $Type : 'UI.DataField', Value : lastRunAt,      Label : 'Last Run' },
    { $Type : 'UI.DataField', Value : lastRunStatus,  Label : 'Status' }
  ],
  UI.Identification : [
    {
      $Type  : 'UI.DataFieldForAction',
      Action : 'AdminService.runExtraction',
      Label  : 'Run Extraction'
    }
  ],
  UI.Facets : [
    { $Type : 'UI.ReferenceFacet', Label : 'Details',  Target : '@UI.FieldGroup#ScenarioDetails' },
    { $Type : 'UI.ReferenceFacet', Label : 'Mappings', Target : 'mappings/@UI.LineItem' },
    { $Type : 'UI.ReferenceFacet', Label : 'Runs',     Target : 'runs/@UI.LineItem' }
  ],
  UI.FieldGroup#ScenarioDetails : {
    Label : 'Scenario Details',
    Data  : [
      { $Type : 'UI.DataField', Value : name,          Label : 'Name' },
      { $Type : 'UI.DataField', Value : vertical_code, Label : 'Vertical' },
      { $Type : 'UI.DataField', Value : description,   Label : 'Description' },
      { $Type : 'UI.DataField', Value : active,        Label : 'Active' },
      { $Type : 'UI.DataField', Value : lastRunAt,     Label : 'Last Run At' },
      { $Type : 'UI.DataField', Value : lastRunStatus, Label : 'Last Run Status' }
    ]
  }
);

// ─── BusinessObjectMappings ────────────────────────────────────────────────────

annotate AdminService.BusinessObjectMappings with @(
  UI.HeaderInfo : {
    TypeName       : 'Object Mapping',
    TypeNamePlural : 'Object Mappings',
    Title          : { Value : lapTypeName }
  },
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : s4ODataEntity,  Label : 'S/4 Entity' },
    { $Type : 'UI.DataField', Value : lapOutputType,  Label : 'Output Type' },
    { $Type : 'UI.DataField', Value : lapTypeName,    Label : 'LAP Type' },
    { $Type : 'UI.DataField', Value : sortOrder,      Label : 'Order' },
    { $Type : 'UI.DataField', Value : active,         Label : 'Active' }
  ],
  UI.Facets : [
    { $Type : 'UI.ReferenceFacet', Label : 'Mapping Details', Target : '@UI.FieldGroup#MappingDetails' }
  ],
  UI.FieldGroup#MappingDetails : {
    Label : 'Mapping Configuration',
    Data  : [
      { $Type : 'UI.DataField', Value : s4ODataEntity,  Label : 'S/4 OData Entity' },
      { $Type : 'UI.DataField', Value : s4FilterExpr,   Label : 'S/4 Filter Expression' },
      { $Type : 'UI.DataField', Value : lapOutputType,  Label : 'LAP Output Type' },
      { $Type : 'UI.DataField', Value : lapTypeName,    Label : 'LAP Type Name' },
      { $Type : 'UI.DataField', Value : fieldMappings,  Label : 'Field Mappings (JSON)' },
      { $Type : 'UI.DataField', Value : sortOrder,      Label : 'Sort Order' },
      { $Type : 'UI.DataField', Value : active,         Label : 'Active' }
    ]
  }
);

// ─── ExtractionRuns (AdminService — monitoring) ───────────────────────────────

annotate AdminService.ExtractionRuns with @(
  UI.HeaderInfo : {
    TypeName       : 'Extraction Run',
    TypeNamePlural : 'Extraction Runs',
    Title          : { Value : status_code }
  },
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : startedAt,      Label : 'Started' },
    { $Type : 'UI.DataField', Value : finishedAt,     Label : 'Finished' },
    { $Type : 'UI.DataField', Value : status_code,    Label : 'Status' },
    { $Type : 'UI.DataField', Value : totalExtracted, Label : 'Extracted' },
    { $Type : 'UI.DataField', Value : totalPublished, Label : 'Published' },
    { $Type : 'UI.DataField', Value : totalFailed,    Label : 'Failed' }
  ],
  UI.Facets : [
    { $Type : 'UI.ReferenceFacet', Label : 'Run Details', Target : '@UI.FieldGroup#AdminRunDetails' },
    { $Type : 'UI.ReferenceFacet', Label : 'Logs',        Target : 'logs/@UI.LineItem' }
  ],
  UI.FieldGroup#AdminRunDetails : {
    Label : 'Run Details',
    Data  : [
      { $Type : 'UI.DataField', Value : status_code,    Label : 'Status' },
      { $Type : 'UI.DataField', Value : triggerType,    Label : 'Trigger' },
      { $Type : 'UI.DataField', Value : triggeredBy,    Label : 'Triggered By' },
      { $Type : 'UI.DataField', Value : startedAt,      Label : 'Started At' },
      { $Type : 'UI.DataField', Value : finishedAt,     Label : 'Finished At' },
      { $Type : 'UI.DataField', Value : totalExtracted, Label : 'Total Extracted' },
      { $Type : 'UI.DataField', Value : totalPublished, Label : 'Total Published' },
      { $Type : 'UI.DataField', Value : totalFailed,    Label : 'Total Failed' },
      { $Type : 'UI.DataField', Value : errorSummary,   Label : 'Error Summary' }
    ]
  }
);

annotate AdminService.ExtractionRunLogs with @(
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : level,      Label : 'Level' },
    { $Type : 'UI.DataField', Value : mappingRef, Label : 'Mapping' },
    { $Type : 'UI.DataField', Value : message,    Label : 'Message' },
    { $Type : 'UI.DataField', Value : recordRef,  Label : 'Record Ref' }
  ]
);

// ─── ExtractionScenarios (Extraction Service — read-only view with actions) ────

annotate ExtractionService.ExtractionScenarios with @(
  UI.HeaderInfo : {
    TypeName       : 'Scenario',
    TypeNamePlural : 'Scenarios',
    Title          : { Value : name }
  },
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : name,           Label : 'Scenario' },
    { $Type : 'UI.DataField', Value : vertical_code,  Label : 'Vertical' },
    { $Type : 'UI.DataField', Value : lastRunAt,      Label : 'Last Run' },
    { $Type : 'UI.DataField', Value : lastRunStatus,  Label : 'Status' }
  ]
);

// ─── ExtractionRuns ────────────────────────────────────────────────────────────

annotate ExtractionService.ExtractionRuns with @(
  UI.HeaderInfo : {
    TypeName       : 'Extraction Run',
    TypeNamePlural : 'Extraction Runs',
    Title          : { Value : status_code }
  },
  UI.SelectionFields : [ status_code ],
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : startedAt,      Label : 'Started' },
    { $Type : 'UI.DataField', Value : finishedAt,     Label : 'Finished' },
    { $Type : 'UI.DataField', Value : status_code,    Label : 'Status' },
    { $Type : 'UI.DataField', Value : triggerType,    Label : 'Trigger' },
    { $Type : 'UI.DataField', Value : totalExtracted, Label : 'Extracted' },
    { $Type : 'UI.DataField', Value : totalPublished, Label : 'Published' },
    { $Type : 'UI.DataField', Value : totalFailed,    Label : 'Failed' }
  ],
  UI.Facets : [
    { $Type : 'UI.ReferenceFacet', Label : 'Run Details', Target : '@UI.FieldGroup#RunDetails' },
    { $Type : 'UI.ReferenceFacet', Label : 'Logs',        Target : 'logs/@UI.LineItem' },
    { $Type : 'UI.ReferenceFacet', Label : 'Publication', Target : 'publication/@UI.FieldGroup#PubDetails' }
  ],
  UI.FieldGroup#RunDetails : {
    Label : 'Run Details',
    Data  : [
      { $Type : 'UI.DataField', Value : status_code,    Label : 'Status' },
      { $Type : 'UI.DataField', Value : triggerType,    Label : 'Trigger Type' },
      { $Type : 'UI.DataField', Value : triggeredBy,    Label : 'Triggered By' },
      { $Type : 'UI.DataField', Value : startedAt,      Label : 'Started At' },
      { $Type : 'UI.DataField', Value : finishedAt,     Label : 'Finished At' },
      { $Type : 'UI.DataField', Value : totalExtracted, Label : 'Total Extracted' },
      { $Type : 'UI.DataField', Value : totalPublished, Label : 'Total Published' },
      { $Type : 'UI.DataField', Value : totalFailed,    Label : 'Total Failed' },
      { $Type : 'UI.DataField', Value : errorSummary,   Label : 'Error Summary' }
    ]
  }
);

// ─── ExtractionRunLogs ─────────────────────────────────────────────────────────

annotate ExtractionService.ExtractionRunLogs with @(
  UI.LineItem : [
    { $Type : 'UI.DataField', Value : level,      Label : 'Level' },
    { $Type : 'UI.DataField', Value : mappingRef, Label : 'Mapping' },
    { $Type : 'UI.DataField', Value : message,    Label : 'Message' },
    { $Type : 'UI.DataField', Value : recordRef,  Label : 'Record Ref' }
  ]
);

// ─── PublicationResults ────────────────────────────────────────────────────────

annotate ExtractionService.PublicationResults with @(
  UI.FieldGroup#PubDetails : {
    Label : 'LAP Publication',
    Data  : [
      { $Type : 'UI.DataField', Value : lapSessionId,   Label : 'Session ID' },
      { $Type : 'UI.DataField', Value : mode,           Label : 'Mode' },
      { $Type : 'UI.DataField', Value : dryRun,         Label : 'Dry Run' },
      { $Type : 'UI.DataField', Value : nodesPublished, Label : 'Nodes Published' },
      { $Type : 'UI.DataField', Value : edgesPublished, Label : 'Edges Published' },
      { $Type : 'UI.DataField', Value : nodesRejected,  Label : 'Nodes Rejected' },
      { $Type : 'UI.DataField', Value : edgesRejected,  Label : 'Edges Rejected' },
      { $Type : 'UI.DataField', Value : publishedAt,    Label : 'Published At' }
    ]
  }
);
