# Azure SQL MCP Server

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://www.typescriptlang.org/)
[![MCP](https://img.shields.io/badge/MCP-1.0-purple)](https://github.com/anthropics/model-context-protocol)

> **Production-ready Model Context Protocol (MCP) server for SQL Server DBAs and Azure infrastructure specialists**

Specialized for managing enterprise Windows environments with **SQL Server Always On Availability Groups**, Azure Automation, failover clustering, and comprehensive backup monitoring across both Azure Commercial and Azure China Cloud.

## 🎯 Overview

The Azure SQL MCP Server provides **40+ specialized tools** organized into 10 priority categories, designed specifically for database administrators and infrastructure engineers managing mission-critical SQL Server deployments on Azure.

### Key Features

✅ **Always On AG Management** - Real-time health monitoring, synchronization analysis, failover readiness assessment, and lag analysis with bottleneck identification

✅ **SQL Server Operations** - Comprehensive health checks, backup verification, performance analysis, error log parsing, and SQL Agent job monitoring

✅ **Windows Server & Clustering** - Failover cluster monitoring, Windows Event Log analysis with pattern detection, service monitoring, and update management

✅ **Azure Infrastructure** - VM lifecycle management, backup compliance checking, Azure Automation integration, Load Balancer monitoring, and cost analysis

✅ **Multi-Cloud Support** - Seamless operation across Azure Commercial and Azure China Cloud with automatic endpoint configuration

✅ **Production-Grade** - Comprehensive error handling with retry logic, structured logging, request deduplication, caching, and security-first design

✅ **Flexible Authentication** - Service Principal with Certificate (production), Managed Identity (Azure VMs), or Device Code Flow (development)

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ and npm 8+
- Azure subscription with appropriate permissions
- Azure AD App Registration OR Managed Identity (see [Setup Guide](docs/SETUP.md))

### Installation

```bash
# Clone and install
git clone <repository-url>
cd azure-sql-mcp-server
npm install

# Configure
cp .env.example .env
# Edit .env with your Azure credentials

# Build
npm run build

# Test
npm start
```

### Claude Desktop Configuration

Add to your Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):

```json
{
  "mcpServers": {
    "azure-sql": {
      "command": "node",
      "args": ["/absolute/path/to/azure-sql-mcp-server/dist/index.js"],
      "env": {
        "AZURE_TENANT_ID": "your-tenant-id",
        "AZURE_CLIENT_ID": "your-client-id",
        "AZURE_CLIENT_CERTIFICATE_PATH": "/path/to/certificate.pem",
        "AZURE_SUBSCRIPTION_ID": "your-subscription-id"
      }
    }
  }
}
```

Restart Claude Desktop and you're ready to go!

## 🛠️ Tool Categories

### Priority 1: Always On Availability Groups (6 tools)
- `check_always_on_health` - AG health with replica status and sync health
- `check_ag_synchronization` - Detailed per-database synchronization metrics
- `check_ag_failover_readiness` - Failover readiness assessment with checklists
- `get_ag_connection_info` - Listener details and connection strings
- `analyze_ag_lag` - Lag analysis with bottleneck identification
- `list_ag_databases` - Database inventory with sync states

### Priority 2: SQL Server Health & Backup (5 tools)
- `check_sql_backup_status` - Backup verification and compliance
- `verify_sql_health` - Comprehensive health check
- `analyze_sql_performance` - Performance analysis with wait stats
- `check_sql_jobs` - SQL Agent job monitoring
- `get_sql_error_logs` - Error log analysis with pattern detection

### Priority 3: Windows Server & Clustering (5 tools)
- `check_failover_cluster` - Cluster health and quorum status
- `get_cluster_logs` - Cluster event analysis
- `check_windows_updates` - Windows Update status
- `analyze_windows_event_logs` - Event log parsing with categorization
- `check_windows_services` - Service monitoring

### Priorities 4-10: Azure Infrastructure (24 tools)
- **Azure Backup** (4 tools): Vault monitoring, compliance checking, job status, restore points
- **Azure Automation** (4 tools): Runbook management and execution
- **Load Balancers** (2 tools): Health and metrics monitoring
- **Azure Monitor** (4 tools): Alerts, Log Analytics queries, metrics, service health
- **Virtual Machines** (5 tools): Lifecycle management, diagnostics, remote commands
- **Networking** (3 tools): Connectivity testing, NSG rules, private endpoints
- **Cost Management** (2 tools): Resource costs and analysis

## 📖 Documentation

| Document | Description |
|----------|-------------|
| **[docs/README.md](docs/README.md)** | Complete feature overview and usage guide |
| **[docs/SETUP.md](docs/SETUP.md)** | Step-by-step setup with Azure AD configuration |
| **[docs/SQL-SERVER-TOOLS.md](docs/SQL-SERVER-TOOLS.md)** | Detailed SQL Server tools reference |
| **[docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)** | Common issues and solutions |
| **[docs/EXAMPLES.md](docs/EXAMPLES.md)** | Real-world usage examples |

## 💡 Usage Examples

### Check Always On AG Health

```
You: Check the health of all Always On Availability Groups

Claude: Let me check the health of your Always On Availability Groups...

# Always On Availability Group Health Report

**AG Name**: AG-SQL-PROD
**Overall Health**: ✅ HEALTHY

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
```

### Analyze Replication Lag

```
You: Analyze AG-SQL-PROD lag over the last 4 hours

Claude: I'll analyze the replication lag for AG-SQL-PROD...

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

### Verify Backup Compliance

```
You: Find all SQL databases without backup in the last 24 hours

Claude: I'll check backup compliance for all SQL databases...

[Returns list of databases with missing or outdated backups]
```

## 🔐 Authentication Methods

### Service Principal with Certificate (Production)
Most secure option for production environments. No interactive login required.

```bash
AZURE_TENANT_ID=xxx
AZURE_CLIENT_ID=xxx
AZURE_CLIENT_CERTIFICATE_PATH=/path/to/cert.pem
AZURE_SUBSCRIPTION_ID=xxx
```

### Managed Identity (Azure VMs)
Zero-credential option for Azure VMs. Automatic credential rotation.

```bash
USE_MANAGED_IDENTITY=true
AZURE_SUBSCRIPTION_ID=xxx
```

### Device Code Flow (Development)
Interactive authentication for development and testing.

```bash
USE_DEVICE_CODE_AUTH=true
AZURE_TENANT_ID=xxx
AZURE_CLIENT_ID=xxx
```

See [docs/SETUP.md](docs/SETUP.md) for detailed setup instructions.

## 🌍 Multi-Cloud Support

Supports Azure Commercial, Azure China Cloud, and Azure US Government:

```bash
# Azure Commercial (default)
AZURE_ENVIRONMENT=AzureCloud

# Azure China Cloud
AZURE_ENVIRONMENT=AzureChinaCloud

# Azure US Government
AZURE_ENVIRONMENT=AzureUSGovernment
```

All tools automatically adapt to the selected environment.

## 🔧 Configuration

Key environment variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `AZURE_SUBSCRIPTION_ID` | Azure subscription ID | Required |
| `AZURE_ENVIRONMENT` | Azure cloud environment | AzureCloud |
| `LOG_LEVEL` | Logging level (error/warn/info/debug) | info |
| `CACHE_TTL_SECONDS` | Cache duration | 300 |
| `MAX_RETRIES` | Max retry attempts | 3 |
| `DEFAULT_BACKUP_SLA_HOURS` | Backup SLA threshold | 24 |

See [.env.example](.env.example) for all options.

## 📦 Deployment Options

### Local Development
```bash
npm install && npm run build && npm start
```

### Docker Container
```bash
docker-compose up -d
```

### Azure VM with systemd
```bash
sudo cp scripts/azure-sql-mcp.service /etc/systemd/system/
sudo systemctl enable azure-sql-mcp
sudo systemctl start azure-sql-mcp
```

See deployment scripts in `scripts/` directory.

## 🔒 Security

- ✅ No credential logging
- ✅ Input validation and sanitization
- ✅ Output sanitization for sensitive data
- ✅ Least privilege access model
- ✅ Support for Azure Key Vault
- ✅ Secure certificate handling

## 📈 Performance

- **Caching**: 5-minute TTL for frequently accessed data
- **Parallel Operations**: Independent queries run concurrently
- **Retry Logic**: Exponential backoff for transient failures
- **Connection Pooling**: Azure SDK client reuse
- **Request Deduplication**: Prevents duplicate API calls

## 🧪 Testing

```bash
# Run tests
npm test

# Run with coverage
npm run test:coverage

# Lint code
npm run lint
```

## 📋 Requirements

### System
- Node.js ≥ 18.0.0
- npm ≥ 8.0.0

### Azure Permissions
The service principal or managed identity requires:
- **Reader** (minimum for all resources)
- **SQL DB Contributor** (for SQL Server management)
- **Virtual Machine Contributor** (for VM operations)
- **Backup Contributor** (for backup operations)
- **Automation Contributor** (for runbook management)

## 🤝 Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch
3. Add tests for new functionality
4. Submit a pull request

## 🐛 Troubleshooting

Common issues and solutions are documented in [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

Quick checks:
- Verify Azure credentials are correct
- Ensure required RBAC roles are assigned
- Check logs at `LOG_FILE_PATH`
- Wait 5-10 minutes for role assignments to propagate

## 📝 License

MIT License - see [LICENSE](LICENSE) file for details.

## 🆘 Support

- **Documentation**: See `docs/` directory
- **Issues**: [GitHub Issues](https://github.com/your-org/azure-sql-mcp-server/issues)
- **Examples**: [docs/EXAMPLES.md](docs/EXAMPLES.md)

## 📚 Resources

- [Model Context Protocol Documentation](https://github.com/anthropics/model-context-protocol)
- [Azure SDK for JavaScript](https://docs.microsoft.com/en-us/azure/developer/javascript/)
- [SQL Server Always On Documentation](https://docs.microsoft.com/en-us/sql/database-engine/availability-groups/windows/overview-of-always-on-availability-groups-sql-server)
- [Claude Desktop](https://claude.ai/desktop)

## 🎯 Roadmap

- [ ] Additional SQL Server performance tools
- [ ] Azure Site Recovery integration
- [ ] Custom alert rule configuration
- [ ] Health check dashboard
- [ ] Automated remediation workflows
- [ ] Integration tests with Azure resources

---

**Built with ❤️ for SQL Server DBAs managing Azure infrastructure**

**Version**: 1.0.0 | **Last Updated**: 2024-01-15
