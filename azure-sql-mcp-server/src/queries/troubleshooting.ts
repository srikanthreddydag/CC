/**
 * Troubleshooting Query Templates
 * Common diagnostic workflows and queries
 */

import { KQLQueryBuilder } from '../utils/kqlParser.js';

/**
 * Troubleshooting Workflows
 */
export class TroubleshootingWorkflows {
  /**
   * VM Won't Start - Diagnostic workflow
   */
  static vmWontStartDiagnostics(vmName: string): string[] {
    return [
      `Check VM provisioning state and power state`,
      `Review boot diagnostics logs`,
      `Check for recent Azure service health issues`,
      `Verify NSG rules allow necessary traffic`,
      `Check disk encryption status`,
      `Review Azure Activity Log for failed operations`,
      `Verify VM agent status`,
      `Check for quota limits in subscription`
    ];
  }

  /**
   * AG is Slow - Investigation workflow
   */
  static agSlowInvestigation(agName: string): string[] {
    return [
      `Check synchronization lag for all databases`,
      `Review network latency between replicas`,
      `Check disk I/O performance on all replicas`,
      `Verify log send queue and redo queue sizes`,
      `Check for blocking on primary replica`,
      `Review SQL Server wait statistics`,
      `Check for long-running transactions`,
      `Verify backup jobs are not interfering`,
      `Review AG-specific error logs`,
      `Check Windows Cluster logs for issues`
    ];
  }

  /**
   * Backup Failed - Investigation workflow
   */
  static backupFailedInvestigation(backupName: string): string[] {
    return [
      `Check backup job error details`,
      `Verify disk space on backup target`,
      `Check database state (ONLINE, OFFLINE, etc.)`,
      `Review SQL Agent job history`,
      `Verify backup account permissions`,
      `Check for long-running transactions`,
      `Review SQL Server error logs`,
      `Verify backup retention vault connectivity`,
      `Check for VSS/snapshot issues`,
      `Review Azure Backup service health`
    ];
  }

  /**
   * High CPU - Diagnostic queries
   */
  static highCpuDiagnostics(): {sql: string; kql: string} {
    return {
      sql: `
-- Top CPU consuming queries
SELECT TOP 20
    total_worker_time/execution_count AS avg_cpu_cost,
    execution_count,
    (SELECT SUBSTRING(text, statement_start_offset/2+1,
        ((CASE WHEN statement_end_offset = -1
            THEN LEN(CONVERT(nvarchar(MAX), text)) * 2
            ELSE statement_end_offset END - statement_start_offset)/2) + 1)
        FROM sys.dm_exec_sql_text(sql_handle)) AS query_text
FROM sys.dm_exec_query_stats
ORDER BY avg_cpu_cost DESC;
      `.trim(),
      kql: new KQLQueryBuilder('Perf')
        .setTimeRange('1h')
        .where('CounterName == "% Processor Time"')
        .where('InstanceName == "_Total"')
        .project('TimeGenerated', 'Computer', 'CounterValue')
        .orderByDesc('TimeGenerated')
        .build()
    };
  }
}

export default TroubleshootingWorkflows;
