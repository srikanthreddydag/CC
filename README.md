# Intune MCP Server

A Model Context Protocol (MCP) server for Microsoft Intune that provides comprehensive device management, application deployment, policy enforcement, and user/group management capabilities using certificate-based authentication.

## Features

### Device Management
- List and query managed devices
- Get detailed device information
- Sync devices with Intune
- Remote device operations (reboot, lock, wipe, retire)
- Delete devices from management

### Application Management
- List managed applications
- Get app details and assignments
- Assign apps to groups with specific intents (required, available, uninstall)

### Policy Management
- List device configuration policies
- Get compliance policies and their status
- Check device compliance status

### User & Group Management
- List and query users and groups
- Get user-owned and managed devices
- Manage group memberships
- View group members

### Reporting
- Device compliance reports
- Device enrollment reports

## Prerequisites

1. **Azure AD App Registration** with the following:
   - Application (not delegated) permissions for Microsoft Graph:
     - `DeviceManagementManagedDevices.ReadWrite.All`
     - `DeviceManagementApps.ReadWrite.All`
     - `DeviceManagementConfiguration.ReadWrite.All`
     - `DeviceManagementServiceConfig.ReadWrite.All`
     - `Group.ReadWrite.All`
     - `User.Read.All`
   - Admin consent granted for all permissions

2. **Certificate for Authentication**:
   - X.509 certificate uploaded to your Azure AD app
   - Certificate file (.pem or .crt)
   - Private key file (.pem)
   - Certificate thumbprint

3. **Node.js** version 18 or higher

## Installation

```bash
# Clone the repository
git clone <repository-url>
cd intune-mcp-server

# Install dependencies
npm install

# Build the TypeScript code
npm run build
```

## Configuration

### 1. Create Azure AD App Registration

1. Go to [Azure Portal](https://portal.azure.com)
2. Navigate to Azure Active Directory > App registrations
3. Click "New registration"
4. Name your app (e.g., "Intune MCP Server")
5. Select "Accounts in this organizational directory only"
6. Click "Register"

### 2. Configure API Permissions

1. In your app registration, go to "API permissions"
2. Click "Add a permission" > "Microsoft Graph" > "Application permissions"
3. Add the following permissions:
   - `DeviceManagementManagedDevices.ReadWrite.All`
   - `DeviceManagementApps.ReadWrite.All`
   - `DeviceManagementConfiguration.ReadWrite.All`
   - `DeviceManagementServiceConfig.ReadWrite.All`
   - `Group.ReadWrite.All`
   - `User.Read.All`
4. Click "Grant admin consent" (requires Global Administrator role)

### 3. Generate and Upload Certificate

Generate a self-signed certificate (for testing):

```bash
# Generate private key and certificate
openssl req -x509 -newkey rsa:4096 -keyout private-key.pem -out certificate.pem -days 365 -nodes

# Get the certificate thumbprint
openssl x509 -in certificate.pem -fingerprint -noout | sed 's/://g' | cut -d= -f2
```

Upload the certificate to your Azure AD app:
1. In your app registration, go to "Certificates & secrets"
2. Click "Upload certificate"
3. Upload the `certificate.pem` file
4. Note the thumbprint displayed

### 4. Create Environment Configuration

Create a `.env` file in the project root:

```bash
cp .env.example .env
```

Edit `.env` with your values:

```
INTUNE_TENANT_ID=your-tenant-id
INTUNE_CLIENT_ID=your-client-id
INTUNE_CERTIFICATE_PATH=/path/to/certificate.pem
INTUNE_PRIVATE_KEY_PATH=/path/to/private-key.pem
INTUNE_CERTIFICATE_THUMBPRINT=your-certificate-thumbprint
```

## Usage

### Running the Server

Start the MCP server:

```bash
npm start
```

Or in development mode with auto-rebuild:

```bash
npm run dev
```

### Using with Claude Desktop

Add this server to your Claude Desktop configuration:

**MacOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "intune": {
      "command": "node",
      "args": ["/absolute/path/to/intune-mcp-server/dist/index.js"],
      "env": {
        "INTUNE_TENANT_ID": "your-tenant-id",
        "INTUNE_CLIENT_ID": "your-client-id",
        "INTUNE_CERTIFICATE_PATH": "/path/to/certificate.pem",
        "INTUNE_PRIVATE_KEY_PATH": "/path/to/private-key.pem",
        "INTUNE_CERTIFICATE_THUMBPRINT": "your-certificate-thumbprint"
      }
    }
  }
}
```

## Available Tools

### Device Management

- `intune_list_devices` - List all managed devices with optional filtering
- `intune_get_device` - Get detailed information about a specific device
- `intune_sync_device` - Sync a device with Intune
- `intune_reboot_device` - Remotely reboot a device
- `intune_lock_device` - Remotely lock a device
- `intune_wipe_device` - Wipe a device (factory reset)
- `intune_retire_device` - Retire a device (remove company data)
- `intune_delete_device` - Delete a device from Intune

### Application Management

- `intune_list_apps` - List all managed applications
- `intune_get_app` - Get details about a specific app
- `intune_get_app_assignments` - Get app assignment details
- `intune_assign_app` - Assign an app to a group

### Policy Management

- `intune_list_device_configurations` - List device configuration policies
- `intune_get_device_configuration` - Get a specific configuration policy
- `intune_list_compliance_policies` - List compliance policies
- `intune_get_compliance_policy` - Get a specific compliance policy
- `intune_get_device_compliance_status` - Get compliance status for a device

### User Management

- `intune_list_users` - List users
- `intune_get_user` - Get user details
- `intune_get_user_devices` - Get devices owned by a user
- `intune_get_user_managed_devices` - Get Intune-managed devices for a user

### Group Management

- `intune_list_groups` - List groups
- `intune_get_group` - Get group details
- `intune_get_group_members` - Get group members
- `intune_add_group_member` - Add a user to a group
- `intune_remove_group_member` - Remove a user from a group

### Reporting

- `intune_get_compliance_report` - Get device compliance report
- `intune_get_enrollment_report` - Get device enrollment report

## Example Usage with Claude

Here are some example prompts you can use with Claude:

### Device Management

```
"List all iOS devices managed by Intune"

"Show me details for device ID abc123"

"Sync all devices that haven't checked in for 7 days"

"Lock the device with ID xyz789"
```

### Application Management

```
"List all mobile apps in Intune"

"Show me which groups Microsoft Office is assigned to"

"Assign the app ID app123 to group group456 as required"
```

### Compliance and Reporting

```
"Show me all non-compliant devices"

"Get the compliance status for device abc123"

"Generate a device enrollment report"
```

### User and Group Management

```
"List all users in the organization"

"Show me all devices owned by user john@contoso.com"

"Add user user123 to group group456"

"List all members of the 'IT Department' group"
```

## Security Considerations

1. **Certificate Storage**: Store your certificates and private keys securely. Use appropriate file permissions (600 for private keys).

2. **Environment Variables**: Never commit `.env` files or certificates to version control.

3. **Least Privilege**: Only grant the minimum required permissions for your use case.

4. **Certificate Rotation**: Regularly rotate your certificates (recommended: every 90-180 days).

5. **Audit Logging**: Monitor the Azure AD sign-in logs for your application to detect unauthorized access.

## Troubleshooting

### Authentication Errors

If you encounter authentication errors:

1. Verify your tenant ID, client ID, and certificate thumbprint are correct
2. Ensure the certificate hasn't expired
3. Check that admin consent has been granted for all API permissions
4. Verify the certificate uploaded to Azure AD matches your local certificate

### Permission Errors

If you get "Insufficient privileges" errors:

1. Verify all required API permissions are added to your app registration
2. Ensure admin consent has been granted
3. Wait a few minutes after granting consent for changes to propagate

### Connection Issues

If the server fails to start:

1. Check that all environment variables are set correctly
2. Verify the certificate and private key files exist and are readable
3. Ensure Node.js version 18+ is installed

## Development

```bash
# Install dependencies
npm install

# Build TypeScript
npm run build

# Watch mode for development
npm run watch

# Run the server
npm start
```

## License

MIT

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## Support

For issues and questions:
1. Check the troubleshooting section above
2. Review Azure AD app configuration
3. Check Microsoft Graph API documentation
4. Open an issue in this repository
