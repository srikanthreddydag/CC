/**
 * SQL Query Helper Module
 * Provides safe, reusable SQL query templates for SQL Server management
 */

import { logger } from './logger.js';

/**
 * SQL Query Templates for Always On Availability Groups
 */
export class AlwaysOnQueries {
  /**
   * Get comprehensive AG health information
   */
  static getAGHealth(): string {
    return `
SELECT
    ag.name AS availability_group_name,
    ag.is_distributed,
    ar.replica_server_name,
    ar.availability_mode_desc,
    ar.failover_mode_desc,
    ar.primary_role_allow_connections_desc,
    ar.secondary_role_allow_connections_desc,
    ars.role_desc AS current_role,
    ars.operational_state_desc,
    ars.connected_state_desc,
    ars.synchronization_health_desc,
    ars.last_connect_error_description,
    ars.last_connect_error_timestamp
FROM sys.availability_groups ag
INNER JOIN sys.availability_replicas ar
    ON ag.group_id = ar.group_id
INNER JOIN sys.dm_hadr_availability_replica_states ars
    ON ar.replica_id = ars.replica_id
ORDER BY ag.name, ar.replica_server_name;
    `.trim();
  }

  /**
   * Get detailed synchronization status
   */
  static getSynchronizationStatus(agName?: string): string {
    const whereClause = agName ? `WHERE ag.name = '${agName.replace(/'/g, "''")}'` : '';

    return `
SELECT
    ag.name AS availability_group_name,
    ar.replica_server_name,
    db_name(drs.database_id) AS database_name,
    drs.synchronization_state_desc,
    drs.synchronization_health_desc,
    drs.database_state_desc,
    drs.is_suspended,
    drs.suspend_reason_desc,
    drs.last_commit_time,
    drs.last_hardened_time,
    DATEDIFF(SECOND, drs.last_hardened_time, drs.last_commit_time) AS estimated_data_loss_seconds,
    drs.log_send_queue_size,
    drs.log_send_rate,
    drs.redo_queue_size,
    drs.redo_rate,
    drs.filestream_send_rate,
    drs.last_sent_time,
    drs.last_received_time,
    drs.last_redone_time
FROM sys.dm_hadr_database_replica_states drs
INNER JOIN sys.availability_replicas ar
    ON drs.replica_id = ar.replica_id
INNER JOIN sys.availability_groups ag
    ON ar.group_id = ag.group_id
${whereClause}
ORDER BY ag.name, ar.replica_server_name, database_name;
    `.trim();
  }

  /**
   * Get AG listener information
   */
  static getListenerInfo(agName?: string): string {
    const whereClause = agName ? `WHERE ag.name = '${agName.replace(/'/g, "''")}'` : '';

    return `
SELECT
    ag.name AS availability_group_name,
    agl.dns_name AS listener_name,
    agl.port,
    agl.is_conformant,
    aglaip.ip_address,
    aglaip.ip_subnet_mask,
    aglaip.is_dhcp,
    aglaip.network_subnet_ip,
    aglaip.network_subnet_prefix_length,
    aglaip.network_subnet_ipv4_mask,
    aglaip.state_desc AS ip_state
FROM sys.availability_group_listeners agl
INNER JOIN sys.availability_groups ag
    ON agl.group_id = ag.group_id
INNER JOIN sys.availability_group_listener_ip_addresses aglaip
    ON agl.listener_id = aglaip.listener_id
${whereClause}
ORDER BY ag.name, agl.dns_name;
    `.trim();
  }

  /**
   * Check failover readiness
   */
  static getFailoverReadiness(agName: string): string {
    return `
DECLARE @AGName NVARCHAR(128) = '${agName.replace(/'/g, "''")}';

SELECT
    ag.name AS availability_group_name,
    ar.replica_server_name,
    ars.role_desc,
    ar.failover_mode_desc,
    ars.synchronization_health_desc,
    COUNT(drs.database_id) AS database_count,
    SUM(CASE WHEN drs.synchronization_state_desc = 'SYNCHRONIZED' THEN 1 ELSE 0 END) AS synchronized_count,
    SUM(CASE WHEN drs.is_suspended = 1 THEN 1 ELSE 0 END) AS suspended_count,
    MAX(DATEDIFF(SECOND, drs.last_hardened_time, drs.last_commit_time)) AS max_estimated_data_loss_seconds,
    CASE
        WHEN ar.failover_mode_desc = 'MANUAL' THEN 'READY'
        WHEN COUNT(drs.database_id) = SUM(CASE WHEN drs.synchronization_state_desc = 'SYNCHRONIZED' THEN 1 ELSE 0 END)
             AND SUM(CASE WHEN drs.is_suspended = 1 THEN 1 ELSE 0 END) = 0
        THEN 'READY'
        ELSE 'NOT_READY'
    END AS failover_readiness
FROM sys.availability_groups ag
INNER JOIN sys.availability_replicas ar
    ON ag.group_id = ar.group_id
INNER JOIN sys.dm_hadr_availability_replica_states ars
    ON ar.replica_id = ars.replica_id
LEFT JOIN sys.dm_hadr_database_replica_states drs
    ON ar.replica_id = drs.replica_id
WHERE ag.name = @AGName
    AND ars.role_desc = 'SECONDARY'
GROUP BY ag.name, ar.replica_server_name, ars.role_desc, ar.failover_mode_desc, ars.synchronization_health_desc;
    `.trim();
  }

  /**
   * Get databases in AG
   */
  static getAGDatabases(agName: string): string {
    return `
SELECT
    ag.name AS availability_group_name,
    db_name(drs.database_id) AS database_name,
    ar.replica_server_name,
    drs.synchronization_state_desc,
    drs.synchronization_health_desc,
    drs.database_state_desc,
    db.recovery_model_desc,
    db.log_reuse_wait_desc,
    (SELECT SUM(size) * 8 / 1024 FROM sys.master_files WHERE database_id = db.database_id) AS size_mb
FROM sys.dm_hadr_database_replica_states drs
INNER JOIN sys.availability_replicas ar
    ON drs.replica_id = ar.replica_id
INNER JOIN sys.availability_groups ag
    ON ar.group_id = ag.group_id
INNER JOIN sys.databases db
    ON drs.database_id = db.database_id
WHERE ag.name = '${agName.replace(/'/g, "''")}'
ORDER BY database_name, ar.replica_server_name;
    `.trim();
  }
}

/**
 * SQL Query Templates for Backup Management
 */
export class BackupQueries {
  /**
   * Get last backup information for all databases
   */
  static getLastBackups(databaseName?: string): string {
    const whereClause = databaseName ? `WHERE d.name = '${databaseName.replace(/'/g, "''")}'` : '';

    return `
SELECT
    d.name AS database_name,
    d.recovery_model_desc,
    d.state_desc,
    MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END) AS last_full_backup,
    MAX(CASE WHEN b.type = 'I' THEN b.backup_finish_date END) AS last_differential_backup,
    MAX(CASE WHEN b.type = 'L' THEN b.backup_finish_date END) AS last_log_backup,
    MAX(CASE WHEN b.type = 'D' THEN b.backup_size / 1024 / 1024 END) AS last_full_backup_size_mb,
    MAX(CASE WHEN b.type = 'D' THEN DATEDIFF(SECOND, b.backup_start_date, b.backup_finish_date) END) AS last_full_backup_duration_seconds,
    DATEDIFF(HOUR, MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END), GETDATE()) AS hours_since_full_backup,
    DATEDIFF(HOUR, MAX(CASE WHEN b.type = 'L' THEN b.backup_finish_date END), GETDATE()) AS hours_since_log_backup
FROM sys.databases d
LEFT JOIN msdb.dbo.backupset b
    ON d.name = b.database_name
${whereClause}
GROUP BY d.name, d.recovery_model_desc, d.state_desc
ORDER BY d.name;
    `.trim();
  }

  /**
   * Get recent failed backups
   */
  static getFailedBackups(daysBack: number = 7): string {
    return `
SELECT TOP 100
    bs.database_name,
    bs.type AS backup_type,
    CASE bs.type
        WHEN 'D' THEN 'FULL'
        WHEN 'I' THEN 'DIFFERENTIAL'
        WHEN 'L' THEN 'LOG'
        ELSE 'OTHER'
    END AS backup_type_desc,
    bs.backup_start_date,
    bs.backup_finish_date,
    DATEDIFF(SECOND, bs.backup_start_date, bs.backup_finish_date) AS duration_seconds,
    bs.backup_size / 1024 / 1024 AS backup_size_mb,
    bmf.physical_device_name,
    CASE bs.is_snapshot
        WHEN 1 THEN 'Snapshot'
        ELSE 'Regular'
    END AS backup_method,
    bs.server_name,
    bs.user_name,
    bs.compressed_backup_size / 1024 / 1024 AS compressed_size_mb
FROM msdb.dbo.backupset bs
INNER JOIN msdb.dbo.backupmediafamily bmf
    ON bs.media_set_id = bmf.media_set_id
WHERE bs.backup_finish_date >= DATEADD(DAY, -${daysBack}, GETDATE())
    AND (bs.backup_finish_date IS NULL OR DATEDIFF(SECOND, bs.backup_start_date, bs.backup_finish_date) < 0)
ORDER BY bs.backup_start_date DESC;
    `.trim();
  }

  /**
   * Check backup compliance
   */
  static checkBackupCompliance(fullBackupSLAHours: number = 24, logBackupSLAHours: number = 1): string {
    return `
WITH BackupStatus AS (
    SELECT
        d.name AS database_name,
        d.recovery_model_desc,
        d.state_desc,
        MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END) AS last_full_backup,
        MAX(CASE WHEN b.type = 'L' THEN b.backup_finish_date END) AS last_log_backup,
        DATEDIFF(HOUR, MAX(CASE WHEN b.type = 'D' THEN b.backup_finish_date END), GETDATE()) AS hours_since_full,
        DATEDIFF(HOUR, MAX(CASE WHEN b.type = 'L' THEN b.backup_finish_date END), GETDATE()) AS hours_since_log
    FROM sys.databases d
    LEFT JOIN msdb.dbo.backupset b
        ON d.name = b.database_name
    WHERE d.database_id > 4  -- Exclude system databases
        AND d.state_desc = 'ONLINE'
    GROUP BY d.name, d.recovery_model_desc, d.state_desc
)
SELECT
    database_name,
    recovery_model_desc,
    last_full_backup,
    last_log_backup,
    hours_since_full,
    hours_since_log,
    CASE
        WHEN last_full_backup IS NULL THEN 'CRITICAL: No full backup found'
        WHEN hours_since_full > ${fullBackupSLAHours} THEN 'WARNING: Full backup SLA exceeded'
        ELSE 'OK'
    END AS full_backup_compliance,
    CASE
        WHEN recovery_model_desc IN ('FULL', 'BULK_LOGGED') THEN
            CASE
                WHEN last_log_backup IS NULL THEN 'CRITICAL: No log backup found'
                WHEN hours_since_log > ${logBackupSLAHours} THEN 'WARNING: Log backup SLA exceeded'
                ELSE 'OK'
            END
        ELSE 'N/A'
    END AS log_backup_compliance
FROM BackupStatus
ORDER BY
    CASE
        WHEN last_full_backup IS NULL THEN 1
        WHEN hours_since_full > ${fullBackupSLAHours} THEN 2
        ELSE 3
    END,
    hours_since_full DESC;
    `.trim();
  }
}

/**
 * SQL Query Templates for Performance Monitoring
 */
export class PerformanceQueries {
  /**
   * Get top slow queries
   */
  static getSlowQueries(minDurationSeconds: number = 30, topN: number = 20): string {
    return `
SELECT TOP ${topN}
    qs.execution_count,
    qs.total_elapsed_time / 1000000 AS total_elapsed_time_seconds,
    qs.total_elapsed_time / 1000000 / qs.execution_count AS avg_elapsed_time_seconds,
    qs.total_worker_time / 1000000 AS total_cpu_time_seconds,
    qs.total_worker_time / 1000000 / qs.execution_count AS avg_cpu_time_seconds,
    qs.total_logical_reads,
    qs.total_logical_reads / qs.execution_count AS avg_logical_reads,
    qs.total_logical_writes,
    qs.last_execution_time,
    SUBSTRING(qt.text, (qs.statement_start_offset/2) + 1,
        ((CASE qs.statement_end_offset
            WHEN -1 THEN DATALENGTH(qt.text)
            ELSE qs.statement_end_offset
        END - qs.statement_start_offset)/2) + 1) AS query_text,
    qp.query_plan
FROM sys.dm_exec_query_stats qs
CROSS APPLY sys.dm_exec_sql_text(qs.sql_handle) qt
CROSS APPLY sys.dm_exec_query_plan(qs.plan_handle) qp
WHERE qs.total_elapsed_time / 1000000 / qs.execution_count > ${minDurationSeconds}
ORDER BY avg_elapsed_time_seconds DESC;
    `.trim();
  }

  /**
   * Get current blocking sessions
   */
  static getBlockingSessions(): string {
    return `
SELECT
    blocking.session_id AS blocking_session_id,
    blocked.session_id AS blocked_session_id,
    blocking_db.name AS blocking_database,
    blocked_db.name AS blocked_database,
    blocking.login_name AS blocking_user,
    blocked.login_name AS blocked_user,
    blocking.host_name AS blocking_host,
    blocked.host_name AS blocked_host,
    blocking.program_name AS blocking_program,
    blocked.program_name AS blocked_program,
    blocking.status AS blocking_status,
    blocked.status AS blocked_status,
    blocking.command AS blocking_command,
    blocked.command AS blocked_command,
    blocked.wait_time AS wait_time_ms,
    blocked.wait_type,
    blocked_text.text AS blocked_query_text,
    blocking_text.text AS blocking_query_text
FROM sys.dm_exec_sessions blocking
INNER JOIN sys.dm_exec_sessions blocked
    ON blocking.session_id = blocked.blocking_session_id
LEFT JOIN sys.databases blocking_db
    ON blocking.database_id = blocking_db.database_id
LEFT JOIN sys.databases blocked_db
    ON blocked.database_id = blocked_db.database_id
OUTER APPLY sys.dm_exec_sql_text(blocking.most_recent_sql_handle) blocking_text
OUTER APPLY sys.dm_exec_sql_text(blocked.most_recent_sql_handle) blocked_text
WHERE blocking.session_id <> blocked.session_id
ORDER BY blocked.wait_time DESC;
    `.trim();
  }

  /**
   * Get wait statistics
   */
  static getWaitStatistics(): string {
    return `
WITH Waits AS (
    SELECT
        wait_type,
        wait_time_ms / 1000.0 AS wait_time_seconds,
        waiting_tasks_count,
        (wait_time_ms - signal_wait_time_ms) / 1000.0 AS resource_wait_time_seconds,
        signal_wait_time_ms / 1000.0 AS signal_wait_time_seconds,
        100.0 * wait_time_ms / SUM(wait_time_ms) OVER() AS percentage
    FROM sys.dm_os_wait_stats
    WHERE wait_type NOT IN (
        'CLR_SEMAPHORE', 'LAZYWRITER_SLEEP', 'RESOURCE_QUEUE', 'SLEEP_TASK',
        'SLEEP_SYSTEMTASK', 'SQLTRACE_BUFFER_FLUSH', 'WAITFOR', 'LOGMGR_QUEUE',
        'CHECKPOINT_QUEUE', 'REQUEST_FOR_DEADLOCK_SEARCH', 'XE_TIMER_EVENT',
        'BROKER_TO_FLUSH', 'BROKER_TASK_STOP', 'CLR_MANUAL_EVENT', 'CLR_AUTO_EVENT',
        'DISPATCHER_QUEUE_SEMAPHORE', 'FT_IFTS_SCHEDULER_IDLE_WAIT',
        'XE_DISPATCHER_WAIT', 'XE_DISPATCHER_JOIN', 'SQLTRACE_INCREMENTAL_FLUSH_SLEEP'
    )
)
SELECT TOP 20
    wait_type,
    waiting_tasks_count,
    wait_time_seconds,
    resource_wait_time_seconds,
    signal_wait_time_seconds,
    percentage
FROM Waits
WHERE percentage > 0.1
ORDER BY wait_time_seconds DESC;
    `.trim();
  }

  /**
   * Get database size and space usage
   */
  static getDatabaseSpaceUsage(): string {
    return `
SELECT
    d.name AS database_name,
    d.state_desc,
    d.recovery_model_desc,
    (SELECT SUM(size) * 8 / 1024
     FROM sys.master_files
     WHERE database_id = d.database_id AND type = 0) AS data_size_mb,
    (SELECT SUM(size) * 8 / 1024
     FROM sys.master_files
     WHERE database_id = d.database_id AND type = 1) AS log_size_mb,
    (SELECT SUM(size) * 8 / 1024
     FROM sys.master_files
     WHERE database_id = d.database_id) AS total_size_mb
FROM sys.databases d
WHERE d.database_id > 4
ORDER BY total_size_mb DESC;
    `.trim();
  }

  /**
   * Get SQL Agent job status
   */
  static getSQLAgentJobs(status: 'FAILED' | 'RUNNING' | 'SUCCEEDED' | 'ALL' = 'ALL', hoursBack: number = 24): string {
    const statusFilter = status !== 'ALL' ? `AND jh.run_status = ${status === 'FAILED' ? 0 : status === 'SUCCEEDED' ? 1 : 4}` : '';

    return `
WITH JobStatus AS (
    SELECT
        j.job_id,
        j.name AS job_name,
        j.enabled,
        jh.step_id,
        jh.step_name,
        jh.run_date,
        jh.run_time,
        jh.run_status,
        CASE jh.run_status
            WHEN 0 THEN 'Failed'
            WHEN 1 THEN 'Succeeded'
            WHEN 2 THEN 'Retry'
            WHEN 3 THEN 'Canceled'
            WHEN 4 THEN 'In Progress'
        END AS status_desc,
        jh.run_duration,
        jh.message,
        ROW_NUMBER() OVER (PARTITION BY j.job_id ORDER BY jh.run_date DESC, jh.run_time DESC) AS rn
    FROM msdb.dbo.sysjobs j
    INNER JOIN msdb.dbo.sysjobhistory jh
        ON j.job_id = jh.job_id
    WHERE jh.step_id = 0  -- Overall job outcome
        AND CAST(
            CAST(jh.run_date AS VARCHAR(8)) + ' ' +
            STUFF(STUFF(RIGHT('000000' + CAST(jh.run_time AS VARCHAR(6)), 6), 5, 0, ':'), 3, 0, ':')
            AS DATETIME
        ) >= DATEADD(HOUR, -${hoursBack}, GETDATE())
        ${statusFilter}
)
SELECT
    job_name,
    enabled,
    status_desc,
    run_date,
    run_time,
    run_duration,
    message
FROM JobStatus
WHERE rn = 1
ORDER BY run_date DESC, run_time DESC;
    `.trim();
  }
}

/**
 * SQL Query Templates for SQL Server Health
 */
export class HealthQueries {
  /**
   * Get SQL Server instance information
   */
  static getInstanceInfo(): string {
    return `
SELECT
    SERVERPROPERTY('ServerName') AS server_name,
    SERVERPROPERTY('MachineName') AS machine_name,
    SERVERPROPERTY('InstanceName') AS instance_name,
    SERVERPROPERTY('ProductVersion') AS product_version,
    SERVERPROPERTY('ProductLevel') AS product_level,
    SERVERPROPERTY('Edition') AS edition,
    SERVERPROPERTY('EngineEdition') AS engine_edition,
    SERVERPROPERTY('IsClustered') AS is_clustered,
    SERVERPROPERTY('IsHadrEnabled') AS is_hadr_enabled,
    SERVERPROPERTY('HadrManagerStatus') AS hadr_manager_status,
    SERVERPROPERTY('Collation') AS collation,
    (SELECT COUNT(*) FROM sys.databases WHERE state = 0) AS online_databases,
    (SELECT COUNT(*) FROM sys.dm_exec_sessions WHERE is_user_process = 1) AS user_connections;
    `.trim();
  }

  /**
   * Get SQL Server error log entries
   */
  static getErrorLog(searchText?: string): string {
    const searchFilter = searchText ? `, '${searchText.replace(/'/g, "''")}'` : '';

    return `
CREATE TABLE #ErrorLog (
    LogDate DATETIME,
    ProcessInfo NVARCHAR(100),
    LogText NVARCHAR(MAX)
);

INSERT INTO #ErrorLog
EXEC sp_readerrorlog 0, 1${searchFilter};

SELECT TOP 100
    LogDate,
    ProcessInfo,
    LogText,
    CASE
        WHEN LogText LIKE '%error%' OR LogText LIKE '%failed%' THEN 'ERROR'
        WHEN LogText LIKE '%warning%' THEN 'WARNING'
        ELSE 'INFO'
    END AS severity
FROM #ErrorLog
WHERE LogDate >= DATEADD(HOUR, -24, GETDATE())
ORDER BY LogDate DESC;

DROP TABLE #ErrorLog;
    `.trim();
  }

  /**
   * Get database files and growth settings
   */
  static getDatabaseFiles(): string {
    return `
SELECT
    db_name(mf.database_id) AS database_name,
    mf.name AS file_name,
    mf.physical_name,
    mf.type_desc AS file_type,
    mf.state_desc,
    mf.size * 8 / 1024 AS size_mb,
    mf.max_size,
    CASE mf.max_size
        WHEN -1 THEN 'Unlimited'
        WHEN 268435456 THEN 'Unlimited'
        ELSE CAST(mf.max_size * 8 / 1024 AS VARCHAR(50)) + ' MB'
    END AS max_size_desc,
    mf.growth,
    CASE mf.is_percent_growth
        WHEN 1 THEN CAST(mf.growth AS VARCHAR(10)) + '%'
        ELSE CAST(mf.growth * 8 / 1024 AS VARCHAR(10)) + ' MB'
    END AS growth_setting
FROM sys.master_files mf
ORDER BY database_name, file_type, file_name;
    `.trim();
  }
}

/**
 * Escape single quotes in SQL strings
 */
export function escapeSQLString(value: string): string {
  return value.replace(/'/g, "''");
}

/**
 * Build safe SQL WHERE clause from parameters
 */
export function buildWhereClause(params: Record<string, any>, paramPrefix: string = ''): string {
  const clauses: string[] = [];

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      if (typeof value === 'string') {
        clauses.push(`${key} = '${escapeSQLString(value)}'`);
      } else if (typeof value === 'number') {
        clauses.push(`${key} = ${value}`);
      } else if (typeof value === 'boolean') {
        clauses.push(`${key} = ${value ? 1 : 0}`);
      }
    }
  }

  return clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
}

export default {
  AlwaysOnQueries,
  BackupQueries,
  PerformanceQueries,
  HealthQueries,
  escapeSQLString,
  buildWhereClause
};
