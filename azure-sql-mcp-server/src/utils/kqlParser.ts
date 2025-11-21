/**
 * KQL (Kusto Query Language) Parser and Query Builder
 * Helps construct safe and efficient KQL queries for Log Analytics
 */

import { logger } from './logger.js';

export interface KQLQuery {
  query: string;
  timeRange: string;
  parameters?: Record<string, any>;
}

export class KQLQueryBuilder {
  private tableName: string;
  private whereClauses: string[] = [];
  private projectColumns: string[] = [];
  private summarizeBy: string = '';
  private orderBy: string = '';
  private limitCount: number = 0;
  private timeColumn: string = 'TimeGenerated';
  private timeRange: string = '24h';

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  /**
   * Set the time range for the query
   */
  setTimeRange(range: string, column: string = 'TimeGenerated'): this {
    this.timeRange = range;
    this.timeColumn = column;
    return this;
  }

  /**
   * Add a where clause
   */
  where(condition: string): this {
    this.whereClauses.push(condition);
    return this;
  }

  /**
   * Select specific columns
   */
  project(...columns: string[]): this {
    this.projectColumns = columns;
    return this;
  }

  /**
   * Add summarization
   */
  summarize(aggregation: string): this {
    this.summarizeBy = aggregation;
    return this;
  }

  /**
   * Add ordering
   */
  orderByDesc(column: string): this {
    this.orderBy = `${column} desc`;
    return this;
  }

  orderByAsc(column: string): this {
    this.orderBy = `${column} asc`;
    return this;
  }

  /**
   * Limit results
   */
  limit(count: number): this {
    this.limitCount = count;
    return this;
  }

  /**
   * Build the final KQL query
   */
  build(): string {
    let query = this.tableName;

    // Add time range filter
    const timeRangeFilter = `${this.timeColumn} >= ago(${this.timeRange})`;
    query += `\n| where ${timeRangeFilter}`;

    // Add where clauses
    if (this.whereClauses.length > 0) {
      this.whereClauses.forEach(clause => {
        query += `\n| where ${clause}`;
      });
    }

    // Add project
    if (this.projectColumns.length > 0) {
      query += `\n| project ${this.projectColumns.join(', ')}`;
    }

    // Add summarize
    if (this.summarizeBy) {
      query += `\n| summarize ${this.summarizeBy}`;
    }

    // Add order by
    if (this.orderBy) {
      query += `\n| order by ${this.orderBy}`;
    }

    // Add limit
    if (this.limitCount > 0) {
      query += `\n| limit ${this.limitCount}`;
    }

    return query;
  }

  /**
   * Get the query object
   */
  getQuery(): KQLQuery {
    return {
      query: this.build(),
      timeRange: this.timeRange
    };
  }
}

/**
 * Common KQL query templates for Azure infrastructure
 */
export class KQLTemplates {
  /**
   * Query for VM performance metrics
   */
  static vmPerformanceMetrics(
    vmName: string,
    metricType: 'CPU' | 'Memory' | 'Disk' | 'Network' | 'ALL',
    timeRange: string = '1h'
  ): string {
    const metrics = {
      CPU: 'Percentage CPU',
      Memory: 'Available Memory Bytes',
      Disk: 'Disk Read Bytes,Disk Write Bytes',
      Network: 'Network In Total,Network Out Total',
      ALL: '*'
    };

    return new KQLQueryBuilder('Perf')
      .setTimeRange(timeRange)
      .where(`Computer == "${vmName}"`)
      .where(metricType !== 'ALL' ? `CounterName in ("${metrics[metricType]}")` : 'true')
      .project('TimeGenerated', 'Computer', 'CounterName', 'CounterValue')
      .orderByDesc('TimeGenerated')
      .build();
  }

  /**
   * Query for SQL Server errors
   */
  static sqlServerErrors(
    serverName?: string,
    severity: 'ERROR' | 'WARNING' | 'INFO' | 'ALL' = 'ALL',
    timeRange: string = '24h',
    searchText?: string
  ): string {
    const builder = new KQLQueryBuilder('Event')
      .setTimeRange(timeRange)
      .where('Source == "MSSQLSERVER" or Source == "SQLSERVERAGENT"');

    if (serverName) {
      builder.where(`Computer == "${serverName}"`);
    }

    if (severity !== 'ALL') {
      const levelMap = { ERROR: 1, WARNING: 2, INFO: 4 };
      builder.where(`EventLevelName == "${severity}"`);
    }

    if (searchText) {
      builder.where(`RenderedDescription contains "${searchText}"`);
    }

    return builder
      .project('TimeGenerated', 'Computer', 'EventLevelName', 'EventID', 'RenderedDescription')
      .orderByDesc('TimeGenerated')
      .limit(1000)
      .build();
  }

  /**
   * Query for Windows Event Logs
   */
  static windowsEventLogs(
    computerName: string,
    logName: 'System' | 'Application' | 'Security',
    eventLevel: 'Error' | 'Warning' | 'Information' | 'ALL' = 'ALL',
    timeRange: string = '24h',
    eventId?: number
  ): string {
    const builder = new KQLQueryBuilder('Event')
      .setTimeRange(timeRange)
      .where(`Computer == "${computerName}"`)
      .where(`EventLog == "${logName}"`);

    if (eventLevel !== 'ALL') {
      builder.where(`EventLevelName == "${eventLevel}"`);
    }

    if (eventId) {
      builder.where(`EventID == ${eventId}`);
    }

    return builder
      .project('TimeGenerated', 'EventID', 'EventLevelName', 'Source', 'RenderedDescription')
      .orderByDesc('TimeGenerated')
      .limit(500)
      .build();
  }

  /**
   * Query for failed Azure Backup jobs
   */
  static failedBackupJobs(
    vaultName?: string,
    timeRange: string = '24h'
  ): string {
    const builder = new KQLQueryBuilder('AzureBackupJob')
      .setTimeRange(timeRange)
      .where('JobOperation == "Backup"')
      .where('JobStatus == "Failed" or JobStatus == "CompletedWithWarnings"');

    if (vaultName) {
      builder.where(`VaultName == "${vaultName}"`);
    }

    return builder
      .project(
        'TimeGenerated',
        'VaultName',
        'BackupItemName',
        'JobStatus',
        'JobOperation',
        'JobFailureCode',
        'JobDurationInSecs'
      )
      .orderByDesc('TimeGenerated')
      .limit(100)
      .build();
  }

  /**
   * Query for Azure Alerts
   */
  static azureAlerts(
    severity: number[] = [0, 1, 2],
    state: 'New' | 'Acknowledged' | 'Closed' | 'ALL' = 'New',
    timeRange: string = '24h'
  ): string {
    const builder = new KQLQueryBuilder('AzureMetrics')
      .setTimeRange(timeRange, 'TimeRaised');

    if (severity.length > 0) {
      builder.where(`Severity in (${severity.join(', ')})`);
    }

    if (state !== 'ALL') {
      builder.where(`AlertState == "${state}"`);
    }

    return builder
      .project(
        'TimeRaised',
        'AlertName',
        'Severity',
        'AlertState',
        'ResourceId',
        'Description'
      )
      .orderByDesc('TimeRaised')
      .limit(200)
      .build();
  }

  /**
   * Query for Always On AG health
   */
  static alwaysOnAGHealth(
    serverName: string,
    agName?: string,
    timeRange: string = '1h'
  ): string {
    const builder = new KQLQueryBuilder('Event')
      .setTimeRange(timeRange)
      .where(`Computer == "${serverName}"`)
      .where('Source == "MSSQLSERVER"')
      .where('EventID in (35264, 35265, 35266, 35267, 35268, 41142, 41144, 1480, 1481)'); // AG-related event IDs

    if (agName) {
      builder.where(`RenderedDescription contains "${agName}"`);
    }

    return builder
      .project('TimeGenerated', 'EventID', 'EventLevelName', 'RenderedDescription')
      .orderByDesc('TimeGenerated')
      .limit(100)
      .build();
  }

  /**
   * Query for slow queries / performance
   */
  static slowQueries(
    serverName: string,
    durationThresholdSeconds: number = 30,
    timeRange: string = '1h'
  ): string {
    return `
AzureDiagnostics
| where TimeGenerated >= ago(${timeRange})
| where Resource == "${serverName}"
| where Category == "SQLServerQueryStoreRuntimeStatistics"
| where duration_s > ${durationThresholdSeconds}
| project TimeGenerated, query_id, query_text = query_text_s, duration_s, cpu_time_s, logical_reads
| order by duration_s desc
| limit 50
    `.trim();
  }

  /**
   * Query for resource health changes
   */
  static resourceHealthChanges(
    resourceId?: string,
    timeRange: string = '7d'
  ): string {
    const builder = new KQLQueryBuilder('AzureActivity')
      .setTimeRange(timeRange)
      .where('OperationNameValue == "MICROSOFT.RESOURCEHEALTH/HEALTHEVENT/ACTIVATED/ACTION"');

    if (resourceId) {
      builder.where(`ResourceId == "${resourceId}"`);
    }

    return builder
      .project(
        'TimeGenerated',
        'ResourceId',
        'ResourceType',
        'OperationName',
        'ActivityStatusValue',
        'Properties'
      )
      .orderByDesc('TimeGenerated')
      .build();
  }
}

/**
 * Escape special characters in KQL
 */
export function escapeKQL(value: string): string {
  return value.replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

/**
 * Parse time range string to hours
 */
export function parseTimeRange(timeRange: string): number {
  const match = timeRange.match(/^(\d+)([hdwm])$/);
  if (!match) {
    logger.warn(`Invalid time range format: ${timeRange}, defaulting to 1h`);
    return 1;
  }

  const [, value, unit] = match;
  const num = parseInt(value, 10);

  const hours = {
    h: num,
    d: num * 24,
    w: num * 24 * 7,
    m: num * 24 * 30
  };

  return hours[unit as keyof typeof hours] || 1;
}

export default {
  KQLQueryBuilder,
  KQLTemplates,
  escapeKQL,
  parseTimeRange
};
