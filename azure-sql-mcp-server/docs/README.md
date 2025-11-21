# Azure SQL MCP Server

A production-ready Model Context Protocol (MCP) server specifically designed for SQL Server DBAs and Azure infrastructure specialists managing enterprise Windows environments with Always On Availability Groups, Azure Automation, and comprehensive backup monitoring.

## 🎯 Overview

This MCP server provides **40+ specialized tools** for managing:

- **SQL Server Always On Availability Groups** - Real-time health monitoring, synchronization analysis, failover readiness assessment
- **SQL Server Health & Performance** - Backup verification, performance analysis, error log parsing
- **Windows Server & Failover Clustering** - Cluster health, event log analysis, service monitoring
- **Azure Backup & Recovery** - Compliance checking, backup job monitoring, restore point management
- **Azure Automation** - Runbook management and job execution
- **Azure Infrastructure** - VMs, Load Balancers, Networking, Monitoring
- **Cost Management** - Resource cost analysis and optimization

### Key Features

✅ **Multi-Authentication Support** - Service Principal with Certificate, Managed Identity, Device Code Flow
✅ **Multi-Cloud Ready** - Azure Commercial and Azure China Cloud
✅ **Production-Grade** - Comprehensive error handling, retry logic, structured logging
✅ **Performance Optimized** - Caching, parallel operations, connection pooling
✅ **Security First** - No credential logging, input validation, output sanitization
✅ **DBA-Focused** - Specialized tools for Always On AG management and SQL troubleshooting

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- Azure subscription with appropriate permissions
- SQL Server with Always On Availability Groups (optional, for AG tools)
- Azure AD App Registration OR Managed Identity

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd azure-sql-mcp-server

# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env with your Azure credentials
nano .env

# Build the project
npm run build

# Test the server
npm start
```

### Claude Desktop Configuration

Add to your Claude Desktop config file:

**macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "azure-sql": {
      "command": "node",
      "args": ["/path/to/azure-sql-mcp-server/dist/index.js"],
      "env": {
        "AZURE_TENANT_ID": "your-tenant-id",
        "AZURE_CLIENT_ID": "your-client-id",
        "AZURE_CLIENT_CERTIFICATE_PATH": "/path/to/certificate.pem",
        "AZURE_SUBSCRIPTION_ID": "your-subscription-id",
        "AZURE_ENVIRONMENT": "AzureCloud",
        "LOG_LEVEL": "info"
      }
    }
  }
}
```

## 🛠️ Tools Overview

### Priority 1: Always On Availability Groups (6 tools)

| Tool | Description |
|------|-------------|
| `check_always_on_health` | Check health of all AGs including replicas, sync health, and failover config |
| `check_ag_synchronization` | Detailed per-database synchronization status with lag metrics |
| `check_ag_failover_readiness` | Verify failover readiness with pre/post checklists |
| `get_ag_connection_info` | Get listener details and connection strings |
| `analyze_ag_lag` | Analyze replication lag and identify bottlenecks |
| `list_ag_databases` | List all databases in AG with sync states |

### Priority 2: SQL Server Backup & Health (5 tools)

| Tool | Description |
|------|-------------|
| `check_sql_backup_status` | Verify backup status and compliance |
| `verify_sql_health` | Comprehensive SQL Server health check |
| `analyze_sql_performance` | Performance analysis with wait statistics |
| `check_sql_jobs` | Monitor SQL Agent jobs |
| `get_sql_error_logs` | Parse and analyze error logs |

### Priority 3: Windows Server & Clustering (5 tools)

| Tool | Description |
|------|-------------|
| `check_failover_cluster` | Monitor Windows Failover Cluster health |
| `get_cluster_logs` | Analyze cluster logs and events |
| `check_windows_updates` | Check Windows Update status |
| `analyze_windows_event_logs` | Parse Windows Event Logs |
| `check_windows_services` | Monitor Windows services |

### Priority 4-10: Azure Infrastructure (24 tools)

See [SQL-SERVER-TOOLS.md](./SQL-SERVER-TOOLS.md) for complete tool documentation.

## 📖 Documentation

- **[SETUP.md](./SETUP.md)** - Detailed setup instructions for Azure AD and authentication
- **[SQL-SERVER-TOOLS.md](./SQL-SERVER-TOOLS.md)** - Complete SQL Server tools reference
- **[TROUBLESHOOTING.md](./TROUBLESHOOTING.md)** - Common issues and solutions
- **[EXAMPLES.md](./EXAMPLES.md)** - Real-world usage examples

## 🔐 Authentication Methods

### Method 1: Service Principal with Certificate (Recommended for Production)

```bash
# Set environment variables
AZURE_TENANT_ID=your-tenant-id
AZURE_CLIENT_ID=your-client-id
AZURE_CLIENT_CERTIFICATE_PATH=/path/to/certificate.pem
AZURE_SUBSCRIPTION_ID=your-subscription-id
```

**Pros**: Most secure, no interactive login, works in automation
**Cons**: Requires certificate management

### Method 2: Managed Identity (For Azure VMs)

```bash
# Set environment variables
USE_MANAGED_IDENTITY=true
AZURE_SUBSCRIPTION_ID=your-subscription-id
```

**Pros**: No credentials to manage, automatic rotation
**Cons**: Only works on Azure VMs with managed identity

### Method 3: Device Code Flow (Development)

```bash
# Set environment variables
USE_DEVICE_CODE_AUTH=true
AZURE_TENANT_ID=your-tenant-id
AZURE_CLIENT_ID=your-client-id
AZURE_SUBSCRIPTION_ID=your-subscription-id
```

**Pros**: Easy for development, works anywhere
**Cons**: Requires interactive login, not suitable for automation

## 🌍 Multi-Cloud Support

Support for Azure China Cloud:

```bash
AZURE_ENVIRONMENT=AzureChinaCloud
```

All tools automatically adapt to the selected cloud environment.

## 🔧 Configuration

### Environment Variables

See [.env.example](./.env.example) for all available configuration options.

Key settings:

- **LOG_LEVEL** - Logging verbosity (error, warn, info, debug)
- **CACHE_TTL_SECONDS** - Cache duration for frequently accessed data
- **MAX_RETRIES** - Maximum retry attempts for failed operations
- **DEFAULT_BACKUP_SLA_HOURS** - Backup compliance threshold

### Required Azure Permissions

The service principal or managed identity needs these roles:

- **SQL DB Contributor** - For SQL Server management
- **Virtual Machine Contributor** - For VM operations
- **Reader** - For all resources (minimum)
- **Backup Contributor** - For backup operations
- **Automation Contributor** - For runbook management

## 📊 Example Usage

### Check Always On AG Health

```
User: Check health of all Always On AGs in production

Claude (using check_always_on_health):
# Always On Availability Group Health Report

**AG Name**: AG-SQL-PROD
**Overall Health**: ✅ HEALTHY
**Timestamp**: 2024-01-15T10:30:00Z

## Primary Replica
- **Server**: SQL-PROD-01
- **Health**: HEALTHY
- **Connection**: CONNECTED

## Secondary Replicas
### SQL-PROD-02
- **Health**: ✅ HEALTHY
- **Sync Health**: HEALTHY
- **Availability Mode**: SYNCHRONOUS_COMMIT
- **Failover Mode**: AUTOMATIC
- **Connection**: CONNECTED
...
```

### Analyze AG Lag

```
User: Analyze AG-SQL-PROD lag over last 4 hours with recommendations

Claude (using analyze_ag_lag):
# AG Lag Analysis Report

**AG Name**: AG-SQL-PROD
**Time Range**: 4h

## Replica: SQL-PROD-02

### ProductionDB
- **Current Lag**: 2s
- **Average Lag**: 1.5s
- **Max Lag**: 5s
- **Lag Trend**: ➡️ STABLE

**Performance Metrics**:
- Network Throughput: 125 MB/s
- Disk Read Latency: 3ms
- Disk Write Latency: 4ms
- CPU Utilization: 35%

## 💡 Recommendations
### [MEDIUM] Performance
**Recommendation**: Monitor network latency during peak hours
**Impact**: May reduce synchronization lag by 20%
```

## 🐛 Troubleshooting

### Authentication Errors

```
Error: Authentication failed. Please verify your Azure credentials.
```

**Solution**: Verify AZURE_TENANT_ID, AZURE_CLIENT_ID, and certificate path are correct.

### Tool Execution Failures

```
Error: Access denied. Your account lacks the required permissions.
```

**Solution**: Ensure the service principal has the required Azure RBAC roles.

See [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) for more solutions.

## 📈 Performance Considerations

- **Caching**: Frequently accessed data is cached for 5 minutes by default
- **Parallel Operations**: Independent queries run concurrently
- **Retry Logic**: Failed operations retry with exponential backoff
- **Connection Pooling**: Azure SDK clients are reused across requests

## 🔒 Security

- ✅ No credentials logged
- ✅ Input validation on all parameters
- ✅ Output sanitization for sensitive data
- ✅ Support for Azure Key Vault (optional)
- ✅ Least privilege access model

## 🤝 Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch
3. Add tests for new functionality
4. Submit a pull request

## 📝 License

MIT License - see LICENSE file for details

## 🆘 Support

- **Issues**: GitHub Issues
- **Documentation**: See docs/ directory
- **Examples**: See docs/EXAMPLES.md

## 🎓 Resources

- [MCP SDK Documentation](https://github.com/anthropics/model-context-protocol)
- [Azure SDK for JavaScript](https://docs.microsoft.com/en-us/azure/developer/javascript/)
- [SQL Server Always On Documentation](https://docs.microsoft.com/en-us/sql/database-engine/availability-groups/windows/overview-of-always-on-availability-groups-sql-server)

---

**Version**: 1.0.0
**Author**: Azure SQL MCP Team
**Last Updated**: 2024-01-15
