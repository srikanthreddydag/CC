# Azure SQL MCP Server - Setup Guide

Complete step-by-step guide for setting up the Azure SQL MCP Server in your environment.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Azure AD App Registration](#azure-ad-app-registration)
3. [Certificate Generation](#certificate-generation)
4. [Managed Identity Setup](#managed-identity-setup)
5. [Server Installation](#server-installation)
6. [Claude Desktop Configuration](#claude-desktop-configuration)
7. [Verification](#verification)
8. [Troubleshooting](#troubleshooting)

## Prerequisites

### System Requirements

- **Node.js**: Version 18.0.0 or higher
- **npm**: Version 8.0.0 or higher
- **Operating System**: Windows, macOS, or Linux
- **Memory**: Minimum 512MB RAM

### Azure Requirements

- **Azure Subscription**: Active subscription with Owner or Contributor role
- **Azure AD**: Permissions to create App Registrations
- **SQL Server**: (Optional) For AG-specific tools
- **Network Access**: Outbound HTTPS (443) to Azure endpoints

### Verify Prerequisites

```bash
# Check Node.js version
node --version  # Should be v18.0.0 or higher

# Check npm version
npm --version   # Should be 8.0.0 or higher

# Check Azure CLI (optional but recommended)
az --version
```

## Azure AD App Registration

### Option 1: Using PowerShell Script (Recommended)

```powershell
# Run the provided setup script
cd azure-sql-mcp-server/scripts
./setup-azure-ad.ps1

# Follow the prompts:
# 1. Enter your Azure Subscription ID
# 2. Enter a name for the app registration (e.g., "azure-sql-mcp-server")
# 3. Choose certificate or client secret authentication
# 4. Script will create the app and configure permissions
```

The script will:
- Create Azure AD App Registration
- Generate a self-signed certificate
- Assign required API permissions
- Output configuration for .env file

### Option 2: Manual Setup via Azure Portal

#### Step 1: Create App Registration

1. Navigate to [Azure Portal](https://portal.azure.com)
2. Go to **Azure Active Directory** > **App registrations**
3. Click **+ New registration**
4. Fill in:
   - **Name**: `azure-sql-mcp-server`
   - **Supported account types**: Accounts in this organizational directory only
   - **Redirect URI**: Leave blank
5. Click **Register**

![App Registration Screenshot](images/app-registration.png)

#### Step 2: Note Application Details

After registration, note these values:

- **Application (client) ID**: Found on Overview page
- **Directory (tenant) ID**: Found on Overview page

```
AZURE_CLIENT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
AZURE_TENANT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
```

#### Step 3: Configure API Permissions

1. Go to **API permissions** in your app
2. Click **+ Add a permission**
3. Select **Azure Service Management**
4. Check **user_impersonation**
5. Click **Add permissions**
6. Click **Grant admin consent** (requires admin)

#### Step 4: Assign Azure RBAC Roles

```bash
# Get the app's Object ID
az ad sp list --display-name "azure-sql-mcp-server" --query [0].id -o tsv

# Assign roles (replace with your subscription ID and object ID)
export APP_OBJECT_ID="<object-id-from-above>"
export SUBSCRIPTION_ID="<your-subscription-id>"

# Reader role (minimum)
az role assignment create \
  --assignee $APP_OBJECT_ID \
  --role "Reader" \
  --scope /subscriptions/$SUBSCRIPTION_ID

# SQL DB Contributor (for SQL Server management)
az role assignment create \
  --assignee $APP_OBJECT_ID \
  --role "SQL DB Contributor" \
  --scope /subscriptions/$SUBSCRIPTION_ID

# Virtual Machine Contributor (for VM operations)
az role assignment create \
  --assignee $APP_OBJECT_ID \
  --role "Virtual Machine Contributor" \
  --scope /subscriptions/$SUBSCRIPTION_ID

# Backup Contributor (for backup operations)
az role assignment create \
  --assignee $APP_OBJECT_ID \
  --role "Backup Contributor" \
  --scope /subscriptions/$SUBSCRIPTION_ID

# Automation Contributor (for runbook management)
az role assignment create \
  --assignee $APP_OBJECT_ID \
  --role "Automation Contributor" \
  --scope /subscriptions/$SUBSCRIPTION_ID
```

## Certificate Generation

### Generate Self-Signed Certificate

**Windows (PowerShell)**:

```powershell
# Generate certificate
$cert = New-SelfSignedCertificate `
  -Subject "CN=azure-sql-mcp-server" `
  -CertStoreLocation "Cert:\CurrentUser\My" `
  -KeyExportPolicy Exportable `
  -KeySpec Signature `
  -KeyLength 2048 `
  -KeyAlgorithm RSA `
  -HashAlgorithm SHA256 `
  -NotAfter (Get-Date).AddYears(2)

# Export to PFX
$certPassword = ConvertTo-SecureString -String "YourStrongPassword" -Force -AsPlainText
Export-PfxCertificate -Cert $cert -FilePath ".\azure-sql-mcp-cert.pfx" -Password $certPassword

# Export to PEM (for app)
$certPath = "Cert:\CurrentUser\My\$($cert.Thumbprint)"
$cert = Get-Item $certPath
$certBytes = $cert.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Cert)
$certPem = [System.Convert]::ToBase64String($certBytes)
$certPemFormatted = "-----BEGIN CERTIFICATE-----`n" + ($certPem -replace "(.{64})", "`$1`n") + "`n-----END CERTIFICATE-----"
Set-Content -Path ".\azure-sql-mcp-cert.pem" -Value $certPemFormatted

Write-Host "Certificate Thumbprint: $($cert.Thumbprint)"
```

**macOS/Linux**:

```bash
# Generate private key
openssl genrsa -out azure-sql-mcp-key.pem 2048

# Generate certificate signing request
openssl req -new -key azure-sql-mcp-key.pem -out azure-sql-mcp.csr \
  -subj "/CN=azure-sql-mcp-server"

# Generate self-signed certificate (valid for 2 years)
openssl x509 -req -days 730 -in azure-sql-mcp.csr \
  -signkey azure-sql-mcp-key.pem -out azure-sql-mcp-cert.pem

# Combine key and cert for Azure
cat azure-sql-mcp-key.pem azure-sql-mcp-cert.pem > azure-sql-mcp-combined.pem

# Get certificate thumbprint
openssl x509 -in azure-sql-mcp-cert.pem -fingerprint -noout | \
  sed 's/://g' | sed 's/SHA1 Fingerprint=//'

echo "Certificate files created:"
echo "- Private key: azure-sql-mcp-key.pem"
echo "- Certificate: azure-sql-mcp-cert.pem"
echo "- Combined: azure-sql-mcp-combined.pem"
```

### Upload Certificate to Azure AD

1. Go to your App Registration in Azure Portal
2. Navigate to **Certificates & secrets**
3. Click **Upload certificate**
4. Select your `.pem` certificate file
5. Add a description: "MCP Server Certificate"
6. Click **Add**

Note the certificate thumbprint for verification.

## Managed Identity Setup

### For Azure VMs

#### Step 1: Enable Managed Identity

```bash
# Enable system-assigned managed identity
az vm identity assign \
  --name <vm-name> \
  --resource-group <resource-group>

# Get the principal ID
az vm identity show \
  --name <vm-name> \
  --resource-group <resource-group> \
  --query principalId -o tsv
```

#### Step 2: Assign Roles to Managed Identity

```bash
# Use the principal ID from above
export PRINCIPAL_ID="<principal-id-from-above>"
export SUBSCRIPTION_ID="<your-subscription-id>"

# Assign same roles as App Registration
az role assignment create \
  --assignee $PRINCIPAL_ID \
  --role "Reader" \
  --scope /subscriptions/$SUBSCRIPTION_ID

az role assignment create \
  --assignee $PRINCIPAL_ID \
  --role "SQL DB Contributor" \
  --scope /subscriptions/$SUBSCRIPTION_ID

# ... (repeat for other roles)
```

#### Step 3: Configure Environment

```bash
# On the Azure VM, set environment variable
echo 'export USE_MANAGED_IDENTITY=true' >> ~/.bashrc
echo 'export AZURE_SUBSCRIPTION_ID=<your-subscription-id>' >> ~/.bashrc
source ~/.bashrc
```

## Server Installation

### Step 1: Clone Repository

```bash
# Clone the repository
git clone <repository-url>
cd azure-sql-mcp-server
```

### Step 2: Install Dependencies

```bash
# Install Node.js dependencies
npm install

# Verify installation
npm list --depth=0
```

### Step 3: Configure Environment

```bash
# Copy environment template
cp .env.example .env

# Edit .env file
nano .env  # or vim, code, etc.
```

**Configuration for Certificate Authentication**:

```bash
# Azure AD Configuration
AZURE_TENANT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
AZURE_CLIENT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
AZURE_CLIENT_CERTIFICATE_PATH=/path/to/azure-sql-mcp-combined.pem
AZURE_SUBSCRIPTION_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx

# Environment
AZURE_ENVIRONMENT=AzureCloud

# Logging
LOG_LEVEL=info
LOG_FILE_PATH=./logs/azure-sql-mcp.log

# Optional: Log Analytics (for KQL queries)
LOG_ANALYTICS_WORKSPACE_ID=your-workspace-id
```

**Configuration for Managed Identity** (on Azure VM):

```bash
# Managed Identity Configuration
USE_MANAGED_IDENTITY=true
AZURE_SUBSCRIPTION_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx

# Environment
AZURE_ENVIRONMENT=AzureCloud

# Logging
LOG_LEVEL=info
LOG_FILE_PATH=./logs/azure-sql-mcp.log
```

### Step 4: Build Project

```bash
# Compile TypeScript
npm run build

# Verify build
ls -la dist/
```

### Step 5: Test Server

```bash
# Test server starts successfully
npm start

# You should see:
# [timestamp] [info]: Initializing Azure SQL MCP Server
# [timestamp] [info]: Azure authentication initialized successfully
# [timestamp] [info]: Azure SQL MCP Server started successfully
```

Press Ctrl+C to stop the test.

## Claude Desktop Configuration

### Locate Config File

- **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`
- **Linux**: `~/.config/Claude/claude_desktop_config.json`

### Add MCP Server Configuration

Edit the config file:

```json
{
  "mcpServers": {
    "azure-sql": {
      "command": "node",
      "args": [
        "/absolute/path/to/azure-sql-mcp-server/dist/index.js"
      ],
      "env": {
        "AZURE_TENANT_ID": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
        "AZURE_CLIENT_ID": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
        "AZURE_CLIENT_CERTIFICATE_PATH": "/absolute/path/to/certificate.pem",
        "AZURE_SUBSCRIPTION_ID": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
        "AZURE_ENVIRONMENT": "AzureCloud",
        "LOG_LEVEL": "info",
        "LOG_FILE_PATH": "/absolute/path/to/logs/azure-sql-mcp.log"
      }
    }
  }
}
```

**Important**: Use absolute paths, not relative paths!

### Restart Claude Desktop

1. Quit Claude Desktop completely
2. Start Claude Desktop again
3. The MCP server will start automatically

## Verification

### Test 1: Check Server Logs

```bash
# View server logs
tail -f /path/to/logs/azure-sql-mcp.log

# Look for:
# [info]: Azure SQL MCP Server started successfully
# [info]: 40 tools registered
```

### Test 2: Test in Claude Desktop

In Claude Desktop, try:

```
User: List all available Azure SQL tools

Claude: I have access to 40+ Azure SQL Server and infrastructure management tools, including:

**Always On Availability Groups**:
- check_always_on_health - Check AG health and replication status
- check_ag_synchronization - Detailed sync analysis
...
```

### Test 3: Execute a Tool

```
User: Check health of Always On AG

Claude: Let me check the Always On Availability Group health...
[Executes check_always_on_health tool]

# Always On Availability Group Health Report
...
```

## Troubleshooting

### Issue: "Authentication failed"

**Symptoms**:
```
Error: Authentication failed. Please verify your Azure credentials.
```

**Solutions**:
1. Verify AZURE_TENANT_ID is correct:
   ```bash
   az account show --query tenantId -o tsv
   ```

2. Verify AZURE_CLIENT_ID matches your app registration

3. Check certificate path and file permissions:
   ```bash
   ls -la /path/to/certificate.pem
   # Should be readable by the user running the server
   ```

4. Test certificate manually:
   ```bash
   openssl x509 -in certificate.pem -text -noout
   ```

### Issue: "Access denied"

**Symptoms**:
```
Error: Access denied. Your account lacks the required permissions.
```

**Solutions**:
1. Verify role assignments:
   ```bash
   az role assignment list --assignee <client-id> --all
   ```

2. Ensure admin consent was granted for API permissions

3. Wait 5-10 minutes for role assignments to propagate

### Issue: "Server not found in Claude Desktop"

**Symptoms**: Tools don't appear in Claude Desktop

**Solutions**:
1. Check Claude Desktop config file syntax (valid JSON)

2. Verify absolute paths are used (not relative)

3. Check server logs for startup errors:
   ```bash
   tail -100 /path/to/logs/azure-sql-mcp.log
   ```

4. Restart Claude Desktop completely (not just reload)

### Issue: "Module not found" errors

**Symptoms**:
```
Error: Cannot find module '@azure/identity'
```

**Solutions**:
1. Reinstall dependencies:
   ```bash
   rm -rf node_modules package-lock.json
   npm install
   ```

2. Rebuild the project:
   ```bash
   npm run build
   ```

### Issue: "Connection timeout"

**Symptoms**:
```
Error: Request timed out after 30000ms
```

**Solutions**:
1. Check network connectivity to Azure:
   ```bash
   curl -I https://management.azure.com/
   ```

2. Verify proxy settings if behind corporate proxy

3. Increase timeout in .env:
   ```bash
   REQUEST_TIMEOUT_MS=60000
   ```

## Advanced Setup

### Azure China Cloud

```bash
# In .env file
AZURE_ENVIRONMENT=AzureChinaCloud

# Use China cloud endpoints
# Tenant ID and Client ID remain the same
```

### Docker Deployment

See `scripts/docker-compose.yml` for containerized deployment.

### Systemd Service (Linux)

See `scripts/azure-sql-mcp.service` for systemd service configuration.

## Next Steps

1. ✅ Server is running
2. ✅ Tools are accessible in Claude Desktop
3. 📖 Read [SQL-SERVER-TOOLS.md](./SQL-SERVER-TOOLS.md) for tool documentation
4. 📖 Read [EXAMPLES.md](./EXAMPLES.md) for usage examples
5. 🧪 Test with your actual Azure resources

## Getting Help

- **Documentation**: Check docs/ directory
- **Issues**: GitHub Issues
- **Logs**: Check LOG_FILE_PATH for detailed error messages

---

**Setup Complete!** 🎉

You're now ready to use the Azure SQL MCP Server with Claude Desktop.
