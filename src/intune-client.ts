import axios, { AxiosInstance } from 'axios';
import { IntuneAuthenticator } from './auth.js';

/**
 * Client for interacting with Microsoft Intune via Graph API
 */
export class IntuneClient {
  private authenticator: IntuneAuthenticator;
  private httpClient: AxiosInstance;
  private readonly baseUrl = 'https://graph.microsoft.com/v1.0';

  constructor(authenticator: IntuneAuthenticator) {
    this.authenticator = authenticator;
    this.httpClient = axios.create({
      baseURL: this.baseUrl,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Add request interceptor to attach auth token
    this.httpClient.interceptors.request.use(async (config) => {
      const token = await this.authenticator.getAccessToken();
      config.headers.Authorization = `Bearer ${token}`;
      return config;
    });
  }

  // ==================== Device Management ====================

  /**
   * Lists all managed devices
   */
  async listDevices(filter?: string, top?: number): Promise<any> {
    try {
      const params: any = {};
      if (filter) params.$filter = filter;
      if (top) params.$top = top;

      const response = await this.httpClient.get('/deviceManagement/managedDevices', { params });
      return response.data;
    } catch (error) {
      throw this.handleError('Failed to list devices', error);
    }
  }

  /**
   * Gets details for a specific device
   */
  async getDevice(deviceId: string): Promise<any> {
    try {
      const response = await this.httpClient.get(`/deviceManagement/managedDevices/${deviceId}`);
      return response.data;
    } catch (error) {
      throw this.handleError(`Failed to get device ${deviceId}`, error);
    }
  }

  /**
   * Syncs a device with Intune
   */
  async syncDevice(deviceId: string): Promise<any> {
    try {
      await this.httpClient.post(`/deviceManagement/managedDevices/${deviceId}/syncDevice`);
      return { success: true, message: 'Device sync initiated' };
    } catch (error) {
      throw this.handleError(`Failed to sync device ${deviceId}`, error);
    }
  }

  /**
   * Reboots a device
   */
  async rebootDevice(deviceId: string): Promise<any> {
    try {
      await this.httpClient.post(`/deviceManagement/managedDevices/${deviceId}/rebootNow`);
      return { success: true, message: 'Device reboot initiated' };
    } catch (error) {
      throw this.handleError(`Failed to reboot device ${deviceId}`, error);
    }
  }

  /**
   * Wipes a device (factory reset)
   */
  async wipeDevice(deviceId: string, keepEnrollmentData: boolean = false, keepUserData: boolean = false): Promise<any> {
    try {
      const body = {
        keepEnrollmentData,
        keepUserData,
      };
      await this.httpClient.post(`/deviceManagement/managedDevices/${deviceId}/wipe`, body);
      return { success: true, message: 'Device wipe initiated' };
    } catch (error) {
      throw this.handleError(`Failed to wipe device ${deviceId}`, error);
    }
  }

  /**
   * Remotely locks a device
   */
  async lockDevice(deviceId: string): Promise<any> {
    try {
      await this.httpClient.post(`/deviceManagement/managedDevices/${deviceId}/remoteLock`);
      return { success: true, message: 'Device lock initiated' };
    } catch (error) {
      throw this.handleError(`Failed to lock device ${deviceId}`, error);
    }
  }

  /**
   * Retires a device (removes company data)
   */
  async retireDevice(deviceId: string): Promise<any> {
    try {
      await this.httpClient.post(`/deviceManagement/managedDevices/${deviceId}/retire`);
      return { success: true, message: 'Device retire initiated' };
    } catch (error) {
      throw this.handleError(`Failed to retire device ${deviceId}`, error);
    }
  }

  /**
   * Deletes a device from Intune
   */
  async deleteDevice(deviceId: string): Promise<any> {
    try {
      await this.httpClient.delete(`/deviceManagement/managedDevices/${deviceId}`);
      return { success: true, message: 'Device deleted successfully' };
    } catch (error) {
      throw this.handleError(`Failed to delete device ${deviceId}`, error);
    }
  }

  // ==================== Application Management ====================

  /**
   * Lists all managed apps
   */
  async listApps(filter?: string, top?: number): Promise<any> {
    try {
      const params: any = {};
      if (filter) params.$filter = filter;
      if (top) params.$top = top;

      const response = await this.httpClient.get('/deviceAppManagement/mobileApps', { params });
      return response.data;
    } catch (error) {
      throw this.handleError('Failed to list apps', error);
    }
  }

  /**
   * Gets details for a specific app
   */
  async getApp(appId: string): Promise<any> {
    try {
      const response = await this.httpClient.get(`/deviceAppManagement/mobileApps/${appId}`);
      return response.data;
    } catch (error) {
      throw this.handleError(`Failed to get app ${appId}`, error);
    }
  }

  /**
   * Gets app assignments
   */
  async getAppAssignments(appId: string): Promise<any> {
    try {
      const response = await this.httpClient.get(`/deviceAppManagement/mobileApps/${appId}/assignments`);
      return response.data;
    } catch (error) {
      throw this.handleError(`Failed to get app assignments for ${appId}`, error);
    }
  }

  /**
   * Assigns an app to a group
   */
  async assignApp(appId: string, groupId: string, intent: 'required' | 'available' | 'uninstall'): Promise<any> {
    try {
      const body = {
        mobileAppAssignments: [
          {
            '@odata.type': '#microsoft.graph.mobileAppAssignment',
            intent: intent,
            target: {
              '@odata.type': '#microsoft.graph.groupAssignmentTarget',
              groupId: groupId,
            },
          },
        ],
      };
      await this.httpClient.post(`/deviceAppManagement/mobileApps/${appId}/assign`, body);
      return { success: true, message: 'App assignment created' };
    } catch (error) {
      throw this.handleError(`Failed to assign app ${appId}`, error);
    }
  }

  // ==================== Policy Management ====================

  /**
   * Lists device configuration policies
   */
  async listDeviceConfigurations(filter?: string, top?: number): Promise<any> {
    try {
      const params: any = {};
      if (filter) params.$filter = filter;
      if (top) params.$top = top;

      const response = await this.httpClient.get('/deviceManagement/deviceConfigurations', { params });
      return response.data;
    } catch (error) {
      throw this.handleError('Failed to list device configurations', error);
    }
  }

  /**
   * Gets a specific device configuration policy
   */
  async getDeviceConfiguration(configId: string): Promise<any> {
    try {
      const response = await this.httpClient.get(`/deviceManagement/deviceConfigurations/${configId}`);
      return response.data;
    } catch (error) {
      throw this.handleError(`Failed to get device configuration ${configId}`, error);
    }
  }

  /**
   * Lists device compliance policies
   */
  async listCompliancePolicies(filter?: string, top?: number): Promise<any> {
    try {
      const params: any = {};
      if (filter) params.$filter = filter;
      if (top) params.$top = top;

      const response = await this.httpClient.get('/deviceManagement/deviceCompliancePolicies', { params });
      return response.data;
    } catch (error) {
      throw this.handleError('Failed to list compliance policies', error);
    }
  }

  /**
   * Gets a specific compliance policy
   */
  async getCompliancePolicy(policyId: string): Promise<any> {
    try {
      const response = await this.httpClient.get(`/deviceManagement/deviceCompliancePolicies/${policyId}`);
      return response.data;
    } catch (error) {
      throw this.handleError(`Failed to get compliance policy ${policyId}`, error);
    }
  }

  /**
   * Gets device compliance status
   */
  async getDeviceComplianceStatus(deviceId: string): Promise<any> {
    try {
      const response = await this.httpClient.get(
        `/deviceManagement/managedDevices/${deviceId}/deviceCompliancePolicyStates`
      );
      return response.data;
    } catch (error) {
      throw this.handleError(`Failed to get compliance status for device ${deviceId}`, error);
    }
  }

  // ==================== User Management ====================

  /**
   * Lists users
   */
  async listUsers(filter?: string, top?: number): Promise<any> {
    try {
      const params: any = {};
      if (filter) params.$filter = filter;
      if (top) params.$top = top;

      const response = await this.httpClient.get('/users', { params });
      return response.data;
    } catch (error) {
      throw this.handleError('Failed to list users', error);
    }
  }

  /**
   * Gets a specific user
   */
  async getUser(userId: string): Promise<any> {
    try {
      const response = await this.httpClient.get(`/users/${userId}`);
      return response.data;
    } catch (error) {
      throw this.handleError(`Failed to get user ${userId}`, error);
    }
  }

  /**
   * Gets devices owned by a user
   */
  async getUserDevices(userId: string): Promise<any> {
    try {
      const response = await this.httpClient.get(`/users/${userId}/ownedDevices`);
      return response.data;
    } catch (error) {
      throw this.handleError(`Failed to get devices for user ${userId}`, error);
    }
  }

  /**
   * Gets managed devices for a user
   */
  async getUserManagedDevices(userId: string): Promise<any> {
    try {
      const response = await this.httpClient.get(`/users/${userId}/managedDevices`);
      return response.data;
    } catch (error) {
      throw this.handleError(`Failed to get managed devices for user ${userId}`, error);
    }
  }

  // ==================== Group Management ====================

  /**
   * Lists groups
   */
  async listGroups(filter?: string, top?: number): Promise<any> {
    try {
      const params: any = {};
      if (filter) params.$filter = filter;
      if (top) params.$top = top;

      const response = await this.httpClient.get('/groups', { params });
      return response.data;
    } catch (error) {
      throw this.handleError('Failed to list groups', error);
    }
  }

  /**
   * Gets a specific group
   */
  async getGroup(groupId: string): Promise<any> {
    try {
      const response = await this.httpClient.get(`/groups/${groupId}`);
      return response.data;
    } catch (error) {
      throw this.handleError(`Failed to get group ${groupId}`, error);
    }
  }

  /**
   * Gets members of a group
   */
  async getGroupMembers(groupId: string): Promise<any> {
    try {
      const response = await this.httpClient.get(`/groups/${groupId}/members`);
      return response.data;
    } catch (error) {
      throw this.handleError(`Failed to get members for group ${groupId}`, error);
    }
  }

  /**
   * Adds a member to a group
   */
  async addGroupMember(groupId: string, userId: string): Promise<any> {
    try {
      const body = {
        '@odata.id': `${this.baseUrl}/directoryObjects/${userId}`,
      };
      await this.httpClient.post(`/groups/${groupId}/members/$ref`, body);
      return { success: true, message: 'Member added to group' };
    } catch (error) {
      throw this.handleError(`Failed to add member to group ${groupId}`, error);
    }
  }

  /**
   * Removes a member from a group
   */
  async removeGroupMember(groupId: string, userId: string): Promise<any> {
    try {
      await this.httpClient.delete(`/groups/${groupId}/members/${userId}/$ref`);
      return { success: true, message: 'Member removed from group' };
    } catch (error) {
      throw this.handleError(`Failed to remove member from group ${groupId}`, error);
    }
  }

  // ==================== Reporting ====================

  /**
   * Gets device compliance report
   */
  async getComplianceReport(): Promise<any> {
    try {
      const response = await this.httpClient.get('/deviceManagement/reports/deviceComplianceReport');
      return response.data;
    } catch (error) {
      throw this.handleError('Failed to get compliance report', error);
    }
  }

  /**
   * Gets device enrollment report
   */
  async getEnrollmentReport(): Promise<any> {
    try {
      const response = await this.httpClient.get('/deviceManagement/reports/deviceEnrollmentReport');
      return response.data;
    } catch (error) {
      throw this.handleError('Failed to get enrollment report', error);
    }
  }

  // ==================== Error Handling ====================

  private handleError(message: string, error: any): Error {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const data = error.response?.data;
      const errorMessage = data?.error?.message || error.message;
      return new Error(`${message}: ${status} - ${errorMessage}`);
    }
    return new Error(`${message}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
