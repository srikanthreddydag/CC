import * as msal from '@azure/msal-node';
import { readFileSync } from 'fs';
import { config } from './config.js';

/**
 * Authenticates to Microsoft Graph API using certificate-based authentication
 */
export class IntuneAuthenticator {
  private msalClient: msal.ConfidentialClientApplication;
  private tokenCache: { token: string; expiresAt: number } | null = null;

  constructor() {
    // Read certificate and private key
    const certificate = readFileSync(config.certificatePath, 'utf8');
    const privateKey = readFileSync(config.privateKeyPath, 'utf8');

    // Configure MSAL with certificate credentials
    const msalConfig: msal.Configuration = {
      auth: {
        clientId: config.clientId,
        authority: `https://login.microsoftonline.com/${config.tenantId}`,
        clientCertificate: {
          thumbprint: config.certificateThumbprint,
          privateKey: privateKey,
          x5c: certificate,
        },
      },
    };

    this.msalClient = new msal.ConfidentialClientApplication(msalConfig);
  }

  /**
   * Gets an access token for Microsoft Graph API
   * Uses cached token if still valid
   */
  async getAccessToken(): Promise<string> {
    // Check if cached token is still valid (with 5 minute buffer)
    if (this.tokenCache && this.tokenCache.expiresAt > Date.now() + 300000) {
      return this.tokenCache.token;
    }

    try {
      const tokenRequest = {
        scopes: ['https://graph.microsoft.com/.default'],
      };

      const response = await this.msalClient.acquireTokenByClientCredential(tokenRequest);

      if (!response || !response.accessToken) {
        throw new Error('Failed to acquire access token');
      }

      // Cache the token
      this.tokenCache = {
        token: response.accessToken,
        expiresAt: response.expiresOn?.getTime() || Date.now() + 3600000,
      };

      return response.accessToken;
    } catch (error) {
      throw new Error(`Authentication failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Validates that authentication is properly configured
   */
  async validate(): Promise<boolean> {
    try {
      await this.getAccessToken();
      return true;
    } catch (error) {
      console.error('Authentication validation failed:', error);
      return false;
    }
  }
}
