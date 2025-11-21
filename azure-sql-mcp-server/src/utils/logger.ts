/**
 * Structured Logging Module
 * Uses Winston for comprehensive logging with file rotation
 */

import winston from 'winston';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Log levels
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3
};

// Log colors
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  debug: 'blue'
};

winston.addColors(colors);

// Create logs directory if it doesn't exist
const logsDir = process.env.LOG_FILE_PATH
  ? path.dirname(process.env.LOG_FILE_PATH)
  : path.join(process.cwd(), 'logs');

// Custom format for console output
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.colorize({ all: true }),
  winston.format.printf((info) => {
    const { timestamp, level, message, ...meta } = info;
    const metaStr = Object.keys(meta).length ? JSON.stringify(meta, null, 2) : '';
    return `${timestamp} [${level}]: ${message} ${metaStr}`;
  })
);

// Custom format for file output (JSON)
const fileFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Create transports
const transports: winston.transport[] = [
  // Console transport
  new winston.transports.Console({
    format: consoleFormat
  })
];

// Add file transports if LOG_FILE_PATH is set
if (process.env.LOG_FILE_PATH) {
  try {
    // Main log file
    transports.push(
      new winston.transports.File({
        filename: process.env.LOG_FILE_PATH,
        format: fileFormat,
        maxsize: parseInt(process.env.LOG_MAX_SIZE || '10485760'), // 10MB default
        maxFiles: parseInt(process.env.LOG_MAX_FILES || '7'),
        tailable: true
      })
    );

    // Error log file
    transports.push(
      new winston.transports.File({
        filename: path.join(path.dirname(process.env.LOG_FILE_PATH), 'error.log'),
        level: 'error',
        format: fileFormat,
        maxsize: parseInt(process.env.LOG_MAX_SIZE || '10485760'),
        maxFiles: parseInt(process.env.LOG_MAX_FILES || '7'),
        tailable: true
      })
    );
  } catch (error) {
    console.error('Failed to setup file logging:', error);
  }
}

// Create logger instance
export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  levels,
  transports,
  exitOnError: false
});

/**
 * Sanitize sensitive data from logs
 */
export function sanitizeLogData(data: any): any {
  if (!data || typeof data !== 'object') {
    return data;
  }

  const sensitiveKeys = [
    'password', 'token', 'secret', 'authorization', 'apikey', 'api_key',
    'connectionstring', 'connection_string', 'accesskey', 'access_key',
    'clientsecret', 'client_secret', 'certificate', 'privatekey', 'private_key'
  ];

  const sanitized = { ...data };

  for (const key in sanitized) {
    const lowerKey = key.toLowerCase();

    if (sensitiveKeys.some(sensitive => lowerKey.includes(sensitive))) {
      sanitized[key] = '***REDACTED***';
    } else if (typeof sanitized[key] === 'object' && sanitized[key] !== null) {
      sanitized[key] = sanitizeLogData(sanitized[key]);
    }
  }

  return sanitized;
}

/**
 * Log API call with timing
 */
export function logApiCall(
  operation: string,
  details: Record<string, any>,
  startTime: number
): void {
  const duration = Date.now() - startTime;
  logger.info(`API Call: ${operation}`, {
    operation,
    duration: `${duration}ms`,
    ...sanitizeLogData(details)
  });
}

/**
 * Log error with context
 */
export function logError(
  message: string,
  error: any,
  context?: Record<string, any>
): void {
  logger.error(message, {
    error: {
      message: error.message,
      stack: error.stack,
      code: error.code,
      statusCode: error.statusCode
    },
    ...sanitizeLogData(context || {})
  });
}

/**
 * Create a child logger with additional context
 */
export function createChildLogger(context: Record<string, any>): winston.Logger {
  return logger.child(sanitizeLogData(context));
}

/**
 * Performance monitoring helper
 */
export class PerformanceMonitor {
  private startTime: number;
  private operation: string;
  private context: Record<string, any>;

  constructor(operation: string, context: Record<string, any> = {}) {
    this.operation = operation;
    this.context = context;
    this.startTime = Date.now();

    logger.debug(`Starting: ${operation}`, sanitizeLogData(context));
  }

  complete(additionalContext?: Record<string, any>): void {
    const duration = Date.now() - this.startTime;
    logger.info(`Completed: ${this.operation}`, {
      duration: `${duration}ms`,
      ...sanitizeLogData(this.context),
      ...sanitizeLogData(additionalContext || {})
    });
  }

  fail(error: any, additionalContext?: Record<string, any>): void {
    const duration = Date.now() - this.startTime;
    logError(`Failed: ${this.operation}`, error, {
      duration: `${duration}ms`,
      ...this.context,
      ...additionalContext
    });
  }
}

export default logger;
