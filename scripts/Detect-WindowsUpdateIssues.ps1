<#
.SYNOPSIS
    Detection script for Windows Update issues on Intune-managed devices

.DESCRIPTION
    This script detects common Windows Update problems including:
    - Windows Update service status
    - Last successful update check time
    - Pending updates
    - Update failures
    - Service health

.NOTES
    Version: 1.0
    Author: IT Admin
    Requires: PowerShell 5.1 or higher
    Compatible: Windows 10/11

.OUTPUTS
    Exit 0: No issues detected (compliant)
    Exit 1: Issues detected (non-compliant, remediation needed)
#>

$ErrorActionPreference = 'SilentlyContinue'

# Function to write detection results
function Write-Detection {
    param(
        [string]$Message,
        [bool]$IsIssue = $false
    )
    Write-Output $Message
}

$issuesDetected = $false

# Check 1: Verify Windows Update service is running
Write-Detection "Checking Windows Update service status..."
$wuService = Get-Service -Name wuauserv
if ($wuService.Status -ne 'Running') {
    Write-Detection "ISSUE: Windows Update service is not running (Status: $($wuService.Status))" -IsIssue $true
    $issuesDetected = $true
}

# Check 2: Verify BITS service is running
Write-Detection "Checking BITS service status..."
$bitsService = Get-Service -Name BITS
if ($bitsService.Status -ne 'Running') {
    Write-Detection "ISSUE: BITS service is not running (Status: $($bitsService.Status))" -IsIssue $true
    $issuesDetected = $true
}

# Check 3: Check last successful update time
Write-Detection "Checking last update time..."
try {
    $updateSession = New-Object -ComObject Microsoft.Update.Session
    $updateSearcher = $updateSession.CreateUpdateSearcher()
    $historyCount = $updateSearcher.GetTotalHistoryCount()

    if ($historyCount -gt 0) {
        $updateHistory = $updateSearcher.QueryHistory(0, 1)
        $lastUpdate = $updateHistory | Select-Object -First 1

        if ($lastUpdate) {
            $lastUpdateDate = $lastUpdate.Date
            $daysSinceUpdate = (New-TimeSpan -Start $lastUpdateDate -End (Get-Date)).Days

            if ($daysSinceUpdate -gt 30) {
                Write-Detection "ISSUE: Last update was $daysSinceUpdate days ago (threshold: 30 days)" -IsIssue $true
                $issuesDetected = $true
            } else {
                Write-Detection "Last update: $lastUpdateDate ($daysSinceUpdate days ago)"
            }
        }
    } else {
        Write-Detection "WARNING: No update history found" -IsIssue $true
        $issuesDetected = $true
    }
} catch {
    Write-Detection "ISSUE: Failed to check update history: $_" -IsIssue $true
    $issuesDetected = $true
}

# Check 4: Look for failed updates in event log
Write-Detection "Checking for recent update failures..."
try {
    $failedUpdates = Get-WinEvent -FilterHashtable @{
        LogName = 'System'
        ProviderName = 'Microsoft-Windows-WindowsUpdateClient'
        Level = 2  # Error level
        StartTime = (Get-Date).AddDays(-7)
    } -MaxEvents 10 -ErrorAction SilentlyContinue

    if ($failedUpdates) {
        Write-Detection "ISSUE: Found $($failedUpdates.Count) update error(s) in the last 7 days" -IsIssue $true
        $issuesDetected = $true
    }
} catch {
    # Event log check failed, but don't fail detection
    Write-Detection "Could not check event log for update errors"
}

# Check 5: Check for corruption in Windows Update database
Write-Detection "Checking Windows Update database integrity..."
$softwareDistributionPath = "$env:SystemRoot\SoftwareDistribution\DataStore\DataStore.edb"
if (Test-Path $softwareDistributionPath) {
    $fileInfo = Get-Item $softwareDistributionPath
    # If database file is 0 bytes, it's corrupted
    if ($fileInfo.Length -eq 0) {
        Write-Detection "ISSUE: Windows Update database appears corrupted (0 bytes)" -IsIssue $true
        $issuesDetected = $true
    }
} else {
    Write-Detection "WARNING: Windows Update database not found" -IsIssue $true
    $issuesDetected = $true
}

# Check 6: Verify required services are set to appropriate startup type
Write-Detection "Checking service startup configurations..."
$requiredServices = @{
    'wuauserv' = @('Manual', 'Automatic')
    'BITS' = @('Manual', 'Automatic')
    'cryptSvc' = @('Manual', 'Automatic')
}

foreach ($svcName in $requiredServices.Keys) {
    $svc = Get-Service -Name $svcName
    $validStartupTypes = $requiredServices[$svcName]

    if ($svc.StartType -notin $validStartupTypes) {
        Write-Detection "ISSUE: Service $svcName has incorrect startup type: $($svc.StartType)" -IsIssue $true
        $issuesDetected = $true
    }
}

# Check 7: Verify no pending reboot for updates
Write-Detection "Checking for pending reboots..."
$rebootPending = $false

# Check Windows Update registry key
if (Test-Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired") {
    Write-Detection "INFO: Pending reboot detected (normal after updates)"
    # Don't mark as issue - reboots are expected after updates
}

# Check Component Based Servicing
if (Test-Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending") {
    Write-Detection "INFO: Component servicing reboot pending (normal after updates)"
    # Don't mark as issue
}

# Check 8: Disk space check
Write-Detection "Checking available disk space..."
$systemDrive = Get-PSDrive -Name ($env:SystemDrive -replace ':', '')
$freeSpaceGB = [math]::Round($systemDrive.Free / 1GB, 2)

if ($freeSpaceGB -lt 10) {
    Write-Detection "ISSUE: Low disk space on system drive: $freeSpaceGB GB free (minimum: 10 GB)" -IsIssue $true
    $issuesDetected = $true
} else {
    Write-Detection "Disk space OK: $freeSpaceGB GB free"
}

# Final result
if ($issuesDetected) {
    Write-Detection "========================================" -IsIssue $true
    Write-Detection "DETECTION RESULT: Issues found - Remediation needed" -IsIssue $true
    Write-Detection "========================================" -IsIssue $true
    exit 1  # Non-compliant - triggers remediation
} else {
    Write-Detection "========================================"
    Write-Detection "DETECTION RESULT: No issues found - System is healthy"
    Write-Detection "========================================"
    exit 0  # Compliant - no remediation needed
}
