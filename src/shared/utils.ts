import { v4 as uuidv4 } from 'uuid';

/**
 * Generate a unique message ID
 */
export function generateMessageId(): string {
    return uuidv4();
}

/**
 * Generate a chat ID for 1-on-1 conversations
 * Always creates consistent ID regardless of sender/recipient order
 */
export function generateChatId(userId1: string, userId2: string): string {
    const sorted = [userId1, userId2].sort();
    return `chat_${sorted[0]}_${sorted[1]}`;
}

/**
 * Current timestamp in milliseconds
 */
export function now(): number {
    return Date.now();
}

/**
 * Parse JSON safely with error handling
 */
export function safeJsonParse<T>(json: string): T | null {
    try {
        return JSON.parse(json) as T;
    } catch {
        return null;
    }
}

/**
 * Delay execution for specified milliseconds
 */
export function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry a function with exponential backoff
 */
export async function retry<T>(
    fn: () => Promise<T>,
    maxRetries: number = 3,
    baseDelayMs: number = 1000
): Promise<T> {
    let lastError: Error | undefined;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            return await fn();
        } catch (error) {
            lastError = error as Error;
            if (attempt < maxRetries - 1) {
                const delay = baseDelayMs * Math.pow(2, attempt);
                await sleep(delay);
            }
        }
    }

    throw lastError;
}

/**
 * Chunk an array into smaller arrays
 */
export function chunk<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
        chunks.push(array.slice(i, i + size));
    }
    return chunks;
}

/**
 * Create a logger with context
 */
export function createLogger(context: string) {
    const formatMessage = (level: string, message: string, data?: unknown) => {
        const timestamp = new Date().toISOString();
        const dataStr = data ? ` ${JSON.stringify(data)}` : '';
        return `[${timestamp}] [${level}] [${context}] ${message}${dataStr}`;
    };

    return {
        info: (message: string, data?: unknown) => {
            console.log(formatMessage('INFO', message, data));
        },
        warn: (message: string, data?: unknown) => {
            console.warn(formatMessage('WARN', message, data));
        },
        error: (message: string, data?: unknown) => {
            console.error(formatMessage('ERROR', message, data));
        },
        debug: (message: string, data?: unknown) => {
            if (process.env.NODE_ENV === 'development') {
                console.log(formatMessage('DEBUG', message, data));
            }
        },
    };
}

/**
 * Validate UUID format
 */
export function isValidUUID(str: string): boolean {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(str);
}

/**
 * Mask sensitive data for logging
 */
export function maskSensitive(data: string, visibleChars: number = 4): string {
    if (data.length <= visibleChars * 2) {
        return '*'.repeat(data.length);
    }
    return data.slice(0, visibleChars) + '***' + data.slice(-visibleChars);
}
