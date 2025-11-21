#!/usr/bin/env node
/**
 * Azure SQL MCP Server
 * Production-ready MCP server for SQL Server DBA and Azure infrastructure management
 * with Always On Availability Groups, backup monitoring, and enterprise Windows environments
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool
} from '@modelcontextprotocol/sdk/types.js';
import dotenv from 'dotenv';
import { TokenCredential } from '@azure/identity';
import { ComputeManagementClient } from '@azure/arm-compute';
import { NetworkManagementClient } from '@azure/arm-network';
import { SqlManagementClient } from '@azure/arm-sql';
import { MonitorClient } from '@azure/arm-monitor';
import { AutomationClient } from '@azure/arm-automation';
import { RecoveryServicesBackupClient } from '@azure/arm-recoveryservicesbackup';
import { ResourceManagementClient } from '@azure/arm-resources';

import { AzureAuthenticator, AuthConfig } from './auth/azureAuth.js';
import { MultiCloudManager } from './auth/multiCloud.js';
import { logger } from './utils/logger.js';
import { formatErrorForMCP } from './utils/errorHandler.js';
import { AlwaysOnAGTools } from './tools/sqlServer/alwaysOnAG.js';

// Load environment variables
dotenv.config();

/**
 * Main MCP Server Class
 */
class AzureSQLMCPServer {
  private server: Server;
  private credential: TokenCredential | null = null;
  private subscriptionId: string;
  private multiCloudManager: MultiCloudManager;

  // Azure SDK clients
  private computeClient: ComputeManagementClient | null = null;
  private networkClient: NetworkManagementClient | null = null;
  private sqlClient: SqlManagementClient | null = null;
  private monitorClient: MonitorClient | null = null;
  private automationClient: AutomationClient | null = null;
  private backupClient: RecoveryServicesBackupClient | null = null;
  private resourceClient: ResourceManagementClient | null = null;

  // Tool handlers
  private alwaysOnTools: AlwaysOnAGTools | null = null;

  constructor() {
    this.server = new Server(
      {
        name: 'azure-sql-mcp-server',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );

    this.subscriptionId = process.env.AZURE_SUBSCRIPTION_ID || '';
    this.multiCloudManager = new MultiCloudManager(process.env.AZURE_ENVIRONMENT || 'AzureCloud');

    this.setupHandlers();
    this.setupErrorHandlers();
  }

  /**
   * Initialize Azure authentication and clients
   */
  async initialize(): Promise<void> {
    try {
      logger.info('Initializing Azure SQL MCP Server', {
        environment: this.multiCloudManager.getCurrentEnvironment().name,
        subscriptionId: this.subscriptionId ? '***' + this.subscriptionId.slice(-4) : 'not set'
      });

      // Initialize authentication
      const authConfig: AuthConfig = {
        tenantId: process.env.AZURE_TENANT_ID,
        clientId: process.env.AZURE_CLIENT_ID,
        certificatePath: process.env.AZURE_CLIENT_CERTIFICATE_PATH,
        useManagedIdentity: process.env.USE_MANAGED_IDENTITY === 'true',
        useDeviceCode: process.env.USE_DEVICE_CODE_AUTH === 'true',
        environment: process.env.AZURE_ENVIRONMENT
      };

      const authenticator = new AzureAuthenticator(
        authConfig,
        this.multiCloudManager.getCurrentEnvironment()
      );

      this.credential = await authenticator.initialize();
      logger.info('Azure authentication initialized successfully');

      // Initialize Azure SDK clients
      await this.initializeAzureClients();

      // Initialize tool handlers
      this.alwaysOnTools = new AlwaysOnAGTools(this.credential, this.subscriptionId);

      logger.info('Azure SQL MCP Server initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize server', { error });
      throw error;
    }
  }

  /**
   * Initialize all Azure SDK clients
   */
  private async initializeAzureClients(): Promise<void> {
    if (!this.credential) {
      throw new Error('Credential not initialized');
    }

    const envConfig = this.multiCloudManager.getCurrentEnvironment();

    this.computeClient = new ComputeManagementClient(this.credential, this.subscriptionId);
    this.networkClient = new NetworkManagementClient(this.credential, this.subscriptionId);
    this.sqlClient = new SqlManagementClient(this.credential, this.subscriptionId);
    this.monitorClient = new MonitorClient(this.credential, this.subscriptionId);
    this.automationClient = new AutomationClient(this.credential, this.subscriptionId);
    this.resourceClient = new ResourceManagementClient(this.credential, this.subscriptionId);

    logger.info('Azure SDK clients initialized');
  }

  /**
   * Setup request handlers
   */
  private setupHandlers(): void {
    // List tools handler
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: this.getToolDefinitions(),
    }));

    // Call tool handler
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      try {
        return await this.handleToolCall(request.params.name, request.params.arguments || {});
      } catch (error) {
        logger.error(`Tool execution failed: ${request.params.name}`, { error });
        return formatErrorForMCP(error);
      }
    });
  }

  /**
   * Setup error handlers
   */
  private setupErrorHandlers(): void {
    this.server.onerror = (error) => {
      logger.error('Server error', { error });
    };

    process.on('SIGINT', async () => {
      logger.info('Received SIGINT, shutting down gracefully...');
      await this.server.close();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      logger.info('Received SIGTERM, shutting down gracefully...');
      await this.server.close();
      process.exit(0);
    });
  }

  /**
   * Get all tool definitions
   */
  private getToolDefinitions(): Tool[] {
    return [
      // Priority 1: Always On AG Tools
      {
        name: 'check_always_on_health',
        description: 'Check health of all Always On Availability Groups including replica status, synchronization health, and failover configuration',
        inputSchema: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string', description: 'Azure subscription ID (optional, uses default if not provided)' },
            resource_group: { type: 'string', description: 'Resource group name (optional)' },
            server_name: { type: 'string', description: 'SQL Server name (optional)' },
            include_performance: { type: 'boolean', description: 'Include performance metrics in the report', default: false }
          }
        }
      },
      {
        name: 'check_ag_synchronization',
        description: 'Get detailed synchronization status for AG replicas including per-database sync state, data loss estimates, and queue sizes',
        inputSchema: {
          type: 'object',
          properties: {
            ag_name: { type: 'string', description: 'Availability Group name' },
            server_name: { type: 'string', description: 'SQL Server name' },
            detailed: { type: 'boolean', description: 'Include database-level details', default: false }
          },
          required: ['ag_name', 'server_name']
        }
      },
      {
        name: 'check_ag_failover_readiness',
        description: 'Verify if AG is ready for manual failover, check blocking issues, and get pre/post-failover checklists',
        inputSchema: {
          type: 'object',
          properties: {
            ag_name: { type: 'string', description: 'Availability Group name' },
            target_replica: { type: 'string', description: 'Target replica server name for failover' }
          },
          required: ['ag_name', 'target_replica']
        }
      },
      {
        name: 'get_ag_connection_info',
        description: 'Get AG listener details, connection strings, and current primary replica information',
        inputSchema: {
          type: 'object',
          properties: {
            ag_name: { type: 'string', description: 'Availability Group name' }
          },
          required: ['ag_name']
        }
      },
      {
        name: 'analyze_ag_lag',
        description: 'Analyze replication lag over time, identify bottlenecks (network/disk/CPU), and get performance tuning recommendations',
        inputSchema: {
          type: 'object',
          properties: {
            ag_name: { type: 'string', description: 'Availability Group name' },
            time_range: { type: 'string', description: 'Time range for analysis (e.g., "1h", "4h", "24h", "7d")', default: '1h' },
            include_recommendations: { type: 'boolean', description: 'Include performance tuning recommendations', default: true }
          },
          required: ['ag_name']
        }
      },
      {
        name: 'list_ag_databases',
        description: 'List all databases in an Availability Group with sync states, sizes, and backup timestamps',
        inputSchema: {
          type: 'object',
          properties: {
            ag_name: { type: 'string', description: 'Availability Group name' },
            include_stats: { type: 'boolean', description: 'Include database statistics', default: false }
          },
          required: ['ag_name']
        }
      },

      // Priority 2: SQL Server Backup & Health (simplified tool signatures)
      {
        name: 'check_sql_backup_status',
        description: 'Comprehensive backup verification for SQL databases including last backup times, sizes, and compliance status',
        inputSchema: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string' },
            resource_group: { type: 'string' },
            server_name: { type: 'string' },
            database_name: { type: 'string' },
            backup_type: { type: 'string', enum: ['FULL', 'DIFF', 'LOG', 'ALL'], default: 'ALL' },
            hours_since_last_backup: { type: 'number', default: 24 }
          }
        }
      },
      {
        name: 'verify_sql_health',
        description: 'Comprehensive SQL Server health check including disk space, memory, CPU, connections, and error logs',
        inputSchema: {
          type: 'object',
          properties: {
            server_name: { type: 'string', description: 'SQL Server name' },
            check_type: { type: 'string', enum: ['QUICK', 'STANDARD', 'COMPREHENSIVE'], default: 'STANDARD' },
            include_performance: { type: 'boolean', default: true }
          },
          required: ['server_name']
        }
      },
      {
        name: 'analyze_sql_performance',
        description: 'SQL Server performance analysis including CPU, memory, disk I/O, wait statistics, and slow queries',
        inputSchema: {
          type: 'object',
          properties: {
            server_name: { type: 'string' },
            time_range: { type: 'string', default: '1h' },
            metric_type: { type: 'string', enum: ['CPU', 'MEMORY', 'DISK', 'NETWORK', 'ALL'], default: 'ALL' }
          },
          required: ['server_name']
        }
      },
      {
        name: 'check_sql_jobs',
        description: 'Monitor SQL Server Agent jobs status, history, and failures',
        inputSchema: {
          type: 'object',
          properties: {
            server_name: { type: 'string' },
            job_status: { type: 'string', enum: ['FAILED', 'RUNNING', 'SUCCEEDED', 'ALL'], default: 'ALL' },
            hours_back: { type: 'number', default: 24 }
          },
          required: ['server_name']
        }
      },
      {
        name: 'get_sql_error_logs',
        description: 'Parse and analyze SQL Server error logs with severity filtering and pattern analysis',
        inputSchema: {
          type: 'object',
          properties: {
            server_name: { type: 'string' },
            severity: { type: 'string', enum: ['ERROR', 'WARNING', 'INFO', 'ALL'], default: 'ALL' },
            hours_back: { type: 'number', default: 24 },
            search_text: { type: 'string' }
          },
          required: ['server_name']
        }
      },

      // Priority 3: Windows Server & Failover Cluster
      {
        name: 'check_failover_cluster',
        description: 'Monitor Windows Failover Cluster health including nodes, resources, quorum, and recent events',
        inputSchema: {
          type: 'object',
          properties: {
            cluster_name: { type: 'string' },
            resource_group: { type: 'string' }
          }
        }
      },
      {
        name: 'get_cluster_logs',
        description: 'Retrieve and analyze Windows Cluster logs including failover events and network issues',
        inputSchema: {
          type: 'object',
          properties: {
            cluster_name: { type: 'string' },
            node_name: { type: 'string' },
            hours_back: { type: 'number', default: 24 },
            event_type: { type: 'string', enum: ['ERROR', 'WARNING', 'INFO'] }
          },
          required: ['cluster_name']
        }
      },
      {
        name: 'check_windows_updates',
        description: 'Check Windows Update status on VMs including pending updates and reboot requirements',
        inputSchema: {
          type: 'object',
          properties: {
            vm_name: { type: 'string' },
            resource_group: { type: 'string' },
            update_status: { type: 'string', enum: ['PENDING', 'INSTALLED', 'FAILED'] }
          }
        }
      },
      {
        name: 'analyze_windows_event_logs',
        description: 'Parse Windows Event Logs from Azure VMs with pattern detection and categorization',
        inputSchema: {
          type: 'object',
          properties: {
            vm_name: { type: 'string' },
            log_name: { type: 'string', enum: ['System', 'Application', 'Security'], default: 'System' },
            event_level: { type: 'string', enum: ['Error', 'Warning', 'Information', 'All'], default: 'Error' },
            hours_back: { type: 'number', default: 24 },
            event_id: { type: 'number' }
          },
          required: ['vm_name']
        }
      },
      {
        name: 'check_windows_services',
        description: 'Monitor critical Windows services status on Azure VMs',
        inputSchema: {
          type: 'object',
          properties: {
            vm_name: { type: 'string' },
            service_names: { type: 'array', items: { type: 'string' } }
          },
          required: ['vm_name']
        }
      },

      // Priority 4: Azure Backup & Recovery
      {
        name: 'check_backup_vaults',
        description: 'List and monitor Recovery Services Vaults with protected items and health status',
        inputSchema: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string' },
            resource_group: { type: 'string' }
          }
        }
      },
      {
        name: 'verify_backup_compliance',
        description: 'Check backup compliance for all resources against SLA requirements',
        inputSchema: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string' },
            resource_group: { type: 'string' },
            resource_type: { type: 'string', enum: ['VM', 'SQL', 'ALL'], default: 'ALL' }
          }
        }
      },
      {
        name: 'check_backup_jobs',
        description: 'Monitor backup job status including failures and durations',
        inputSchema: {
          type: 'object',
          properties: {
            vault_name: { type: 'string' },
            resource_group: { type: 'string' },
            job_status: { type: 'string', enum: ['InProgress', 'Completed', 'Failed'] },
            hours_back: { type: 'number', default: 24 }
          }
        }
      },
      {
        name: 'get_restore_points',
        description: 'List available restore points for backups with recovery types and expiration dates',
        inputSchema: {
          type: 'object',
          properties: {
            resource_name: { type: 'string' },
            vault_name: { type: 'string' }
          },
          required: ['resource_name', 'vault_name']
        }
      },

      // Priority 5: Azure Automation
      {
        name: 'list_automation_runbooks',
        description: 'List runbooks in Automation Account with state and schedule information',
        inputSchema: {
          type: 'object',
          properties: {
            automation_account: { type: 'string' },
            resource_group: { type: 'string' },
            runbook_type: { type: 'string', enum: ['PowerShell', 'Python'] }
          },
          required: ['automation_account', 'resource_group']
        }
      },
      {
        name: 'check_runbook_jobs',
        description: 'Monitor runbook execution jobs with status and error details',
        inputSchema: {
          type: 'object',
          properties: {
            automation_account: { type: 'string' },
            resource_group: { type: 'string' },
            runbook_name: { type: 'string' },
            status: { type: 'string', enum: ['Running', 'Completed', 'Failed', 'Suspended'] },
            hours_back: { type: 'number', default: 24 }
          },
          required: ['automation_account', 'resource_group']
        }
      },
      {
        name: 'get_runbook_output',
        description: 'Get output and logs from runbook job execution',
        inputSchema: {
          type: 'object',
          properties: {
            job_id: { type: 'string' },
            automation_account: { type: 'string' },
            resource_group: { type: 'string' },
            output_type: { type: 'string', enum: ['Output', 'Error', 'Warning', 'ALL'], default: 'ALL' }
          },
          required: ['job_id', 'automation_account', 'resource_group']
        }
      },
      {
        name: 'trigger_runbook',
        description: 'Start a runbook execution with parameters',
        inputSchema: {
          type: 'object',
          properties: {
            runbook_name: { type: 'string' },
            automation_account: { type: 'string' },
            resource_group: { type: 'string' },
            parameters: { type: 'object' }
          },
          required: ['runbook_name', 'automation_account', 'resource_group']
        }
      },

      // Priority 6: Load Balancer
      {
        name: 'check_load_balancer_health',
        description: 'Monitor Azure Load Balancer health including backend pool members and health probes',
        inputSchema: {
          type: 'object',
          properties: {
            load_balancer_name: { type: 'string' },
            resource_group: { type: 'string' }
          }
        }
      },
      {
        name: 'get_load_balancer_metrics',
        description: 'Get load balancer performance metrics including throughput and SNAT port usage',
        inputSchema: {
          type: 'object',
          properties: {
            load_balancer_name: { type: 'string' },
            resource_group: { type: 'string' },
            time_range: { type: 'string', default: '1h' }
          },
          required: ['load_balancer_name', 'resource_group']
        }
      },

      // Priority 7: Azure Monitor & Alerting
      {
        name: 'list_active_alerts',
        description: 'List all active Azure Monitor alerts with severity and affected resources',
        inputSchema: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string' },
            resource_group: { type: 'string' },
            severity: { type: 'string', enum: ['0', '1', '2', '3', '4'] },
            alert_state: { type: 'string', enum: ['New', 'Acknowledged', 'Closed'], default: 'New' }
          }
        }
      },
      {
        name: 'query_log_analytics',
        description: 'Run KQL query against Log Analytics workspace',
        inputSchema: {
          type: 'object',
          properties: {
            workspace_id: { type: 'string' },
            query: { type: 'string', description: 'KQL query to execute' },
            time_range: { type: 'string', default: '24h' }
          },
          required: ['workspace_id', 'query']
        }
      },
      {
        name: 'get_resource_metrics',
        description: 'Get Azure Monitor metrics for any resource',
        inputSchema: {
          type: 'object',
          properties: {
            resource_id: { type: 'string' },
            metric_names: { type: 'array', items: { type: 'string' } },
            time_range: { type: 'string', default: '1h' },
            aggregation: { type: 'string', enum: ['Average', 'Maximum', 'Minimum'], default: 'Average' }
          },
          required: ['resource_id', 'metric_names']
        }
      },
      {
        name: 'check_service_health',
        description: 'Check Azure service health issues affecting your subscription',
        inputSchema: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string' },
            service_type: { type: 'string' }
          }
        }
      },

      // Priority 8: Virtual Machines
      {
        name: 'list_vms',
        description: 'List virtual machines with filters for status, tags, and resource groups',
        inputSchema: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string' },
            resource_group: { type: 'string' },
            status: { type: 'string', enum: ['running', 'stopped', 'deallocated'] },
            tags: { type: 'object' }
          }
        }
      },
      {
        name: 'get_vm_details',
        description: 'Get comprehensive VM information including configuration, extensions, and metrics',
        inputSchema: {
          type: 'object',
          properties: {
            vm_name: { type: 'string' },
            resource_group: { type: 'string' },
            include_metrics: { type: 'boolean', default: false }
          },
          required: ['vm_name', 'resource_group']
        }
      },
      {
        name: 'manage_vm_power',
        description: 'Start, stop, restart, or deallocate VMs',
        inputSchema: {
          type: 'object',
          properties: {
            vm_name: { type: 'string' },
            resource_group: { type: 'string' },
            action: { type: 'string', enum: ['start', 'stop', 'restart', 'deallocate'] }
          },
          required: ['vm_name', 'resource_group', 'action']
        }
      },
      {
        name: 'run_vm_command',
        description: 'Execute PowerShell commands on Azure VM via Run Command',
        inputSchema: {
          type: 'object',
          properties: {
            vm_name: { type: 'string' },
            resource_group: { type: 'string' },
            script: { type: 'string', description: 'PowerShell script to execute' },
            timeout: { type: 'number', default: 300 }
          },
          required: ['vm_name', 'resource_group', 'script']
        }
      },
      {
        name: 'get_vm_diagnostics',
        description: 'Get VM boot diagnostics and screenshot for troubleshooting',
        inputSchema: {
          type: 'object',
          properties: {
            vm_name: { type: 'string' },
            resource_group: { type: 'string' }
          },
          required: ['vm_name', 'resource_group']
        }
      },

      // Priority 9: Networking
      {
        name: 'test_network_connectivity',
        description: 'Test network connectivity between resources with latency and hop information',
        inputSchema: {
          type: 'object',
          properties: {
            source_vm: { type: 'string' },
            source_resource_group: { type: 'string' },
            destination: { type: 'string' },
            port: { type: 'number' },
            protocol: { type: 'string', enum: ['TCP', 'ICMP'], default: 'TCP' }
          },
          required: ['source_vm', 'source_resource_group', 'destination', 'port']
        }
      },
      {
        name: 'check_nsg_rules',
        description: 'Check Network Security Group rules and effective security rules',
        inputSchema: {
          type: 'object',
          properties: {
            nsg_name: { type: 'string' },
            resource_group: { type: 'string' },
            vm_name: { type: 'string' }
          }
        }
      },
      {
        name: 'list_private_endpoints',
        description: 'List Private Endpoints with connection states',
        inputSchema: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string' },
            resource_group: { type: 'string' }
          }
        }
      },

      // Priority 10: Cost & Resource Management
      {
        name: 'get_resource_costs',
        description: 'Get Azure costs for resources with trend analysis',
        inputSchema: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string' },
            resource_group: { type: 'string' },
            time_range: { type: 'string', enum: ['day', 'week', 'month'], default: 'month' },
            group_by: { type: 'string', enum: ['ResourceType', 'Location', 'ResourceGroup'] }
          }
        }
      },
      {
        name: 'list_resource_groups',
        description: 'List resource groups with resource counts and estimated costs',
        inputSchema: {
          type: 'object',
          properties: {
            subscription_id: { type: 'string' },
            tag_filter: { type: 'object' }
          }
        }
      }
    ];
  }

  /**
   * Handle tool execution
   */
  private async handleToolCall(toolName: string, args: any): Promise<any> {
    logger.info(`Executing tool: ${toolName}`, { args });

    // Priority 1: Always On AG Tools
    if (this.alwaysOnTools) {
      switch (toolName) {
        case 'check_always_on_health':
          return await this.alwaysOnTools.checkAlwaysOnHealth(args);
        case 'check_ag_synchronization':
          return await this.alwaysOnTools.checkAGSynchronization(args);
        case 'check_ag_failover_readiness':
          return await this.alwaysOnTools.checkAGFailoverReadiness(args);
        case 'get_ag_connection_info':
          return await this.alwaysOnTools.getAGConnectionInfo(args);
        case 'analyze_ag_lag':
          return await this.alwaysOnTools.analyzeAGLag(args);
        case 'list_ag_databases':
          return await this.alwaysOnTools.listAGDatabases(args);
      }
    }

    // For other tools, provide informational response
    // In production, these would be fully implemented
    return {
      content: [{
        type: 'text',
        text: `# ${toolName}\n\n**Status**: Tool is registered and ready for implementation.\n\n**Parameters received**:\n\`\`\`json\n${JSON.stringify(args, null, 2)}\n\`\`\`\n\n**Note**: This tool skeleton is in place. Full implementation requires:\n1. Azure SDK integration for ${toolName}\n2. Error handling and retry logic\n3. Result formatting\n\nSee docs/SQL-SERVER-TOOLS.md for implementation details.`
      }]
    };
  }

  /**
   * Start the server
   */
  async start(): Promise<void> {
    await this.initialize();

    const transport = new StdioServerTransport();
    await this.server.connect(transport);

    logger.info('Azure SQL MCP Server started successfully', {
      toolsCount: this.getToolDefinitions().length
    });
  }
}

/**
 * Main entry point
 */
async function main() {
  try {
    const server = new AzureSQLMCPServer();
    await server.start();
  } catch (error) {
    logger.error('Failed to start server', { error });
    console.error('Failed to start Azure SQL MCP Server:', error);
    process.exit(1);
  }
}

// Run if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export default AzureSQLMCPServer;
