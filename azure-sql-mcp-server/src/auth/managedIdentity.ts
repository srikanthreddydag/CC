/**
 * Managed Identity Helper Module
 * Utilities for working with Azure Managed Identities
 */

import { ManagedIdentityCredential } from '@azure/identity';
import { logger } from '../utils/logger.js';

export interface ManagedIdentityInfo {
  available: boolean;
  type?: 'SystemAssigned' | 'UserAssigned';
  clientId?: string;
  principalId?: string;
}

export class ManagedIdentityHelper {
  /**
   * Check if running in an environment with Managed Identity
   */
  static async checkAvailability(): Promise<ManagedIdentityInfo> {
    try {
      // Check for common Managed Identity environment variables
      const msiEndpoint = process.env.MSI_ENDPOINT || process.env.IDENTITY_ENDPOINT;
      const msiSecret = process.env.MSI_SECRET || process.env.IDENTITY_HEADER;

      if (!msiEndpoint || !msiSecret) {
        logger.debug('Managed Identity environment variables not found');
        return { available: false };
      }

      // Try to get a token to verify Managed Identity is working
      const credential = new ManagedIdentityCredential();
      const token = await credential.getToken('https://management.azure.com/.default');

      if (token && token.token) {
        logger.info('Managed Identity is available and working');

        // Parse token to get identity info (basic JWT parsing)
        const identityInfo = this.parseIdentityFromToken(token.token);

        return {
          available: true,
          type: process.env.IDENTITY_ENDPOINT ? 'SystemAssigned' : 'SystemAssigned',
          ...identityInfo
        };
      }

      return { available: false };
    } catch (error) {
      logger.debug('Managed Identity not available', { error });
      return { available: false };
    }
  }

  /**
   * Parse basic identity information from JWT token
   */
  private static parseIdentityFromToken(token: string): { clientId?: string; principalId?: string } {
    try {
      // JWT tokens have three parts separated by dots
      const parts = token.split('.');
      if (parts.length !== 3) {
        return {};
      }

      // Decode the payload (second part)
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString());

      return {
        clientId: payload.appid || payload.azp,
        principalId: payload.oid || payload.sub
      };
    } catch (error) {
      logger.debug('Failed to parse token', { error });
      return {};
    }
  }

  /**
   * Get the VM metadata (when running on Azure VM)
   */
  static async getVMMetadata(): Promise<any> {
    try {
      const metadataEndpoint = 'http://169.254.169.254/metadata/instance?api-version=2021-02-01';

      // Note: In a real implementation, you would use node-fetch or axios here
      // For now, we'll return a placeholder
      logger.debug('VM metadata retrieval would query:', metadataEndpoint);

      return {
        compute: {
          vmId: process.env.VM_ID || 'unknown',
          name: process.env.VM_NAME || 'unknown',
          resourceGroupName: process.env.RESOURCE_GROUP || 'unknown',
          subscriptionId: process.env.AZURE_SUBSCRIPTION_ID || 'unknown'
        }
      };
    } catch (error) {
      logger.warn('Failed to retrieve VM metadata', { error });
      return null;
    }
  }

  /**
   * Create a Managed Identity credential with optional client ID
   */
  static createCredential(clientId?: string): ManagedIdentityCredential {
    return new ManagedIdentityCredential({
      clientId: clientId
    });
  }

  /**
   * Validate that Managed Identity has required permissions
   */
  static async validatePermissions(
    credential: ManagedIdentityCredential,
    requiredScopes: string[]
  ): Promise<{ valid: boolean; missingScopes: string[] }> {
    const missingScopes: string[] = [];

    for (const scope of requiredScopes) {
      try {
        const token = await credential.getToken(scope);
        if (!token || !token.token) {
          missingScopes.push(scope);
        }
      } catch (error) {
        logger.warn(`Failed to get token for scope: ${scope}`, { error });
        missingScopes.push(scope);
      }
    }

    return {
      valid: missingScopes.length === 0,
      missingScopes
    };
  }

  /**
   * Get help text for setting up Managed Identity
   */
  static getSetupHelp(): string {
    return `
To use Managed Identity authentication:

1. Ensure your VM has a managed identity assigned:
   - System-assigned: Enable in VM settings
   - User-assigned: Create and assign a user-assigned identity

2. Grant the identity appropriate permissions:
   az role assignment create \\
     --assignee <principal-id> \\
     --role "SQL DB Contributor" \\
     --scope /subscriptions/<subscription-id>

   az role assignment create \\
     --assignee <principal-id> \\
     --role "Virtual Machine Contributor" \\
     --scope /subscriptions/<subscription-id>

3. Set environment variable:
   USE_MANAGED_IDENTITY=true

4. Restart the MCP server

For more information, see: docs/SETUP.md
    `.trim();
  }
}
