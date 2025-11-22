#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from '@modelcontextprotocol/sdk/types.js';
import { IntuneAuthenticator } from './auth.js';
import { IntuneClient } from './intune-client.js';

// Initialize authentication and client
let authenticator: IntuneAuthenticator;
let intuneClient: IntuneClient;

try {
  authenticator = new IntuneAuthenticator();
  intuneClient = new IntuneClient(authenticator);
} catch (error) {
  console.error('Failed to initialize Intune MCP Server:', error);
  process.exit(1);
}

// Create MCP server
const server = new Server(
  {
    name: 'intune-mcp-server',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Define all available tools
const tools: Tool[] = [
  // ==================== Device Management Tools ====================
  {
    name: 'intune_list_devices',
    description: 'Lists all managed devices in Intune. Supports filtering and limiting results.',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'OData filter query (e.g., "operatingSystem eq \'iOS\'")',
        },
        top: {
          type: 'number',
          description: 'Maximum number of devices to return (default: 100)',
        },
      },
    },
  },
  {
    name: 'intune_get_device',
    description: 'Gets detailed information about a specific managed device',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: {
          type: 'string',
          description: 'The ID of the device',
        },
      },
      required: ['deviceId'],
    },
  },
  {
    name: 'intune_sync_device',
    description: 'Initiates a sync between a device and Intune to check for updates',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: {
          type: 'string',
          description: 'The ID of the device to sync',
        },
      },
      required: ['deviceId'],
    },
  },
  {
    name: 'intune_reboot_device',
    description: 'Remotely reboots a managed device',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: {
          type: 'string',
          description: 'The ID of the device to reboot',
        },
      },
      required: ['deviceId'],
    },
  },
  {
    name: 'intune_lock_device',
    description: 'Remotely locks a managed device',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: {
          type: 'string',
          description: 'The ID of the device to lock',
        },
      },
      required: ['deviceId'],
    },
  },
  {
    name: 'intune_wipe_device',
    description: 'Wipes a device (factory reset). Use with caution!',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: {
          type: 'string',
          description: 'The ID of the device to wipe',
        },
        keepEnrollmentData: {
          type: 'boolean',
          description: 'Whether to keep enrollment data after wipe (default: false)',
        },
        keepUserData: {
          type: 'boolean',
          description: 'Whether to keep user data after wipe (default: false)',
        },
      },
      required: ['deviceId'],
    },
  },
  {
    name: 'intune_retire_device',
    description: 'Retires a device, removing company data but keeping personal data',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: {
          type: 'string',
          description: 'The ID of the device to retire',
        },
      },
      required: ['deviceId'],
    },
  },
  {
    name: 'intune_delete_device',
    description: 'Deletes a device from Intune management',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: {
          type: 'string',
          description: 'The ID of the device to delete',
        },
      },
      required: ['deviceId'],
    },
  },

  // ==================== Application Management Tools ====================
  {
    name: 'intune_list_apps',
    description: 'Lists all managed mobile applications',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'OData filter query',
        },
        top: {
          type: 'number',
          description: 'Maximum number of apps to return',
        },
      },
    },
  },
  {
    name: 'intune_get_app',
    description: 'Gets detailed information about a specific app',
    inputSchema: {
      type: 'object',
      properties: {
        appId: {
          type: 'string',
          description: 'The ID of the app',
        },
      },
      required: ['appId'],
    },
  },
  {
    name: 'intune_get_app_assignments',
    description: 'Gets the assignment details for a specific app',
    inputSchema: {
      type: 'object',
      properties: {
        appId: {
          type: 'string',
          description: 'The ID of the app',
        },
      },
      required: ['appId'],
    },
  },
  {
    name: 'intune_assign_app',
    description: 'Assigns an app to a group with specified intent',
    inputSchema: {
      type: 'object',
      properties: {
        appId: {
          type: 'string',
          description: 'The ID of the app to assign',
        },
        groupId: {
          type: 'string',
          description: 'The ID of the group to assign the app to',
        },
        intent: {
          type: 'string',
          enum: ['required', 'available', 'uninstall'],
          description: 'Assignment intent: required (install automatically), available (show in Company Portal), or uninstall',
        },
      },
      required: ['appId', 'groupId', 'intent'],
    },
  },

  // ==================== Policy Management Tools ====================
  {
    name: 'intune_list_device_configurations',
    description: 'Lists all device configuration policies',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'OData filter query',
        },
        top: {
          type: 'number',
          description: 'Maximum number of configurations to return',
        },
      },
    },
  },
  {
    name: 'intune_get_device_configuration',
    description: 'Gets details of a specific device configuration policy',
    inputSchema: {
      type: 'object',
      properties: {
        configId: {
          type: 'string',
          description: 'The ID of the configuration policy',
        },
      },
      required: ['configId'],
    },
  },
  {
    name: 'intune_list_compliance_policies',
    description: 'Lists all device compliance policies',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'OData filter query',
        },
        top: {
          type: 'number',
          description: 'Maximum number of policies to return',
        },
      },
    },
  },
  {
    name: 'intune_get_compliance_policy',
    description: 'Gets details of a specific compliance policy',
    inputSchema: {
      type: 'object',
      properties: {
        policyId: {
          type: 'string',
          description: 'The ID of the compliance policy',
        },
      },
      required: ['policyId'],
    },
  },
  {
    name: 'intune_get_device_compliance_status',
    description: 'Gets the compliance status for a specific device',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: {
          type: 'string',
          description: 'The ID of the device',
        },
      },
      required: ['deviceId'],
    },
  },

  // ==================== User Management Tools ====================
  {
    name: 'intune_list_users',
    description: 'Lists users in the organization',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'OData filter query (e.g., "startswith(displayName,\'John\')")',
        },
        top: {
          type: 'number',
          description: 'Maximum number of users to return',
        },
      },
    },
  },
  {
    name: 'intune_get_user',
    description: 'Gets detailed information about a specific user',
    inputSchema: {
      type: 'object',
      properties: {
        userId: {
          type: 'string',
          description: 'The ID or UPN of the user',
        },
      },
      required: ['userId'],
    },
  },
  {
    name: 'intune_get_user_devices',
    description: 'Gets all devices owned by a user',
    inputSchema: {
      type: 'object',
      properties: {
        userId: {
          type: 'string',
          description: 'The ID of the user',
        },
      },
      required: ['userId'],
    },
  },
  {
    name: 'intune_get_user_managed_devices',
    description: 'Gets all Intune-managed devices for a user',
    inputSchema: {
      type: 'object',
      properties: {
        userId: {
          type: 'string',
          description: 'The ID of the user',
        },
      },
      required: ['userId'],
    },
  },

  // ==================== Group Management Tools ====================
  {
    name: 'intune_list_groups',
    description: 'Lists groups in the organization',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'OData filter query',
        },
        top: {
          type: 'number',
          description: 'Maximum number of groups to return',
        },
      },
    },
  },
  {
    name: 'intune_get_group',
    description: 'Gets detailed information about a specific group',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: {
          type: 'string',
          description: 'The ID of the group',
        },
      },
      required: ['groupId'],
    },
  },
  {
    name: 'intune_get_group_members',
    description: 'Gets all members of a group',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: {
          type: 'string',
          description: 'The ID of the group',
        },
      },
      required: ['groupId'],
    },
  },
  {
    name: 'intune_add_group_member',
    description: 'Adds a user to a group',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: {
          type: 'string',
          description: 'The ID of the group',
        },
        userId: {
          type: 'string',
          description: 'The ID of the user to add',
        },
      },
      required: ['groupId', 'userId'],
    },
  },
  {
    name: 'intune_remove_group_member',
    description: 'Removes a user from a group',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: {
          type: 'string',
          description: 'The ID of the group',
        },
        userId: {
          type: 'string',
          description: 'The ID of the user to remove',
        },
      },
      required: ['groupId', 'userId'],
    },
  },

  // ==================== Reporting Tools ====================
  {
    name: 'intune_get_compliance_report',
    description: 'Gets a device compliance report',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'intune_get_enrollment_report',
    description: 'Gets a device enrollment report',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },

  // ==================== Windows Update Tools ====================
  {
    name: 'intune_get_windows_update_status',
    description: 'Gets Windows Update status for all Windows devices',
    inputSchema: {
      type: 'object',
      properties: {
        filter: {
          type: 'string',
          description: 'Optional OData filter to refine results',
        },
      },
    },
  },
  {
    name: 'intune_get_windows_update_compliance',
    description: 'Gets comprehensive Windows Update compliance report with categorized device status',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'intune_list_windows_update_policies',
    description: 'Lists all Windows Update for Business policies (Update Rings)',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'intune_get_device_software_updates',
    description: 'Gets software update information for a specific device',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: {
          type: 'string',
          description: 'The ID of the device',
        },
      },
      required: ['deviceId'],
    },
  },
  {
    name: 'intune_get_failed_windows_updates',
    description: 'Gets all devices with failed Windows Updates',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'intune_trigger_windows_update_scan',
    description: 'Triggers a Windows Update scan on a specific device',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: {
          type: 'string',
          description: 'The ID of the device to scan',
        },
      },
      required: ['deviceId'],
    },
  },
  {
    name: 'intune_bulk_sync_noncompliant_devices',
    description: 'Bulk sync all non-compliant Windows devices to check for updates',
    inputSchema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'intune_create_windows_update_remediation',
    description: 'Creates and deploys a PowerShell remediation script to fix Windows Update issues on devices in a group',
    inputSchema: {
      type: 'object',
      properties: {
        groupId: {
          type: 'string',
          description: 'The ID of the group to deploy the remediation script to',
        },
        scriptContent: {
          type: 'string',
          description: 'PowerShell script content for remediation',
        },
        detectionScript: {
          type: 'string',
          description: 'Optional PowerShell script to detect the issue',
        },
      },
      required: ['groupId', 'scriptContent'],
    },
  },
];

// Register tool list handler
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools };
});

// Register tool call handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      // ==================== Device Management ====================
      case 'intune_list_devices':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.listDevices(args?.filter as string, args?.top as number),
                null,
                2
              ),
            },
          ],
        };

      case 'intune_get_device':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getDevice(args?.deviceId as string), null, 2),
            },
          ],
        };

      case 'intune_sync_device':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.syncDevice(args?.deviceId as string), null, 2),
            },
          ],
        };

      case 'intune_reboot_device':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.rebootDevice(args?.deviceId as string), null, 2),
            },
          ],
        };

      case 'intune_lock_device':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.lockDevice(args?.deviceId as string), null, 2),
            },
          ],
        };

      case 'intune_wipe_device':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.wipeDevice(
                  args?.deviceId as string,
                  args?.keepEnrollmentData as boolean,
                  args?.keepUserData as boolean
                ),
                null,
                2
              ),
            },
          ],
        };

      case 'intune_retire_device':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.retireDevice(args?.deviceId as string), null, 2),
            },
          ],
        };

      case 'intune_delete_device':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.deleteDevice(args?.deviceId as string), null, 2),
            },
          ],
        };

      // ==================== Application Management ====================
      case 'intune_list_apps':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.listApps(args?.filter as string, args?.top as number),
                null,
                2
              ),
            },
          ],
        };

      case 'intune_get_app':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getApp(args?.appId as string), null, 2),
            },
          ],
        };

      case 'intune_get_app_assignments':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getAppAssignments(args?.appId as string), null, 2),
            },
          ],
        };

      case 'intune_assign_app':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.assignApp(
                  args?.appId as string,
                  args?.groupId as string,
                  args?.intent as 'required' | 'available' | 'uninstall'
                ),
                null,
                2
              ),
            },
          ],
        };

      // ==================== Policy Management ====================
      case 'intune_list_device_configurations':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.listDeviceConfigurations(args?.filter as string, args?.top as number),
                null,
                2
              ),
            },
          ],
        };

      case 'intune_get_device_configuration':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getDeviceConfiguration(args?.configId as string), null, 2),
            },
          ],
        };

      case 'intune_list_compliance_policies':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.listCompliancePolicies(args?.filter as string, args?.top as number),
                null,
                2
              ),
            },
          ],
        };

      case 'intune_get_compliance_policy':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getCompliancePolicy(args?.policyId as string), null, 2),
            },
          ],
        };

      case 'intune_get_device_compliance_status':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.getDeviceComplianceStatus(args?.deviceId as string),
                null,
                2
              ),
            },
          ],
        };

      // ==================== User Management ====================
      case 'intune_list_users':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.listUsers(args?.filter as string, args?.top as number),
                null,
                2
              ),
            },
          ],
        };

      case 'intune_get_user':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getUser(args?.userId as string), null, 2),
            },
          ],
        };

      case 'intune_get_user_devices':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getUserDevices(args?.userId as string), null, 2),
            },
          ],
        };

      case 'intune_get_user_managed_devices':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getUserManagedDevices(args?.userId as string), null, 2),
            },
          ],
        };

      // ==================== Group Management ====================
      case 'intune_list_groups':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.listGroups(args?.filter as string, args?.top as number),
                null,
                2
              ),
            },
          ],
        };

      case 'intune_get_group':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getGroup(args?.groupId as string), null, 2),
            },
          ],
        };

      case 'intune_get_group_members':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getGroupMembers(args?.groupId as string), null, 2),
            },
          ],
        };

      case 'intune_add_group_member':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.addGroupMember(args?.groupId as string, args?.userId as string),
                null,
                2
              ),
            },
          ],
        };

      case 'intune_remove_group_member':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.removeGroupMember(args?.groupId as string, args?.userId as string),
                null,
                2
              ),
            },
          ],
        };

      // ==================== Reporting ====================
      case 'intune_get_compliance_report':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getComplianceReport(), null, 2),
            },
          ],
        };

      case 'intune_get_enrollment_report':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getEnrollmentReport(), null, 2),
            },
          ],
        };

      // ==================== Windows Update ====================
      case 'intune_get_windows_update_status':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.getWindowsUpdateStatus(args?.filter as string),
                null,
                2
              ),
            },
          ],
        };

      case 'intune_get_windows_update_compliance':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getWindowsUpdateCompliance(), null, 2),
            },
          ],
        };

      case 'intune_list_windows_update_policies':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.listWindowsUpdatePolicies(), null, 2),
            },
          ],
        };

      case 'intune_get_device_software_updates':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.getDeviceSoftwareUpdates(args?.deviceId as string),
                null,
                2
              ),
            },
          ],
        };

      case 'intune_get_failed_windows_updates':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.getFailedWindowsUpdates(), null, 2),
            },
          ],
        };

      case 'intune_trigger_windows_update_scan':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.triggerWindowsUpdateScan(args?.deviceId as string),
                null,
                2
              ),
            },
          ],
        };

      case 'intune_bulk_sync_noncompliant_devices':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(await intuneClient.bulkSyncNonCompliantDevices(), null, 2),
            },
          ],
        };

      case 'intune_create_windows_update_remediation':
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                await intuneClient.createWindowsUpdateRemediationScript(
                  args?.groupId as string,
                  args?.scriptContent as string,
                  args?.detectionScript as string | undefined
                ),
                null,
                2
              ),
            },
          ],
        };

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      isError: true,
    };
  }
});

// Start the server
async function main() {
  // Validate authentication on startup
  const isValid = await authenticator.validate();
  if (!isValid) {
    console.error('Failed to authenticate with Microsoft Graph API');
    process.exit(1);
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Intune MCP Server running on stdio');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
