/**
 * Windows Event Log Parser
 * Parses and categorizes Windows Event Logs from Azure VMs
 */

import { logger } from './logger.js';

export interface ParsedWindowsEvent {
  timestamp: string;
  eventId: number;
  level: 'Critical' | 'Error' | 'Warning' | 'Information' | 'Verbose';
  source: string;
  message: string;
  category?: string;
  keywords?: string[];
  computerName?: string;
  userId?: string;
}

export interface EventLogSummary {
  totalEvents: number;
  criticalCount: number;
  errorCount: number;
  warningCount: number;
  categories: Record<string, number>;
  topEventIds: Array<{ eventId: number; count: number; description: string }>;
  patterns: string[];
}

/**
 * Well-known Windows Event IDs and their meanings
 */
export const WELL_KNOWN_EVENT_IDS: Record<number, { description: string; category: string; severity: string }> = {
  // System Events
  6005: { description: 'Event Log service started', category: 'System', severity: 'Information' },
  6006: { description: 'Event Log service stopped', category: 'System', severity: 'Warning' },
  6008: { description: 'Unexpected system shutdown', category: 'System', severity: 'Error' },
  6009: { description: 'System started', category: 'System', severity: 'Information' },
  1074: { description: 'System shutdown initiated', category: 'System', severity: 'Information' },
  1076: { description: 'System shutdown reason', category: 'System', severity: 'Information' },

  // Disk Events
  7: { description: 'Bad block on disk', category: 'Disk', severity: 'Critical' },
  9: { description: 'Bad block on disk', category: 'Disk', severity: 'Critical' },
  11: { description: 'Disk controller error', category: 'Disk', severity: 'Error' },
  15: { description: 'Disk not ready', category: 'Disk', severity: 'Warning' },
  51: { description: 'Page fault in nonpaged pool', category: 'Disk', severity: 'Warning' },
  153: { description: 'Disk timeout', category: 'Disk', severity: 'Warning' },

  // Service Events
  7000: { description: 'Service failed to start', category: 'Services', severity: 'Error' },
  7001: { description: 'Service depends on failed service', category: 'Services', severity: 'Error' },
  7009: { description: 'Service timeout starting', category: 'Services', severity: 'Error' },
  7011: { description: 'Service timeout waiting for transaction', category: 'Services', severity: 'Error' },
  7022: { description: 'Service hung on starting', category: 'Services', severity: 'Error' },
  7023: { description: 'Service terminated with error', category: 'Services', severity: 'Error' },
  7024: { description: 'Service terminated unexpectedly', category: 'Services', severity: 'Error' },
  7026: { description: 'Boot-start or system-start driver failed', category: 'Services', severity: 'Error' },
  7031: { description: 'Service terminated unexpectedly', category: 'Services', severity: 'Error' },
  7034: { description: 'Service crashed', category: 'Services', severity: 'Error' },

  // Cluster Events
  1069: { description: 'Cluster resource failed', category: 'Clustering', severity: 'Error' },
  1205: { description: 'Cluster node evicted', category: 'Clustering', severity: 'Critical' },
  1230: { description: 'Cluster network interface failed', category: 'Clustering', severity: 'Error' },
  1177: { description: 'Quorum lost', category: 'Clustering', severity: 'Critical' },

  // SQL Server Events (from Application log)
  17120: { description: 'SQL Server could not spawn FRunCommunicationsManager thread', category: 'SQL Server', severity: 'Error' },
  17053: { description: 'SQL Server error log reinitialized', category: 'SQL Server', severity: 'Information' },
  17061: { description: 'SQL Server operating system error', category: 'SQL Server', severity: 'Error' },
  17065: { description: 'SQL Server initialization failed', category: 'SQL Server', severity: 'Critical' },
  17066: { description: 'SQL Server Assertion', category: 'SQL Server', severity: 'Critical' },
  17067: { description: 'SQL Server internal error', category: 'SQL Server', severity: 'Error' },
  17113: { description: 'SQL Server could not start', category: 'SQL Server', severity: 'Critical' },
  17300: { description: 'SQL Server failed to initialize VIA', category: 'SQL Server', severity: 'Error' },
  18456: { description: 'Login failed for user', category: 'SQL Server', severity: 'Warning' },
  18460: { description: 'Login failed for user from untrusted domain', category: 'SQL Server', severity: 'Warning' },

  // Always On AG Events
  1480: { description: 'AG replica role change', category: 'Always On', severity: 'Information' },
  1481: { description: 'AG database synchronized', category: 'Always On', severity: 'Information' },
  35264: { description: 'AG failed over', category: 'Always On', severity: 'Warning' },
  35265: { description: 'AG replica connection state changed', category: 'Always On', severity: 'Information' },
  35266: { description: 'AG synchronization health changed', category: 'Always On', severity: 'Warning' },
  35267: { description: 'AG database synchronization health changed', category: 'Always On', severity: 'Warning' },
  35268: { description: 'AG database suspended', category: 'Always On', severity: 'Warning' },
  41142: { description: 'AG automatically failed over', category: 'Always On', severity: 'Critical' },
  41144: { description: 'AG cannot accept connections', category: 'Always On', severity: 'Error' },

  // Security Events
  4624: { description: 'Account successfully logged on', category: 'Security', severity: 'Information' },
  4625: { description: 'Account failed to log on', category: 'Security', severity: 'Warning' },
  4634: { description: 'Account logged off', category: 'Security', severity: 'Information' },
  4648: { description: 'Logon using explicit credentials', category: 'Security', severity: 'Information' },
  4719: { description: 'System audit policy changed', category: 'Security', severity: 'Warning' },
  4720: { description: 'User account created', category: 'Security', severity: 'Information' },
  4722: { description: 'User account enabled', category: 'Security', severity: 'Information' },
  4723: { description: 'User attempted to change password', category: 'Security', severity: 'Information' },
  4724: { description: 'User attempted to reset password', category: 'Security', severity: 'Information' },
  4725: { description: 'User account disabled', category: 'Security', severity: 'Information' },
  4726: { description: 'User account deleted', category: 'Security', severity: 'Warning' },
  4732: { description: 'Member added to security group', category: 'Security', severity: 'Information' },
  4733: { description: 'Member removed from security group', category: 'Security', severity: 'Information' },
  4740: { description: 'User account locked out', category: 'Security', severity: 'Warning' },
  4771: { description: 'Kerberos pre-authentication failed', category: 'Security', severity: 'Warning' },
  4776: { description: 'Domain controller attempted to validate credentials', category: 'Security', severity: 'Information' },

  // Network Events
  4201: { description: 'Network adapter connected', category: 'Network', severity: 'Information' },
  4202: { description: 'Network adapter disconnected', category: 'Network', severity: 'Warning' },
  5719: { description: 'Domain controller not available', category: 'Network', severity: 'Error' },
  5805: { description: 'DNS registration failed', category: 'Network', severity: 'Warning' },
};

/**
 * Parse Windows Event Log entry
 */
export function parseWindowsEvent(eventData: any): ParsedWindowsEvent {
  const eventId = eventData.EventID || eventData.Id || 0;
  const knownEvent = WELL_KNOWN_EVENT_IDS[eventId];

  return {
    timestamp: eventData.TimeGenerated || eventData.TimeCreated || new Date().toISOString(),
    eventId,
    level: mapEventLevel(eventData.EventLevelName || eventData.Level),
    source: eventData.Source || eventData.ProviderName || 'Unknown',
    message: eventData.RenderedDescription || eventData.Message || '',
    category: knownEvent?.category || categorizeEvent(eventData),
    keywords: extractKeywords(eventData.RenderedDescription || eventData.Message || ''),
    computerName: eventData.Computer,
    userId: eventData.UserId
  };
}

/**
 * Map event level names to standardized levels
 */
function mapEventLevel(level: string | number): 'Critical' | 'Error' | 'Warning' | 'Information' | 'Verbose' {
  if (typeof level === 'number') {
    const levelMap: Record<number, 'Critical' | 'Error' | 'Warning' | 'Information' | 'Verbose'> = {
      1: 'Critical',
      2: 'Error',
      3: 'Warning',
      4: 'Information',
      5: 'Verbose'
    };
    return levelMap[level] || 'Information';
  }

  const levelStr = level?.toString().toLowerCase() || 'information';

  if (levelStr.includes('critical')) return 'Critical';
  if (levelStr.includes('error')) return 'Error';
  if (levelStr.includes('warning')) return 'Warning';
  if (levelStr.includes('verbose') || levelStr.includes('debug')) return 'Verbose';

  return 'Information';
}

/**
 * Categorize event based on content
 */
function categorizeEvent(eventData: any): string {
  const source = (eventData.Source || eventData.ProviderName || '').toLowerCase();
  const message = (eventData.RenderedDescription || eventData.Message || '').toLowerCase();

  if (source.includes('mssql') || source.includes('sql') || message.includes('sql server')) {
    return 'SQL Server';
  }
  if (source.includes('cluster') || message.includes('cluster')) {
    return 'Clustering';
  }
  if (source.includes('disk') || source.includes('storage')) {
    return 'Disk';
  }
  if (source.includes('network') || source.includes('tcpip')) {
    return 'Network';
  }
  if (source.includes('service control')) {
    return 'Services';
  }
  if (source.includes('security')) {
    return 'Security';
  }
  if (source.includes('application')) {
    return 'Application';
  }

  return 'System';
}

/**
 * Extract keywords from event message
 */
function extractKeywords(message: string): string[] {
  const keywords: string[] = [];
  const lowerMessage = message.toLowerCase();

  // Critical keywords
  if (lowerMessage.includes('fail') || lowerMessage.includes('error')) keywords.push('failure');
  if (lowerMessage.includes('timeout')) keywords.push('timeout');
  if (lowerMessage.includes('crash') || lowerMessage.includes('dump')) keywords.push('crash');
  if (lowerMessage.includes('denied') || lowerMessage.includes('unauthorized')) keywords.push('access-denied');
  if (lowerMessage.includes('disk') || lowerMessage.includes('storage')) keywords.push('storage');
  if (lowerMessage.includes('network') || lowerMessage.includes('connection')) keywords.push('network');
  if (lowerMessage.includes('memory') || lowerMessage.includes('out of memory')) keywords.push('memory');
  if (lowerMessage.includes('cpu') || lowerMessage.includes('processor')) keywords.push('cpu');
  if (lowerMessage.includes('restart') || lowerMessage.includes('reboot')) keywords.push('restart');
  if (lowerMessage.includes('performance') || lowerMessage.includes('slow')) keywords.push('performance');

  return keywords;
}

/**
 * Summarize event log collection
 */
export function summarizeEventLogs(events: ParsedWindowsEvent[]): EventLogSummary {
  const summary: EventLogSummary = {
    totalEvents: events.length,
    criticalCount: 0,
    errorCount: 0,
    warningCount: 0,
    categories: {},
    topEventIds: [],
    patterns: []
  };

  const eventIdCounts: Record<number, number> = {};

  for (const event of events) {
    // Count by level
    if (event.level === 'Critical') summary.criticalCount++;
    if (event.level === 'Error') summary.errorCount++;
    if (event.level === 'Warning') summary.warningCount++;

    // Count by category
    const category = event.category || 'Unknown';
    summary.categories[category] = (summary.categories[category] || 0) + 1;

    // Count event IDs
    eventIdCounts[event.eventId] = (eventIdCounts[event.eventId] || 0) + 1;
  }

  // Get top event IDs
  summary.topEventIds = Object.entries(eventIdCounts)
    .map(([eventId, count]) => ({
      eventId: parseInt(eventId, 10),
      count,
      description: WELL_KNOWN_EVENT_IDS[parseInt(eventId, 10)]?.description || 'Unknown'
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // Detect patterns
  summary.patterns = detectPatterns(events);

  return summary;
}

/**
 * Detect common patterns in event logs
 */
function detectPatterns(events: ParsedWindowsEvent[]): string[] {
  const patterns: string[] = [];

  // Check for repeated service failures
  const serviceFailures = events.filter(e =>
    e.category === 'Services' && e.level === 'Error'
  );
  if (serviceFailures.length > 5) {
    patterns.push(`Multiple service failures detected (${serviceFailures.length} events)`);
  }

  // Check for disk issues
  const diskIssues = events.filter(e =>
    e.category === 'Disk' && (e.level === 'Error' || e.level === 'Critical')
  );
  if (diskIssues.length > 0) {
    patterns.push(`Disk errors detected (${diskIssues.length} events) - CHECK DISK HEALTH`);
  }

  // Check for cluster issues
  const clusterIssues = events.filter(e =>
    e.category === 'Clustering' && e.level === 'Error'
  );
  if (clusterIssues.length > 0) {
    patterns.push(`Cluster issues detected (${clusterIssues.length} events) - CHECK CLUSTER STATUS`);
  }

  // Check for SQL Server issues
  const sqlIssues = events.filter(e =>
    e.category === 'SQL Server' && (e.level === 'Error' || e.level === 'Critical')
  );
  if (sqlIssues.length > 0) {
    patterns.push(`SQL Server errors detected (${sqlIssues.length} events)`);
  }

  // Check for Always On AG issues
  const agIssues = events.filter(e =>
    e.category === 'Always On' && e.level !== 'Information'
  );
  if (agIssues.length > 0) {
    patterns.push(`Always On AG events detected (${agIssues.length} events) - REVIEW AG HEALTH`);
  }

  // Check for authentication failures
  const authFailures = events.filter(e =>
    e.eventId === 4625 || e.eventId === 18456
  );
  if (authFailures.length > 10) {
    patterns.push(`Multiple authentication failures (${authFailures.length} events) - POSSIBLE ATTACK`);
  }

  // Check for unexpected shutdowns
  const unexpectedShutdowns = events.filter(e => e.eventId === 6008);
  if (unexpectedShutdowns.length > 0) {
    patterns.push(`Unexpected system shutdown(s) detected (${unexpectedShutdowns.length} events) - INVESTIGATE`);
  }

  return patterns;
}

/**
 * Filter events by criteria
 */
export function filterEvents(
  events: ParsedWindowsEvent[],
  criteria: {
    level?: string[];
    category?: string[];
    eventIds?: number[];
    keywords?: string[];
    startTime?: Date;
    endTime?: Date;
  }
): ParsedWindowsEvent[] {
  return events.filter(event => {
    if (criteria.level && !criteria.level.includes(event.level)) {
      return false;
    }

    if (criteria.category && event.category && !criteria.category.includes(event.category)) {
      return false;
    }

    if (criteria.eventIds && !criteria.eventIds.includes(event.eventId)) {
      return false;
    }

    if (criteria.keywords && event.keywords) {
      const hasKeyword = criteria.keywords.some(kw => event.keywords?.includes(kw));
      if (!hasKeyword) return false;
    }

    if (criteria.startTime && new Date(event.timestamp) < criteria.startTime) {
      return false;
    }

    if (criteria.endTime && new Date(event.timestamp) > criteria.endTime) {
      return false;
    }

    return true;
  });
}

/**
 * Format event for display
 */
export function formatEvent(event: ParsedWindowsEvent): string {
  const knownEvent = WELL_KNOWN_EVENT_IDS[event.eventId];

  let formatted = `[${event.timestamp}] ${event.level} - Event ID ${event.eventId}\n`;

  if (knownEvent) {
    formatted += `  Description: ${knownEvent.description}\n`;
  }

  formatted += `  Source: ${event.source}\n`;

  if (event.category) {
    formatted += `  Category: ${event.category}\n`;
  }

  if (event.message) {
    const truncatedMessage = event.message.length > 500
      ? event.message.substring(0, 500) + '...'
      : event.message;
    formatted += `  Message: ${truncatedMessage}\n`;
  }

  if (event.keywords && event.keywords.length > 0) {
    formatted += `  Keywords: ${event.keywords.join(', ')}\n`;
  }

  return formatted;
}

export default {
  parseWindowsEvent,
  summarizeEventLogs,
  detectPatterns,
  filterEvents,
  formatEvent,
  WELL_KNOWN_EVENT_IDS
};
