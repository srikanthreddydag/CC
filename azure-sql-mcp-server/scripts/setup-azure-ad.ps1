#!/usr/bin/env pwsh
<#
.SYNOPSIS
    Automated Azure AD App Registration setup for Azure SQL MCP Server

.DESCRIPTION
    This script automates the process of:
    1. Creating an Azure AD App Registration
    2. Generating a self-signed certificate
    3. Configuring API permissions
    4. Assigning Azure RBAC roles
    5. Generating .env configuration

.PARAMETER SubscriptionId
    Azure Subscription ID (optional, will prompt if not provided)

.PARAMETER AppName
    Name for the App Registration (default: azure-sql-mcp-server)

.PARAMETER CertificatePassword
    Password for the certificate (will be generated if not provided)

.PARAMETER OutputPath
    Path to save certificate and configuration files (default: current directory)

.EXAMPLE
    .\setup-azure-ad.ps1

.EXAMPLE
    .\setup-azure-ad.ps1 -SubscriptionId "xxx-xxx-xxx" -AppName "my-mcp-server"
#>

param(
    [Parameter(Mandatory=$false)]
    [string]$SubscriptionId,

    [Parameter(Mandatory=$false)]
    [string]$AppName = "azure-sql-mcp-server",

    [Parameter(Mandatory=$false)]
    [securestring]$CertificatePassword,

    [Parameter(Mandatory=$false)]
    [string]$OutputPath = "."
)

# Color output functions
function Write-Success { param($Message) Write-Host "✅ $Message" -ForegroundColor Green }
function Write-Info { param($Message) Write-Host "ℹ️  $Message" -ForegroundColor Cyan }
function Write-Warning { param($Message) Write-Host "⚠️  $Message" -ForegroundColor Yellow }
function Write-Error { param($Message) Write-Host "❌ $Message" -ForegroundColor Red }
function Write-Step { param($Step, $Message) Write-Host "`n[$Step] $Message" -ForegroundColor Magenta }

# Check prerequisites
Write-Step "1/7" "Checking prerequisites"

# Check if Az module is installed
if (-not (Get-Module -ListAvailable -Name Az.Accounts)) {
    Write-Error "Azure PowerShell module (Az) is not installed."
    Write-Info "Install it with: Install-Module -Name Az -AllowClobber -Scope CurrentUser"
    exit 1
}

Write-Success "Azure PowerShell module is installed"

# Login to Azure
Write-Step "2/7" "Connecting to Azure"

try {
    $context = Get-AzContext
    if (-not $context) {
        Write-Info "Logging in to Azure..."
        Connect-AzAccount
    } else {
        Write-Success "Already logged in as: $($context.Account.Id)"
    }
} catch {
    Write-Error "Failed to connect to Azure: $_"
    exit 1
}

# Get subscription
if (-not $SubscriptionId) {
    $subscriptions = Get-AzSubscription
    if ($subscriptions.Count -eq 1) {
        $SubscriptionId = $subscriptions[0].Id
        Write-Info "Using subscription: $($subscriptions[0].Name)"
    } else {
        Write-Host "`nAvailable subscriptions:"
        for ($i = 0; $i -lt $subscriptions.Count; $i++) {
            Write-Host "  $($i + 1). $($subscriptions[$i].Name) ($($subscriptions[$i].Id))"
        }
        $selection = Read-Host "`nSelect subscription number"
        $SubscriptionId = $subscriptions[$selection - 1].Id
    }
}

Set-AzContext -SubscriptionId $SubscriptionId | Out-Null
$subscription = Get-AzSubscription -SubscriptionId $SubscriptionId
Write-Success "Using subscription: $($subscription.Name)"

# Generate certificate
Write-Step "3/7" "Generating self-signed certificate"

$certName = "CN=$AppName"
$certOutputPath = Join-Path $OutputPath "$AppName-cert"

if (-not $CertificatePassword) {
    # Generate random password
    Add-Type -AssemblyName 'System.Web'
    $randomPassword = [System.Web.Security.Membership]::GeneratePassword(16, 4)
    $CertificatePassword = ConvertTo-SecureString -String $randomPassword -Force -AsPlainText
    $showPassword = $randomPassword
} else {
    $showPassword = "****"
}

try {
    # Create certificate
    $cert = New-SelfSignedCertificate `
        -Subject $certName `
        -CertStoreLocation "Cert:\CurrentUser\My" `
        -KeyExportPolicy Exportable `
        -KeySpec Signature `
        -KeyLength 2048 `
        -KeyAlgorithm RSA `
        -HashAlgorithm SHA256 `
        -NotAfter (Get-Date).AddYears(2)

    # Export to PFX
    $pfxPath = "$certOutputPath.pfx"
    Export-PfxCertificate -Cert $cert -FilePath $pfxPath -Password $CertificatePassword | Out-Null

    # Export to PEM
    $pemPath = "$certOutputPath.pem"
    $certPath = "Cert:\CurrentUser\My\$($cert.Thumbprint)"
    $certItem = Get-Item $certPath
    $certBytes = $certItem.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Cert)
    $certPem = [System.Convert]::ToBase64String($certBytes)
    $certPemFormatted = "-----BEGIN CERTIFICATE-----`n"
    for ($i = 0; $i -lt $certPem.Length; $i += 64) {
        $certPemFormatted += $certPem.Substring($i, [Math]::Min(64, $certPem.Length - $i)) + "`n"
    }
    $certPemFormatted += "-----END CERTIFICATE-----"
    Set-Content -Path $pemPath -Value $certPemFormatted

    Write-Success "Certificate generated: $pemPath"
    Write-Info "Certificate thumbprint: $($cert.Thumbprint)"
    Write-Info "Certificate password: $showPassword"

} catch {
    Write-Error "Failed to generate certificate: $_"
    exit 1
}

# Create App Registration
Write-Step "4/7" "Creating Azure AD App Registration"

try {
    # Check if app already exists
    $existingApp = Get-AzADApplication -DisplayName $AppName -ErrorAction SilentlyContinue

    if ($existingApp) {
        Write-Warning "App registration '$AppName' already exists"
        $useExisting = Read-Host "Use existing app? (Y/n)"
        if ($useExisting -ne 'n' -and $useExisting -ne 'N') {
            $app = $existingApp
            Write-Info "Using existing app: $($app.AppId)"
        } else {
            $AppName = Read-Host "Enter a different app name"
        }
    }

    if (-not $app) {
        $app = New-AzADApplication -DisplayName $AppName
        Write-Success "Created app registration: $($app.AppId)"
    }

    # Upload certificate to app
    $certBase64 = [System.Convert]::ToBase64String($cert.GetRawCertData())
    $keyCredential = @{
        Type = "AsymmetricX509Cert"
        Usage = "Verify"
        Key = $certBase64
    }

    Update-AzADApplication -ObjectId $app.Id -KeyCredentials $keyCredential
    Write-Success "Certificate uploaded to app registration"

    # Create service principal if it doesn't exist
    $sp = Get-AzADServicePrincipal -ApplicationId $app.AppId -ErrorAction SilentlyContinue
    if (-not $sp) {
        $sp = New-AzADServicePrincipal -ApplicationId $app.AppId
        Write-Success "Created service principal"
    }

    # Get tenant ID
    $tenantId = (Get-AzContext).Tenant.Id

} catch {
    Write-Error "Failed to create app registration: $_"
    exit 1
}

# Configure API permissions
Write-Step "5/7" "Configuring API permissions"

Write-Info "API permissions must be granted manually in Azure Portal"
Write-Info "1. Go to Azure Portal > App Registrations > $AppName"
Write-Info "2. Navigate to 'API permissions'"
Write-Info "3. Add 'Azure Service Management' > 'user_impersonation'"
Write-Info "4. Click 'Grant admin consent'"

$continue = Read-Host "`nPress Enter when permissions are granted (or 's' to skip)"

# Assign Azure RBAC roles
Write-Step "6/7" "Assigning Azure RBAC roles"

$roles = @(
    "Reader",
    "SQL DB Contributor",
    "Virtual Machine Contributor",
    "Backup Contributor",
    "Automation Contributor"
)

Write-Info "Assigning roles to service principal..."
Write-Info "This may take a few moments..."

# Wait for service principal to propagate
Start-Sleep -Seconds 10

foreach ($role in $roles) {
    try {
        $existing = Get-AzRoleAssignment `
            -ObjectId $sp.Id `
            -RoleDefinitionName $role `
            -Scope "/subscriptions/$SubscriptionId" `
            -ErrorAction SilentlyContinue

        if ($existing) {
            Write-Info "Role '$role' already assigned"
        } else {
            New-AzRoleAssignment `
                -ObjectId $sp.Id `
                -RoleDefinitionName $role `
                -Scope "/subscriptions/$SubscriptionId" `
                -ErrorAction Stop | Out-Null
            Write-Success "Assigned role: $role"
        }
    } catch {
        Write-Warning "Failed to assign role '$role': $($_.Exception.Message)"
        Write-Info "You may need to assign this role manually"
    }
}

# Generate configuration
Write-Step "7/7" "Generating configuration"

$envContent = @"
# ===========================================
# Azure SQL MCP Server Configuration
# Generated on: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")
# ===========================================

# Azure AD Configuration
AZURE_TENANT_ID=$tenantId
AZURE_CLIENT_ID=$($app.AppId)
AZURE_CLIENT_CERTIFICATE_PATH=$([System.IO.Path]::GetFullPath($pemPath))
AZURE_SUBSCRIPTION_ID=$SubscriptionId

# Environment
AZURE_ENVIRONMENT=AzureCloud

# Logging
LOG_LEVEL=info
LOG_FILE_PATH=./logs/azure-sql-mcp.log
LOG_MAX_FILES=7
LOG_MAX_SIZE=10m

# Performance & Caching
CACHE_TTL_SECONDS=300
MAX_RETRIES=3
RETRY_DELAY_MS=1000
REQUEST_TIMEOUT_MS=30000

# Optional: Log Analytics
# LOG_ANALYTICS_WORKSPACE_ID=your-workspace-id-here

# Backup Monitoring Defaults
DEFAULT_BACKUP_SLA_HOURS=24
DEFAULT_LOG_BACKUP_SLA_HOURS=1

# Advanced Settings
ENABLE_PARALLEL_QUERIES=true
MAX_PARALLEL_OPERATIONS=5
"@

$envPath = Join-Path $OutputPath ".env"
Set-Content -Path $envPath -Value $envContent
Write-Success "Configuration saved to: $envPath"

# Generate summary
Write-Host "`n" + ("=" * 60)
Write-Host "SETUP COMPLETE!" -ForegroundColor Green
Write-Host ("=" * 60)

Write-Host "`n📋 Summary:" -ForegroundColor Cyan
Write-Host "  • App Name: $AppName"
Write-Host "  • App ID: $($app.AppId)"
Write-Host "  • Tenant ID: $tenantId"
Write-Host "  • Subscription: $($subscription.Name)"
Write-Host "  • Certificate: $pemPath"
Write-Host "  • Certificate Password: $showPassword"
Write-Host "  • Configuration: $envPath"

Write-Host "`n🔐 Credentials File:" -ForegroundColor Cyan
$credentialsPath = Join-Path $OutputPath "credentials.txt"
$credentialsContent = @"
Azure SQL MCP Server Credentials
Generated: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss")

AZURE_TENANT_ID=$tenantId
AZURE_CLIENT_ID=$($app.AppId)
AZURE_SUBSCRIPTION_ID=$SubscriptionId

Certificate Path: $pemPath
Certificate Password: $showPassword
Certificate Thumbprint: $($cert.Thumbprint)

IMPORTANT: Store this file securely and delete after copying credentials!
"@
Set-Content -Path $credentialsPath -Value $credentialsContent
Write-Host "  Credentials saved to: $credentialsPath"
Write-Warning "  IMPORTANT: Delete this file after copying credentials!"

Write-Host "`n📝 Next Steps:" -ForegroundColor Cyan
Write-Host "  1. Copy $envPath to your azure-sql-mcp-server directory"
Write-Host "  2. If permissions prompt was skipped, grant API permissions in Azure Portal"
Write-Host "  3. Wait 5-10 minutes for role assignments to propagate"
Write-Host "  4. Run 'npm install' in the azure-sql-mcp-server directory"
Write-Host "  5. Run 'npm run build' to compile the server"
Write-Host "  6. Configure Claude Desktop (see docs/SETUP.md)"
Write-Host "  7. Test with: npm start"

Write-Host "`n🎉 Setup completed successfully!" -ForegroundColor Green
