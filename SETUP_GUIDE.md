# Quick Setup Guide

This guide will walk you through setting up the Intune MCP Server step by step.

## Step 1: Azure AD App Registration

1. Go to https://portal.azure.com
2. Navigate to **Azure Active Directory** > **App registrations**
3. Click **New registration**
4. Fill in:
   - Name: `Intune MCP Server`
   - Supported account types: `Accounts in this organizational directory only`
5. Click **Register**
6. **Save** the following values from the Overview page:
   - Application (client) ID
   - Directory (tenant) ID

## Step 2: Configure API Permissions

1. In your app, go to **API permissions**
2. Click **Add a permission**
3. Select **Microsoft Graph**
4. Select **Application permissions**
5. Search for and add each of these permissions:
   - `DeviceManagementManagedDevices.ReadWrite.All`
   - `DeviceManagementApps.ReadWrite.All`
   - `DeviceManagementConfiguration.ReadWrite.All`
   - `DeviceManagementServiceConfig.ReadWrite.All`
   - `Group.ReadWrite.All`
   - `User.Read.All`
6. Click **Grant admin consent for [Your Organization]**
7. Click **Yes** to confirm

## Step 3: Generate Certificate

Open a terminal and run these commands:

```bash
# Create a directory for certificates
mkdir -p ~/intune-mcp-certs
cd ~/intune-mcp-certs

# Generate a private key and certificate (valid for 1 year)
openssl req -x509 -newkey rsa:4096 -keyout private-key.pem -out certificate.pem -days 365 -nodes -subj "/CN=Intune MCP Server"

# Get the certificate thumbprint (save this!)
openssl x509 -in certificate.pem -fingerprint -noout | sed 's/://g' | cut -d= -f2
```

**Save the thumbprint output** - you'll need it later.

## Step 4: Upload Certificate to Azure AD

1. In your app registration, go to **Certificates & secrets**
2. Click **Upload certificate**
3. Select the `certificate.pem` file you just created
4. Click **Add**
5. Verify the thumbprint matches what you saved earlier

## Step 5: Install the MCP Server

```bash
# Clone or navigate to the project directory
cd /path/to/intune-mcp-server

# Install dependencies
npm install

# Build the project
npm run build
```

## Step 6: Configure Environment

1. Copy the example environment file:
```bash
cp .env.example .env
```

2. Edit the `.env` file with your values:
```bash
nano .env
```

3. Fill in the values:
```
INTUNE_TENANT_ID=<your-tenant-id>
INTUNE_CLIENT_ID=<your-client-id>
INTUNE_CERTIFICATE_PATH=/Users/yourusername/intune-mcp-certs/certificate.pem
INTUNE_PRIVATE_KEY_PATH=/Users/yourusername/intune-mcp-certs/private-key.pem
INTUNE_CERTIFICATE_THUMBPRINT=<your-certificate-thumbprint>
```

## Step 7: Test the Server

```bash
npm start
```

You should see: `Intune MCP Server running on stdio`

Press Ctrl+C to stop.

## Step 8: Configure Claude Desktop

1. Open Claude Desktop configuration:

**MacOS**:
```bash
nano ~/Library/Application\ Support/Claude/claude_desktop_config.json
```

**Windows**:
```
notepad %APPDATA%\Claude\claude_desktop_config.json
```

2. Add the Intune server configuration:

```json
{
  "mcpServers": {
    "intune": {
      "command": "node",
      "args": [
        "/absolute/path/to/intune-mcp-server/dist/index.js"
      ],
      "env": {
        "INTUNE_TENANT_ID": "your-tenant-id",
        "INTUNE_CLIENT_ID": "your-client-id",
        "INTUNE_CERTIFICATE_PATH": "/path/to/certificate.pem",
        "INTUNE_PRIVATE_KEY_PATH": "/path/to/private-key.pem",
        "INTUNE_CERTIFICATE_THUMBPRINT": "your-thumbprint"
      }
    }
  }
}
```

**Important**: Use absolute paths, not relative paths!

3. Save and restart Claude Desktop

## Step 9: Verify It Works

1. Open Claude Desktop
2. Start a new conversation
3. Try a command like: "List all devices in Intune"
4. Claude should now be able to interact with your Intune tenant!

## Common Issues

### "Authentication failed"
- Double-check all IDs and thumbprint are correct
- Verify the certificate hasn't expired
- Ensure admin consent was granted

### "Insufficient privileges"
- Verify all API permissions were added
- Make sure you clicked "Grant admin consent"
- Wait 5-10 minutes for permissions to propagate

### "Cannot find module"
- Run `npm install` in the project directory
- Run `npm run build` to compile TypeScript
- Verify the path in Claude Desktop config is absolute

### Certificate errors
- Verify certificate and private key files exist
- Check file permissions (private key should be readable)
- Ensure certificate uploaded to Azure AD matches local file

## Security Best Practices

1. **Secure your certificates**:
```bash
chmod 600 ~/intune-mcp-certs/private-key.pem
chmod 644 ~/intune-mcp-certs/certificate.pem
```

2. **Never commit certificates or .env files to git**
   - They're already in .gitignore

3. **Rotate certificates regularly**
   - Set a calendar reminder for 3 months from now
   - Generate new certificates before old ones expire

4. **Monitor usage**
   - Check Azure AD sign-in logs periodically
   - Review Intune audit logs for unexpected actions

## Next Steps

- Read the main [README.md](README.md) for detailed usage
- Try the example prompts
- Explore all available tools
- Set up monitoring and alerts

## Getting Help

If you encounter issues:
1. Check this guide's Common Issues section
2. Review the main README troubleshooting section
3. Check Azure AD and Intune audit logs
4. Open an issue on GitHub

---

Congratulations! Your Intune MCP Server is now set up and ready to use! 🎉
