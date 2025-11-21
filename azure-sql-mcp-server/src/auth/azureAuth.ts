/**
 * Azure Authentication Module
 * Supports multiple authentication methods:
 * - Service Principal with Certificate (Production)
 * - Managed Identity (Azure VM deployment)
 * - Device Code Flow (Development/Testing)
 */

import {
  ClientCertificateCredential,
  DeviceCodeCredential,
  ManagedIdentityCredential,
  TokenCredential,
  AzureAuthorityHosts
} from '@azure/identity';
import { logger } from '../utils/logger.js';
import { AzureEnvironmentConfig } from './multiCloud.js';

export interface AuthConfig {
  tenantId?: string;
  clientId?: string;
  certificatePath?: string;
  useManagedIdentity?: boolean;
  useDeviceCode?: boolean;
  environment?: string;
}

export class AzureAuthenticator {
  private credential: TokenCredential | null = null;
  private config: AuthConfig;
  private environmentConfig: AzureEnvironmentConfig;

  constructor(config: AuthConfig, environmentConfig: AzureEnvironmentConfig) {
    this.config = config;
    this.environmentConfig = environmentConfig;
  }

  /**
   * Initialize authentication based on configuration
   */
  async initialize(): Promise<TokenCredential> {
    try {
      logger.info('Initializing Azure authentication', {
        useManagedIdentity: this.config.useManagedIdentity,
        useDeviceCode: this.config.useDeviceCode,
        hasCertificate: !!this.config.certificatePath,
        environment: this.config.environment
      });

      // Method 1: Managed Identity (highest priority for production on Azure VMs)
      if (this.config.useManagedIdentity) {
        this.credential = await this.initializeManagedIdentity();
        logger.info('Successfully initialized Managed Identity authentication');
        return this.credential;
      }

      // Method 2: Service Principal with Certificate (recommended for production)
      if (this.config.certificatePath && this.config.clientId && this.config.tenantId) {
        this.credential = await this.initializeCertificateAuth();
        logger.info('Successfully initialized Certificate authentication');
        return this.credential;
      }

      // Method 3: Device Code Flow (development/testing)
      if (this.config.useDeviceCode && this.config.clientId && this.config.tenantId) {
        this.credential = await this.initializeDeviceCodeAuth();
        logger.info('Successfully initialized Device Code authentication');
        return this.credential;
      }

      throw new Error(
        'No valid authentication method configured. Please provide either: ' +
        '1) USE_MANAGED_IDENTITY=true, ' +
        '2) AZURE_CLIENT_CERTIFICATE_PATH with AZURE_CLIENT_ID and AZURE_TENANT_ID, or ' +
        '3) USE_DEVICE_CODE_AUTH=true with AZURE_CLIENT_ID and AZURE_TENANT_ID'
      );
    } catch (error) {
      logger.error('Failed to initialize Azure authentication', { error });
      throw error;
    }
  }

  /**
   * Initialize Managed Identity authentication
   */
  private async initializeManagedIdentity(): Promise<ManagedIdentityCredential> {
    try {
      const credential = new ManagedIdentityCredential({
        clientId: this.config.clientId
      });

      // Test the credential
      await this.testCredential(credential);

      return credential;
    } catch (error) {
      logger.error('Failed to initialize Managed Identity', { error });
      throw new Error(
        `Managed Identity authentication failed. Ensure the VM has a managed identity assigned. Error: ${error}`
      );
    }
  }

  /**
   * Initialize Certificate-based authentication
   */
  private async initializeCertificateAuth(): Promise<ClientCertificateCredential> {
    if (!this.config.tenantId || !this.config.clientId || !this.config.certificatePath) {
      throw new Error('Certificate authentication requires tenantId, clientId, and certificatePath');
    }

    try {
      const credential = new ClientCertificateCredential(
        this.config.tenantId,
        this.config.clientId,
        this.config.certificatePath,
        {
          authorityHost: this.environmentConfig.authorityHost
        }
      );

      // Test the credential
      await this.testCredential(credential);

      return credential;
    } catch (error) {
      logger.error('Failed to initialize Certificate authentication', {
        error,
        certificatePath: this.config.certificatePath
      });
      throw new Error(
        `Certificate authentication failed. Verify certificate path and Azure AD app registration. Error: ${error}`
      );
    }
  }

  /**
   * Initialize Device Code authentication
   */
  private async initializeDeviceCodeAuth(): Promise<DeviceCodeCredential> {
    if (!this.config.tenantId || !this.config.clientId) {
      throw new Error('Device Code authentication requires tenantId and clientId');
    }

    try {
      const credential = new DeviceCodeCredential({
        tenantId: this.config.tenantId,
        clientId: this.config.clientId,
        authorityHost: this.environmentConfig.authorityHost,
        userPromptCallback: (info) => {
          logger.info('Device Code Authentication Required', {
            message: info.message,
            userCode: info.userCode,
            verificationUri: info.verificationUri
          });
          console.log('\n===========================================');
          console.log('AZURE DEVICE CODE AUTHENTICATION');
          console.log('===========================================');
          console.log(`\nTo sign in, use a web browser to open:`);
          console.log(`  ${info.verificationUri}`);
          console.log(`\nAnd enter the code:`);
          console.log(`  ${info.userCode}`);
          console.log('\n===========================================\n');
        }
      });

      // Test the credential (this will trigger the device code flow)
      await this.testCredential(credential);

      return credential;
    } catch (error) {
      logger.error('Failed to initialize Device Code authentication', { error });
      throw new Error(
        `Device Code authentication failed. Error: ${error}`
      );
    }
  }

  /**
   * Test a credential by requesting a token
   */
  private async testCredential(credential: TokenCredential): Promise<void> {
    try {
      const scope = `${this.environmentConfig.resourceManagerEndpoint}/.default`;
      const token = await credential.getToken(scope);

      if (!token || !token.token) {
        throw new Error('Failed to obtain access token');
      }

      logger.debug('Successfully obtained access token', {
        expiresOn: token.expiresOnTimestamp
      });
    } catch (error) {
      logger.error('Credential test failed', { error });
      throw error;
    }
  }

  /**
   * Get the initialized credential
   */
  getCredential(): TokenCredential {
    if (!this.credential) {
      throw new Error('Authentication not initialized. Call initialize() first.');
    }
    return this.credential;
  }

  /**
   * Validate authentication configuration
   */
  static validateConfig(config: AuthConfig): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (config.useManagedIdentity) {
      // Managed Identity is valid
      return { valid: true, errors: [] };
    }

    if (config.certificatePath) {
      if (!config.clientId) errors.push('AZURE_CLIENT_ID is required for certificate authentication');
      if (!config.tenantId) errors.push('AZURE_TENANT_ID is required for certificate authentication');
    } else if (config.useDeviceCode) {
      if (!config.clientId) errors.push('AZURE_CLIENT_ID is required for device code authentication');
      if (!config.tenantId) errors.push('AZURE_TENANT_ID is required for device code authentication');
    } else {
      errors.push('No authentication method configured');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}
