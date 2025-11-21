/**
 * Multi-Cloud Support Module
 * Handles different Azure environments (Commercial, China, Government)
 */

import { AzureAuthorityHosts } from '@azure/identity';
import { logger } from '../utils/logger.js';

export interface AzureEnvironmentConfig {
  name: string;
  resourceManagerEndpoint: string;
  authorityHost: string;
  activeDirectoryResourceId: string;
  sqlManagementEndpoint: string;
  storageEndpointSuffix: string;
  keyVaultDnsSuffix: string;
  galleryEndpoint?: string;
  regions: string[];
}

/**
 * Azure Cloud Environment configurations
 */
export const AzureEnvironments: Record<string, AzureEnvironmentConfig> = {
  AzureCloud: {
    name: 'AzureCloud',
    resourceManagerEndpoint: 'https://management.azure.com',
    authorityHost: AzureAuthorityHosts.AzurePublicCloud,
    activeDirectoryResourceId: 'https://management.core.windows.net/',
    sqlManagementEndpoint: 'https://management.azure.com',
    storageEndpointSuffix: 'core.windows.net',
    keyVaultDnsSuffix: 'vault.azure.net',
    galleryEndpoint: 'https://gallery.azure.com',
    regions: [
      'eastus', 'eastus2', 'westus', 'westus2', 'westus3', 'centralus',
      'northcentralus', 'southcentralus', 'westcentralus',
      'northeurope', 'westeurope', 'uksouth', 'ukwest',
      'southeastasia', 'eastasia', 'japaneast', 'japanwest',
      'australiaeast', 'australiasoutheast', 'australiacentral',
      'canadacentral', 'canadaeast', 'francecentral', 'francesouth',
      'germanywestcentral', 'switzerlandnorth', 'norwayeast',
      'brazilsouth', 'southafricanorth', 'uaenorth', 'centralindia',
      'southindia', 'westindia', 'koreacentral', 'koreasouth'
    ]
  },

  AzureChinaCloud: {
    name: 'AzureChinaCloud',
    resourceManagerEndpoint: 'https://management.chinacloudapi.cn',
    authorityHost: AzureAuthorityHosts.AzureChina,
    activeDirectoryResourceId: 'https://management.core.chinacloudapi.cn/',
    sqlManagementEndpoint: 'https://management.chinacloudapi.cn',
    storageEndpointSuffix: 'core.chinacloudapi.cn',
    keyVaultDnsSuffix: 'vault.azure.cn',
    galleryEndpoint: 'https://gallery.chinacloudapi.cn',
    regions: [
      'chinaeast', 'chinaeast2', 'chinaeast3',
      'chinanorth', 'chinanorth2', 'chinanorth3'
    ]
  },

  AzureUSGovernment: {
    name: 'AzureUSGovernment',
    resourceManagerEndpoint: 'https://management.usgovcloudapi.net',
    authorityHost: AzureAuthorityHosts.AzureGovernment,
    activeDirectoryResourceId: 'https://management.core.usgovcloudapi.net/',
    sqlManagementEndpoint: 'https://management.usgovcloudapi.net',
    storageEndpointSuffix: 'core.usgovcloudapi.net',
    keyVaultDnsSuffix: 'vault.usgovcloudapi.net',
    galleryEndpoint: 'https://gallery.usgovcloudapi.net',
    regions: [
      'usgovvirginia', 'usgovtexas', 'usgovarizona',
      'usdodeast', 'usdodcentral'
    ]
  }
};

export class MultiCloudManager {
  private environment: AzureEnvironmentConfig;

  constructor(environmentName: string = 'AzureCloud') {
    this.environment = this.getEnvironmentConfig(environmentName);
    logger.info('Multi-cloud manager initialized', {
      environment: this.environment.name,
      regionsCount: this.environment.regions.length
    });
  }

  /**
   * Get environment configuration
   */
  getEnvironmentConfig(environmentName: string): AzureEnvironmentConfig {
    const config = AzureEnvironments[environmentName];

    if (!config) {
      logger.warn(`Unknown environment: ${environmentName}, defaulting to AzureCloud`);
      return AzureEnvironments.AzureCloud;
    }

    return config;
  }

  /**
   * Get current environment
   */
  getCurrentEnvironment(): AzureEnvironmentConfig {
    return this.environment;
  }

  /**
   * Check if a region is valid for the current environment
   */
  isValidRegion(region: string): boolean {
    return this.environment.regions.includes(region.toLowerCase());
  }

  /**
   * Get all available regions for current environment
   */
  getAvailableRegions(): string[] {
    return this.environment.regions;
  }

  /**
   * Get resource manager endpoint with path
   */
  getResourceManagerUrl(path: string): string {
    const baseUrl = this.environment.resourceManagerEndpoint;
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${baseUrl}${cleanPath}`;
  }

  /**
   * Get storage account endpoint
   */
  getStorageEndpoint(accountName: string, service: 'blob' | 'file' | 'queue' | 'table'): string {
    return `https://${accountName}.${service}.${this.environment.storageEndpointSuffix}`;
  }

  /**
   * Get Key Vault endpoint
   */
  getKeyVaultEndpoint(vaultName: string): string {
    return `https://${vaultName}.${this.environment.keyVaultDnsSuffix}`;
  }

  /**
   * Validate environment configuration
   */
  validateEnvironment(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!this.environment.resourceManagerEndpoint) {
      errors.push('Resource Manager endpoint not configured');
    }

    if (!this.environment.authorityHost) {
      errors.push('Authority host not configured');
    }

    if (!this.environment.regions || this.environment.regions.length === 0) {
      errors.push('No regions configured for environment');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Get environment-specific API version for Azure Resource Manager
   */
  getApiVersion(resourceType: string): string {
    const apiVersions: Record<string, string> = {
      'compute': '2023-03-01',
      'network': '2023-04-01',
      'storage': '2023-01-01',
      'sql': '2021-11-01',
      'monitor': '2023-01-01',
      'automation': '2023-11-01',
      'recoveryservices': '2023-04-01',
      'resources': '2021-04-01',
      'costmanagement': '2023-03-01'
    };

    return apiVersions[resourceType.toLowerCase()] || '2021-04-01';
  }

  /**
   * Translate region names between clouds (e.g., eastus -> chinaeast)
   */
  translateRegion(region: string, targetEnvironment: string): string | null {
    // Simple mapping for common translations
    const regionMappings: Record<string, Record<string, string>> = {
      'AzureChinaCloud': {
        'eastus': 'chinaeast',
        'eastus2': 'chinaeast2',
        'westus': 'chinanorth',
        'westus2': 'chinanorth2'
      },
      'AzureCloud': {
        'chinaeast': 'eastus',
        'chinaeast2': 'eastus2',
        'chinanorth': 'westus',
        'chinanorth2': 'westus2'
      }
    };

    const mapping = regionMappings[targetEnvironment];
    if (mapping && mapping[region.toLowerCase()]) {
      return mapping[region.toLowerCase()];
    }

    logger.warn(`No region mapping found for ${region} in ${targetEnvironment}`);
    return null;
  }

  /**
   * Get help text for multi-cloud configuration
   */
  static getSetupHelp(environmentName: string): string {
    const config = AzureEnvironments[environmentName];

    if (!config) {
      return 'Unknown environment. Supported: AzureCloud, AzureChinaCloud, AzureUSGovernment';
    }

    return `
Azure Environment: ${config.name}

Configuration:
- Resource Manager: ${config.resourceManagerEndpoint}
- Authority Host: ${config.authorityHost}
- Storage Suffix: ${config.storageEndpointSuffix}
- Key Vault Suffix: ${config.keyVaultDnsSuffix}

Available Regions: ${config.regions.length}
${config.regions.slice(0, 10).join(', ')}${config.regions.length > 10 ? '...' : ''}

To use this environment, set:
AZURE_ENVIRONMENT=${config.name}
    `.trim();
  }
}
