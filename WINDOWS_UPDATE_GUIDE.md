# Windows Update Troubleshooting and Remediation Guide

## Overview

This guide provides a comprehensive approach to fixing Windows Update issues on Intune-managed devices using the Intune MCP Server. It includes automated detection, remediation workflows, and best practices for ensuring all Windows devices receive updates without issues.

## Table of Contents

1. [Quick Start](#quick-start)
2. [Understanding Windows Update Issues](#understanding-windows-update-issues)
3. [Detection and Diagnosis](#detection-and-diagnosis)
4. [Remediation Strategies](#remediation-strategies)
5. [Automated Workflows](#automated-workflows)
6. [Best Practices](#best-practices)
7. [Troubleshooting Common Errors](#troubleshooting-common-errors)

---

## Quick Start

### Step 1: Assess Current Update Status

```
"Get me a Windows Update compliance report for all devices"
```

This will use the `intune_get_windows_update_compliance` tool to provide:
- Total Windows devices
- Compliant vs non-compliant count
- Devices that haven't synced recently
- Detailed device list

### Step 2: Identify Devices with Failed Updates

```
"Show me all devices with failed Windows Updates"
```

This will use the `intune_get_failed_windows_updates` tool to list devices experiencing update failures with detailed compliance information.

### Step 3: Remediate Non-Compliant Devices

```
"Sync all non-compliant Windows devices"
```

This will use the `intune_bulk_sync_noncompliant_devices` tool to trigger a sync on all devices with update issues.

---

## Understanding Windows Update Issues

### Common Windows Update Problems

1. **Service Issues**
   - Windows Update service not running
   - BITS (Background Intelligent Transfer Service) stopped
   - Cryptographic Services failure

2. **Cache Corruption**
   - Corrupted SoftwareDistribution folder
   - Damaged Windows Update database
   - Catroot2 folder issues

3. **Network Problems**
   - Proxy configuration issues
   - Firewall blocking update servers
   - Network connectivity problems

4. **Disk Space**
   - Insufficient disk space for updates
   - Drive full preventing download/installation

5. **Policy Conflicts**
   - Group Policy settings blocking updates
   - WSUS configuration conflicts
   - Update ring policy issues

6. **Component Corruption**
   - Damaged system files
   - Missing Windows components
   - Registry corruption

---

## Detection and Diagnosis

### Available Detection Tools

#### 1. Get Windows Update Status

```
Tool: intune_get_windows_update_status
Description: Gets comprehensive Windows Update status for all Windows devices
```

**Example Usage:**
```
"Show me the Windows Update status for all devices"
```

**With Filter:**
```
"Show me Windows Update status for devices that haven't synced in 7 days"
```

#### 2. Get Windows Update Compliance Report

```
Tool: intune_get_windows_update_compliance
Description: Generates a detailed compliance report with device categorization
```

**Example Usage:**
```
"Generate a Windows Update compliance report"
```

**Report Includes:**
- Total device count
- Compliant devices
- Non-compliant devices
- Unknown status devices
- Devices not synced in 7+ days

#### 3. Get Failed Windows Updates

```
Tool: intune_get_failed_windows_updates
Description: Lists all devices with update failures and detailed error information
```

**Example Usage:**
```
"Find all devices with Windows Update failures"
```

#### 4. Get Device Software Updates

```
Tool: intune_get_device_software_updates
Description: Gets detailed update information for a specific device
Parameters: deviceId (required)
```

**Example Usage:**
```
"Get software update details for device abc123-def456-789"
```

#### 5. List Windows Update Policies

```
Tool: intune_list_windows_update_policies
Description: Lists all Windows Update for Business configurations (Update Rings)
```

**Example Usage:**
```
"Show me all Windows Update policies"
```

---

## Remediation Strategies

### Strategy 1: Individual Device Remediation

For single devices with issues:

1. **Trigger Update Scan**
   ```
   Tool: intune_trigger_windows_update_scan
   Parameters: deviceId
   ```

   **Example:**
   ```
   "Trigger a Windows Update scan on device abc123-def456-789"
   ```

2. **Sync Device**
   ```
   Tool: intune_sync_device
   Parameters: deviceId
   ```

   **Example:**
   ```
   "Sync device abc123-def456-789 with Intune"
   ```

3. **Reboot Device** (if pending updates require restart)
   ```
   Tool: intune_reboot_device
   Parameters: deviceId
   ```

   **Example:**
   ```
   "Reboot device abc123-def456-789"
   ```

### Strategy 2: Bulk Remediation

For multiple devices with issues:

1. **Bulk Sync Non-Compliant Devices**
   ```
   Tool: intune_bulk_sync_noncompliant_devices
   Description: Syncs all non-compliant Windows devices at once
   ```

   **Example:**
   ```
   "Sync all non-compliant Windows devices"
   ```

   **Returns:**
   - Total devices processed
   - Successful syncs
   - Failed syncs
   - Detailed results per device

### Strategy 3: Automated Remediation Scripts

Deploy PowerShell scripts to fix common issues automatically:

1. **Create Remediation Script**
   ```
   Tool: intune_create_windows_update_remediation
   Parameters: groupId, scriptContent, detectionScript (optional)
   ```

   **Example:**
   ```
   "Deploy the Windows Update remediation script to group 12345-67890"
   ```

   **What it does:**
   - Creates a Proactive Remediation package in Intune
   - Deploys detection and remediation scripts
   - Runs on a schedule (default: daily)
   - Automatically fixes issues when detected

---

## Automated Workflows

### Workflow 1: Complete Health Check and Remediation

This workflow assesses and fixes all Windows Update issues:

1. **Generate Compliance Report**
   ```
   "Generate a Windows Update compliance report"
   ```

2. **Identify Problem Devices**
   ```
   "Show me all devices with failed Windows Updates"
   ```

3. **Bulk Remediation**
   ```
   "Sync all non-compliant Windows devices"
   ```

4. **Deploy Automated Fix**
   ```
   "Deploy Windows Update remediation script to all Windows devices group"
   ```

5. **Verify Results** (after 24-48 hours)
   ```
   "Generate a Windows Update compliance report"
   ```

### Workflow 2: Proactive Monitoring

Set up continuous monitoring and automated fixing:

1. **Create a Windows Devices Group** (in Intune portal or via API)
   - Dynamic group: All Windows 10/11 devices

2. **Deploy Detection/Remediation Scripts**
   ```
   "Deploy the Windows Update remediation script to [group-id]"
   ```

3. **Schedule Regular Reports** (manual for now, can be automated)
   - Daily: Check compliance status
   - Weekly: Review failed updates
   - Monthly: Generate comprehensive report

### Workflow 3: Emergency Update Deployment

When critical updates need to be deployed urgently:

1. **Check Current Status**
   ```
   "Get Windows Update compliance report"
   ```

2. **Trigger Update Scans on All Devices**
   ```
   "Trigger Windows Update scan on all non-compliant devices"
   ```

3. **Monitor Progress**
   ```
   "Show me Windows Update status for all devices"
   ```

4. **Force Sync Stragglers**
   ```
   "Sync all non-compliant Windows devices"
   ```

---

## Best Practices

### 1. Regular Monitoring

- **Daily**: Check compliance percentages
- **Weekly**: Review failed update list
- **Monthly**: Generate comprehensive reports

### 2. Staged Deployments

- Use Update Rings to deploy updates in waves:
  1. Pilot group (5% of devices)
  2. Broad group 1 (25% of devices)
  3. Broad group 2 (70% of devices)

### 3. Maintenance Windows

- Configure active hours in Update Ring policies
- Schedule updates during off-hours
- Use deadline settings appropriately

### 4. Disk Space Management

- Ensure devices have at least 10GB free space
- Use Storage Sense policies via Intune
- Monitor disk usage regularly

### 5. Service Health

- Ensure Windows Update services are configured correctly
- Startup type: Automatic (Delayed Start) or Manual
- Dependencies: BITS, Cryptographic Services

### 6. Proactive Remediation

- Deploy detection/remediation scripts to all Windows devices
- Run scripts daily to catch issues early
- Review remediation logs in Intune portal

### 7. Network Optimization

- Use Delivery Optimization for peer-to-peer updates
- Configure appropriate download modes
- Monitor bandwidth usage

---

## Troubleshooting Common Errors

### Error 0x80070002

**Cause**: Corrupted Windows Update database

**Solution**:
1. Deploy remediation script to affected devices
2. Or manually:
   - Stop Windows Update services
   - Delete SoftwareDistribution folder
   - Restart services

**Using MCP Tools**:
```
"Deploy Windows Update remediation script to affected device group"
```

### Error 0x80070003

**Cause**: Missing update files or incorrect path

**Solution**:
1. Clear Windows Update cache
2. Re-register Windows Update DLLs

**Using MCP Tools**:
```
"Deploy Windows Update remediation script to device [device-id]"
```

### Error 0x80070422

**Cause**: Windows Update service not running

**Solution**:
1. Verify service status
2. Start Windows Update service
3. Check service dependencies

**Using MCP Tools**:
```
"Trigger Windows Update scan on device [device-id]"
"Sync device [device-id]"
```

### Error 0x8024402C

**Cause**: Network connectivity issues

**Solution**:
1. Verify internet connectivity
2. Check proxy settings
3. Verify firewall rules
4. Test connection to Windows Update servers

**Using MCP Tools**:
```
"Get device details for [device-id]"
"Sync device [device-id]"
```

### Error 0x80244007

**Cause**: Windows Update server unavailable or proxy issues

**Solution**:
1. Check network connectivity
2. Verify WSUS configuration (if applicable)
3. Reset Windows Update components

**Using MCP Tools**:
```
"Deploy Windows Update remediation script to device [device-id]"
```

### Error 0x80070426

**Cause**: Service dependency failure

**Solution**:
1. Verify BITS service is running
2. Check Cryptographic Services
3. Restart dependent services

**Using MCP Tools**:
```
"Deploy Windows Update remediation script to device [device-id]"
```

---

## PowerShell Scripts Included

### 1. Fix-WindowsUpdate.ps1

**Location**: `scripts/Fix-WindowsUpdate.ps1`

**Purpose**: Comprehensive remediation script that fixes most Windows Update issues

**Actions Performed**:
1. Stops Windows Update services
2. Clears update caches
3. Resets Windows Update components
4. Repairs component store with DISM
5. Runs System File Checker (SFC)
6. Re-registers Windows Update DLLs
7. Resets BITS queue
8. Restarts services
9. Triggers update detection
10. Triggers Intune sync

**Usage via MCP**:
```
"Deploy the Windows Update fix script to group [group-id]"
```

### 2. Detect-WindowsUpdateIssues.ps1

**Location**: `scripts/Detect-WindowsUpdateIssues.ps1`

**Purpose**: Detects Windows Update issues before remediation

**Checks Performed**:
1. Windows Update service status
2. BITS service status
3. Last successful update time
4. Failed updates in event log
5. Windows Update database integrity
6. Service startup configurations
7. Pending reboots
8. Disk space availability

**Exit Codes**:
- `0`: No issues (compliant)
- `1`: Issues detected (triggers remediation)

**Usage via MCP**:
```
Used automatically when deploying remediation with:
"Create Windows Update remediation script for group [group-id]"
```

---

## Sample Scenarios

### Scenario 1: New Device Not Receiving Updates

**Problem**: A newly enrolled device shows as non-compliant and hasn't received updates

**Solution**:
1. Check device status:
   ```
   "Get device details for [device-id]"
   ```

2. Verify update policy assignment:
   ```
   "List Windows Update policies"
   ```

3. Trigger sync and update scan:
   ```
   "Sync device [device-id]"
   "Trigger Windows Update scan on device [device-id]"
   ```

4. If still failing, deploy remediation:
   ```
   "Deploy Windows Update remediation script to device group"
   ```

### Scenario 2: Multiple Devices Failing Updates After Policy Change

**Problem**: After changing Update Ring settings, many devices show as non-compliant

**Solution**:
1. Generate compliance report:
   ```
   "Get Windows Update compliance report"
   ```

2. Review policy settings:
   ```
   "List Windows Update policies"
   ```

3. Bulk sync all affected devices:
   ```
   "Sync all non-compliant Windows devices"
   ```

4. Monitor results after 24 hours:
   ```
   "Get Windows Update compliance report"
   ```

### Scenario 3: Recurring Update Failures on Specific Devices

**Problem**: Same devices consistently fail updates

**Solution**:
1. Get detailed device information:
   ```
   "Get software update details for device [device-id]"
   "Get device compliance status for [device-id]"
   ```

2. Deploy automated remediation:
   ```
   "Create Windows Update remediation for problematic device group"
   ```

3. If issue persists, consider:
   - Hardware issues (disk failure)
   - Group Policy conflicts
   - Third-party software interference
   - Manual intervention required

### Scenario 4: Preparing for Critical Security Update

**Problem**: Need to ensure all devices can receive an upcoming critical update

**Solution**:
1. Pre-deployment health check:
   ```
   "Get Windows Update compliance report"
   ```

2. Fix any issues proactively:
   ```
   "Deploy Windows Update remediation script to all Windows devices"
   ```

3. Verify all devices are healthy:
   ```
   "Get failed Windows Updates"
   ```

4. Bulk sync before update release:
   ```
   "Sync all non-compliant Windows devices"
   ```

5. Monitor deployment after release:
   ```
   "Get Windows Update compliance report"
   ```

---

## API Permissions Required

Ensure your Azure AD app has the following permissions:

- `DeviceManagementManagedDevices.ReadWrite.All`
- `DeviceManagementConfiguration.ReadWrite.All`
- `DeviceManagementApps.ReadWrite.All`

---

## Support and Additional Resources

### Microsoft Documentation

- [Windows Update for Business](https://docs.microsoft.com/windows/deployment/update/waas-manage-updates-wufb)
- [Intune Update Rings](https://docs.microsoft.com/mem/intune/protect/windows-update-for-business-configure)
- [Proactive Remediations](https://docs.microsoft.com/mem/analytics/proactive-remediations)

### Common Event Log IDs

- **Event ID 20**: Installation successful
- **Event ID 24**: Update downloaded
- **Event ID 25**: Update installation started
- **Event ID 44**: Update installation failed

### Useful Windows Update Commands

```powershell
# Check Windows Update service status
Get-Service wuauserv

# View update history
Get-WindowsUpdateLog

# Check pending updates
Get-WUInstall -MicrosoftUpdate

# Force update detection
(New-Object -ComObject Microsoft.Update.AutoUpdate).DetectNow()
```

---

## Conclusion

This comprehensive guide provides everything needed to diagnose and fix Windows Update issues on Intune-managed devices. By following these workflows and best practices, you can ensure all devices stay up-to-date with the latest security patches and feature updates.

For additional support or questions, please refer to the main README.md file.
