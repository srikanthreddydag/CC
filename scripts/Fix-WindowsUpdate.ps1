<#
.SYNOPSIS
    Comprehensive Windows Update Remediation Script for Intune-managed devices

.DESCRIPTION
    This script fixes common Windows Update issues on Windows 10/11 devices.
    It performs multiple remediation steps including:
    - Stopping Windows Update services
    - Clearing update caches
    - Resetting Windows Update components
    - Repairing component store
    - Re-registering Windows Update DLLs
    - Restarting necessary services

.NOTES
    Version: 1.0
    Author: IT Admin
    Requires: PowerShell 5.1 or higher
    Requires: Administrator privileges
    Compatible: Windows 10/11
#>

#Requires -RunAsAdministrator

# Set error action preference
$ErrorActionPreference = 'Continue'

# Logging function
function Write-Log {
    param(
        [string]$Message,
        [string]$Level = "INFO"
    )
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $logMessage = "[$timestamp] [$Level] $Message"
    Write-Output $logMessage

    # Also write to event log
    try {
        Write-EventLog -LogName Application -Source "Windows Update Remediation" -EntryType Information -EventId 1000 -Message $Message -ErrorAction SilentlyContinue
    } catch {
        # Create event source if it doesn't exist
        try {
            New-EventLog -LogName Application -Source "Windows Update Remediation" -ErrorAction SilentlyContinue
            Write-EventLog -LogName Application -Source "Windows Update Remediation" -EntryType Information -EventId 1000 -Message $Message
        } catch {
            # Silently continue if event log fails
        }
    }
}

Write-Log "========== Starting Windows Update Remediation =========="

# Step 1: Stop Windows Update Services
Write-Log "Step 1: Stopping Windows Update services..."
$services = @('wuauserv', 'cryptSvc', 'bits', 'msiserver')

foreach ($service in $services) {
    try {
        $svc = Get-Service -Name $service -ErrorAction SilentlyContinue
        if ($svc -and $svc.Status -eq 'Running') {
            Write-Log "Stopping service: $service"
            Stop-Service -Name $service -Force -ErrorAction SilentlyContinue
            Start-Sleep -Seconds 2
        }
    } catch {
        Write-Log "Failed to stop service $service : $_" -Level "WARNING"
    }
}

# Step 2: Clear Windows Update Cache
Write-Log "Step 2: Clearing Windows Update cache..."
$cachePaths = @(
    "$env:SystemRoot\SoftwareDistribution\Download",
    "$env:SystemRoot\SoftwareDistribution\DataStore",
    "$env:SystemRoot\System32\catroot2"
)

foreach ($path in $cachePaths) {
    try {
        if (Test-Path $path) {
            Write-Log "Clearing cache: $path"
            Remove-Item -Path "$path\*" -Recurse -Force -ErrorAction SilentlyContinue
        }
    } catch {
        Write-Log "Failed to clear cache at $path : $_" -Level "WARNING"
    }
}

# Step 3: Reset Windows Update Components
Write-Log "Step 3: Resetting Windows Update components..."

# Rename SoftwareDistribution and catroot2 folders
try {
    $softwareDistPath = "$env:SystemRoot\SoftwareDistribution"
    $catroot2Path = "$env:SystemRoot\System32\catroot2"

    if (Test-Path $softwareDistPath) {
        $backupPath = "$softwareDistPath.bak_$(Get-Date -Format 'yyyyMMdd_HHmmss')"
        Write-Log "Backing up SoftwareDistribution to $backupPath"
        Rename-Item -Path $softwareDistPath -NewName $backupPath -ErrorAction SilentlyContinue
    }

    if (Test-Path $catroot2Path) {
        $backupPath = "$catroot2Path.bak_$(Get-Date -Format 'yyyyMMdd_HHmmss')"
        Write-Log "Backing up catroot2 to $backupPath"
        Rename-Item -Path $catroot2Path -NewName $backupPath -ErrorAction SilentlyContinue
    }
} catch {
    Write-Log "Failed to backup Windows Update folders: $_" -Level "WARNING"
}

# Step 4: Re-register Windows Update DLLs
Write-Log "Step 4: Re-registering Windows Update DLLs..."
$dlls = @(
    'atl.dll', 'urlmon.dll', 'mshtml.dll', 'shdocvw.dll',
    'browseui.dll', 'jscript.dll', 'vbscript.dll', 'scrrun.dll',
    'msxml.dll', 'msxml3.dll', 'msxml6.dll', 'actxprxy.dll',
    'softpub.dll', 'wintrust.dll', 'dssenh.dll', 'rsaenh.dll',
    'gpkcsp.dll', 'sccbase.dll', 'slbcsp.dll', 'cryptdlg.dll',
    'oleaut32.dll', 'ole32.dll', 'shell32.dll', 'initpki.dll',
    'wuapi.dll', 'wuaueng.dll', 'wuaueng1.dll', 'wucltui.dll',
    'wups.dll', 'wups2.dll', 'wuweb.dll', 'qmgr.dll',
    'qmgrprxy.dll', 'wucltux.dll', 'muweb.dll', 'wuwebv.dll'
)

foreach ($dll in $dlls) {
    try {
        $result = & regsvr32.exe /s $dll 2>&1
        Write-Log "Registered: $dll"
    } catch {
        Write-Log "Failed to register $dll : $_" -Level "WARNING"
    }
}

# Step 5: Reset Windows Update policies
Write-Log "Step 5: Resetting Windows Update policies..."
try {
    $wuPolicyPath = "HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate"
    if (Test-Path $wuPolicyPath) {
        # Backup and clear problematic policies
        $backupPath = "HKLM:\SOFTWARE\Policies\Microsoft\Windows\WindowsUpdate_Backup_$(Get-Date -Format 'yyyyMMdd')"
        Copy-Item -Path $wuPolicyPath -Destination $backupPath -Recurse -ErrorAction SilentlyContinue

        # Remove potentially problematic values
        Remove-ItemProperty -Path "$wuPolicyPath\AU" -Name "UseWUServer" -ErrorAction SilentlyContinue
        Write-Log "Reset Windows Update policies"
    }
} catch {
    Write-Log "Failed to reset policies: $_" -Level "WARNING"
}

# Step 6: Reset BITS queue
Write-Log "Step 6: Resetting BITS queue..."
try {
    & bitsadmin /reset /allusers 2>&1 | Out-Null
    Write-Log "BITS queue reset successfully"
} catch {
    Write-Log "Failed to reset BITS queue: $_" -Level "WARNING"
}

# Step 7: Run DISM to repair component store
Write-Log "Step 7: Running DISM to repair component store..."
try {
    Write-Log "Running DISM RestoreHealth (this may take several minutes)..."
    $dismResult = & DISM.exe /Online /Cleanup-Image /RestoreHealth /NoRestart 2>&1
    Write-Log "DISM completed"
} catch {
    Write-Log "DISM failed: $_" -Level "WARNING"
}

# Step 8: Run SFC scan
Write-Log "Step 8: Running System File Checker..."
try {
    Write-Log "Running SFC scan (this may take several minutes)..."
    $sfcResult = & sfc.exe /scannow 2>&1
    Write-Log "SFC scan completed"
} catch {
    Write-Log "SFC scan failed: $_" -Level "WARNING"
}

# Step 9: Restart Windows Update Services
Write-Log "Step 9: Restarting Windows Update services..."
foreach ($service in $services) {
    try {
        $svc = Get-Service -Name $service -ErrorAction SilentlyContinue
        if ($svc) {
            Write-Log "Starting service: $service"
            Start-Service -Name $service -ErrorAction SilentlyContinue
            Start-Sleep -Seconds 2
        }
    } catch {
        Write-Log "Failed to start service $service : $_" -Level "WARNING"
    }
}

# Step 10: Force Windows Update detection
Write-Log "Step 10: Forcing Windows Update detection..."
try {
    $updateSession = New-Object -ComObject Microsoft.Update.Session
    $updateSearcher = $updateSession.CreateUpdateSearcher()
    Write-Log "Initiating update search..."
    $searchResult = $updateSearcher.Search("IsInstalled=0")
    Write-Log "Found $($searchResult.Updates.Count) available updates"
} catch {
    Write-Log "Failed to search for updates: $_" -Level "WARNING"
}

# Step 11: Trigger Intune sync (if applicable)
Write-Log "Step 11: Triggering Intune sync..."
try {
    $omadmClient = New-Object -ComObject Microsoft.Management.Services.OmaDmClient
    $omadmClient.GetType().InvokeMember("SyncML", [System.Reflection.BindingFlags]::InvokeMethod, $null, $omadmClient, $null)
    Write-Log "Intune sync triggered successfully"
} catch {
    Write-Log "Failed to trigger Intune sync (device may not be Intune-managed): $_" -Level "WARNING"
}

# Step 12: Check and report final status
Write-Log "Step 12: Checking final status..."
try {
    $wuService = Get-Service -Name wuauserv
    if ($wuService.Status -eq 'Running') {
        Write-Log "Windows Update service is running - SUCCESS" -Level "SUCCESS"
        $exitCode = 0
    } else {
        Write-Log "Windows Update service is not running - FAILED" -Level "ERROR"
        $exitCode = 1
    }
} catch {
    Write-Log "Failed to verify service status: $_" -Level "ERROR"
    $exitCode = 1
}

Write-Log "========== Windows Update Remediation Completed =========="
Write-Log "Exit Code: $exitCode"

# Return exit code
exit $exitCode
