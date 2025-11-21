/**
 * Comprehensive Error Handling Module
 * Handles Azure-specific errors and provides user-friendly messages
 */

import { RestError } from '@azure/core-rest-pipeline';
import { logger, logError } from './logger.js';

export interface ErrorDetails {
  code: string;
  message: string;
  details?: any;
  statusCode?: number;
  requestId?: string;
  timestamp: string;
  userMessage: string;
  suggestions?: string[];
  isRetryable: boolean;
}

export class AzureError extends Error {
  code: string;
  statusCode?: number;
  details?: any;
  requestId?: string;
  isRetryable: boolean;

  constructor(
    message: string,
    code: string = 'UNKNOWN_ERROR',
    statusCode?: number,
    details?: any,
    isRetryable: boolean = false
  ) {
    super(message);
    this.name = 'AzureError';
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    this.isRetryable = isRetryable;
  }
}

/**
 * Parse and enrich Azure SDK errors
 */
export function parseAzureError(error: any): ErrorDetails {
  const timestamp = new Date().toISOString();

  // Handle Azure SDK RestError
  if (error instanceof RestError) {
    const statusCode = error.statusCode || 500;
    const code = error.code || `HTTP_${statusCode}`;
    const requestId = error.request?.requestId;

    return {
      code,
      message: error.message,
      statusCode,
      requestId,
      timestamp,
      userMessage: getUserFriendlyMessage(statusCode, error.message),
      suggestions: getSuggestions(statusCode, code, error.message),
      isRetryable: isRetryableError(statusCode, code),
      details: {
        name: error.name,
        body: error.response?.bodyAsText
      }
    };
  }

  // Handle standard Error
  if (error instanceof Error) {
    return {
      code: error.name || 'ERROR',
      message: error.message,
      timestamp,
      userMessage: error.message,
      suggestions: [],
      isRetryable: false,
      details: {
        stack: error.stack
      }
    };
  }

  // Handle unknown error type
  return {
    code: 'UNKNOWN_ERROR',
    message: String(error),
    timestamp,
    userMessage: 'An unexpected error occurred',
    suggestions: ['Check logs for more details', 'Verify Azure credentials'],
    isRetryable: false
  };
}

/**
 * Determine if an error is retryable
 */
export function isRetryableError(statusCode?: number, code?: string): boolean {
  // Network and transient errors are retryable
  const retryableStatusCodes = [408, 429, 500, 502, 503, 504];
  const retryableCodes = [
    'ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND',
    'RequestTimeout', 'ServiceUnavailable', 'TooManyRequests'
  ];

  if (statusCode && retryableStatusCodes.includes(statusCode)) {
    return true;
  }

  if (code && retryableCodes.includes(code)) {
    return true;
  }

  return false;
}

/**
 * Get user-friendly error message based on status code
 */
function getUserFriendlyMessage(statusCode: number, originalMessage: string): string {
  const messages: Record<number, string> = {
    400: 'Invalid request. Please check your parameters.',
    401: 'Authentication failed. Please verify your Azure credentials.',
    403: 'Access denied. Your account lacks the required permissions.',
    404: 'The requested Azure resource was not found.',
    408: 'Request timed out. The operation took too long to complete.',
    409: 'Conflict detected. The resource may be in an incompatible state.',
    429: 'Too many requests. Please wait before retrying.',
    500: 'Azure service encountered an internal error.',
    502: 'Bad gateway. Azure service is temporarily unavailable.',
    503: 'Service unavailable. Azure is experiencing issues.',
    504: 'Gateway timeout. The Azure service did not respond in time.'
  };

  return messages[statusCode] || originalMessage || 'An error occurred with the Azure service.';
}

/**
 * Get helpful suggestions based on error
 */
function getSuggestions(statusCode: number, code: string, message: string): string[] {
  const suggestions: string[] = [];

  switch (statusCode) {
    case 401:
      suggestions.push('Verify AZURE_TENANT_ID, AZURE_CLIENT_ID, and certificate path');
      suggestions.push('Ensure the service principal or managed identity is properly configured');
      suggestions.push('Check if the authentication token has expired');
      break;

    case 403:
      suggestions.push('Verify the identity has the required Azure RBAC roles');
      suggestions.push('Common required roles: SQL DB Contributor, Virtual Machine Contributor, Reader');
      suggestions.push('Check if the resource is protected by Azure Policy');
      break;

    case 404:
      suggestions.push('Verify the subscription ID, resource group, and resource name');
      suggestions.push('Ensure the resource exists in the specified region');
      suggestions.push('Check if the resource was recently deleted');
      break;

    case 429:
      suggestions.push('Implement exponential backoff in your requests');
      suggestions.push('Reduce the frequency of API calls');
      suggestions.push('Consider using Azure Resource Graph for bulk queries');
      break;

    case 500:
    case 502:
    case 503:
    case 504:
      suggestions.push('Retry the operation after a short delay');
      suggestions.push('Check Azure Service Health for known issues');
      suggestions.push('Try an alternative Azure region if possible');
      break;
  }

  // Add code-specific suggestions
  if (code.includes('NetworkError') || code.includes('ECONNREFUSED')) {
    suggestions.push('Check your network connectivity');
    suggestions.push('Verify firewall rules and NSG settings');
    suggestions.push('Ensure DNS resolution is working properly');
  }

  if (message.toLowerCase().includes('subscription')) {
    suggestions.push('Verify AZURE_SUBSCRIPTION_ID is correct');
    suggestions.push('Ensure the subscription is active and not disabled');
  }

  if (message.toLowerCase().includes('quota') || message.toLowerCase().includes('limit')) {
    suggestions.push('Check your Azure subscription quotas and limits');
    suggestions.push('Request a quota increase if needed');
  }

  return suggestions;
}

/**
 * Retry logic with exponential backoff
 */
export async function retryWithBackoff<T>(
  operation: () => Promise<T>,
  operationName: string,
  maxRetries: number = 3,
  initialDelayMs: number = 1000,
  maxDelayMs: number = 30000
): Promise<T> {
  let lastError: any;
  let delay = initialDelayMs;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      logger.debug(`Attempt ${attempt + 1}/${maxRetries + 1} for ${operationName}`);
      return await operation();
    } catch (error) {
      lastError = error;
      const errorDetails = parseAzureError(error);

      if (!errorDetails.isRetryable || attempt === maxRetries) {
        logError(`Failed ${operationName} after ${attempt + 1} attempts`, error);
        throw error;
      }

      logger.warn(`Retrying ${operationName} after error`, {
        attempt: attempt + 1,
        delay: `${delay}ms`,
        error: errorDetails.message
      });

      await new Promise(resolve => setTimeout(resolve, delay));
      delay = Math.min(delay * 2, maxDelayMs); // Exponential backoff
    }
  }

  throw lastError;
}

/**
 * Handle and format error for MCP response
 */
export function formatErrorForMCP(error: any): {
  content: Array<{ type: string; text: string }>;
  isError: true;
} {
  const errorDetails = parseAzureError(error);

  let errorText = `❌ Error: ${errorDetails.userMessage}\n\n`;
  errorText += `**Error Code**: ${errorDetails.code}\n`;

  if (errorDetails.statusCode) {
    errorText += `**Status Code**: ${errorDetails.statusCode}\n`;
  }

  if (errorDetails.requestId) {
    errorText += `**Request ID**: ${errorDetails.requestId}\n`;
  }

  if (errorDetails.suggestions && errorDetails.suggestions.length > 0) {
    errorText += `\n**Suggestions**:\n`;
    errorDetails.suggestions.forEach(suggestion => {
      errorText += `  • ${suggestion}\n`;
    });
  }

  errorText += `\n**Timestamp**: ${errorDetails.timestamp}\n`;

  // Log the full error
  logError('MCP tool error', error, errorDetails);

  return {
    content: [{
      type: 'text',
      text: errorText
    }],
    isError: true
  };
}

/**
 * Validate required parameters
 */
export function validateRequiredParams(
  params: Record<string, any>,
  required: string[]
): void {
  const missing = required.filter(param => {
    const value = params[param];
    return value === undefined || value === null || value === '';
  });

  if (missing.length > 0) {
    throw new AzureError(
      `Missing required parameters: ${missing.join(', ')}`,
      'MISSING_PARAMETERS',
      400
    );
  }
}

/**
 * Sanitize error for logging (remove sensitive info)
 */
export function sanitizeError(error: any): any {
  if (!error) return error;

  const sanitized = { ...error };

  // Remove sensitive headers
  if (sanitized.request?.headers) {
    delete sanitized.request.headers.authorization;
    delete sanitized.request.headers.Authorization;
  }

  // Remove sensitive query parameters
  if (sanitized.request?.url) {
    try {
      const url = new URL(sanitized.request.url);
      url.searchParams.delete('sig');
      url.searchParams.delete('token');
      sanitized.request.url = url.toString();
    } catch {
      // Invalid URL, keep as is
    }
  }

  return sanitized;
}

export default {
  parseAzureError,
  isRetryableError,
  retryWithBackoff,
  formatErrorForMCP,
  validateRequiredParams,
  sanitizeError,
  AzureError
};
