/**
 * Unit Tests: Shared Utilities
 * 
 * Tests for utility functions in src/shared/utils.ts
 * Covers: ID generation, parsing, retries, logging, validation
 */

import {
    generateMessageId,
    generateChatId,
    now,
    safeJsonParse,
    sleep,
    retry,
    chunk,
    createLogger,
    isValidUUID,
    maskSensitive
} from '../../src/shared/utils';

describe('Shared Utilities', () => {

    // =============================================
    // generateMessageId
    // =============================================
    describe('generateMessageId', () => {
        it('should generate a valid UUID', () => {
            const id = generateMessageId();
            expect(id).toBeDefined();
            expect(typeof id).toBe('string');
            expect(id.length).toBe(36); // UUID format: 8-4-4-4-12
        });

        it('should generate unique IDs', () => {
            const ids = new Set<string>();
            for (let i = 0; i < 1000; i++) {
                ids.add(generateMessageId());
            }
            expect(ids.size).toBe(1000);
        });
    });

    // =============================================
    // generateChatId
    // =============================================
    describe('generateChatId', () => {
        it('should generate consistent chat ID regardless of user order', () => {
            const user1 = 'user-aaa';
            const user2 = 'user-zzz';

            const chatId1 = generateChatId(user1, user2);
            const chatId2 = generateChatId(user2, user1);

            expect(chatId1).toBe(chatId2);
        });

        it('should include both user IDs in the chat ID', () => {
            const chatId = generateChatId('alice', 'bob');
            expect(chatId).toContain('alice');
            expect(chatId).toContain('bob');
        });

        it('should prefix with "chat_"', () => {
            const chatId = generateChatId('user1', 'user2');
            expect(chatId.startsWith('chat_')).toBe(true);
        });
    });

    // =============================================
    // now
    // =============================================
    describe('now', () => {
        it('should return current timestamp in milliseconds', () => {
            const before = Date.now();
            const result = now();
            const after = Date.now();

            expect(result).toBeGreaterThanOrEqual(before);
            expect(result).toBeLessThanOrEqual(after);
        });
    });

    // =============================================
    // safeJsonParse
    // =============================================
    describe('safeJsonParse', () => {
        it('should parse valid JSON', () => {
            const result = safeJsonParse<{ name: string }>('{"name": "Alice"}');
            expect(result).toEqual({ name: 'Alice' });
        });

        it('should return null for invalid JSON', () => {
            const result = safeJsonParse('not valid json');
            expect(result).toBeNull();
        });

        it('should return null for empty string', () => {
            const result = safeJsonParse('');
            expect(result).toBeNull();
        });

        it('should handle nested objects', () => {
            const json = '{"user": {"id": 1, "settings": {"theme": "dark"}}}';
            const result = safeJsonParse<any>(json);
            expect(result?.user?.settings?.theme).toBe('dark');
        });
    });

    // =============================================
    // sleep
    // =============================================
    describe('sleep', () => {
        it('should delay execution', async () => {
            const start = Date.now();
            await sleep(100);
            const elapsed = Date.now() - start;

            expect(elapsed).toBeGreaterThanOrEqual(95); // Allow 5ms tolerance
            expect(elapsed).toBeLessThan(200);
        });
    });

    // =============================================
    // retry
    // =============================================
    describe('retry', () => {
        it('should return result on first success', async () => {
            const fn = jest.fn().mockResolvedValue('success');

            const result = await retry(fn, 3, 10);

            expect(result).toBe('success');
            expect(fn).toHaveBeenCalledTimes(1);
        });

        it('should retry on failure and succeed', async () => {
            const fn = jest.fn()
                .mockRejectedValueOnce(new Error('fail 1'))
                .mockRejectedValueOnce(new Error('fail 2'))
                .mockResolvedValue('success');

            const result = await retry(fn, 3, 10);

            expect(result).toBe('success');
            expect(fn).toHaveBeenCalledTimes(3);
        });

        it('should throw after max retries', async () => {
            const fn = jest.fn().mockRejectedValue(new Error('always fails'));

            await expect(retry(fn, 3, 10)).rejects.toThrow('always fails');
            expect(fn).toHaveBeenCalledTimes(3);
        });
    });

    // =============================================
    // chunk
    // =============================================
    describe('chunk', () => {
        it('should split array into chunks', () => {
            const arr = [1, 2, 3, 4, 5];
            const result = chunk(arr, 2);

            expect(result).toEqual([[1, 2], [3, 4], [5]]);
        });

        it('should handle empty array', () => {
            const result = chunk([], 5);
            expect(result).toEqual([]);
        });

        it('should handle chunk size larger than array', () => {
            const result = chunk([1, 2], 10);
            expect(result).toEqual([[1, 2]]);
        });

        it('should handle chunk size of 1', () => {
            const result = chunk([1, 2, 3], 1);
            expect(result).toEqual([[1], [2], [3]]);
        });
    });

    // =============================================
    // createLogger
    // =============================================
    describe('createLogger', () => {
        it('should create logger with context', () => {
            const logger = createLogger('TestContext');

            expect(logger).toBeDefined();
            expect(typeof logger.info).toBe('function');
            expect(typeof logger.warn).toBe('function');
            expect(typeof logger.error).toBe('function');
            expect(typeof logger.debug).toBe('function');
        });

        it('should log messages with context', () => {
            const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
            const logger = createLogger('TestContext');

            logger.info('Test message');

            expect(consoleSpy).toHaveBeenCalled();
            const loggedMessage = consoleSpy.mock.calls[0][0];
            expect(loggedMessage).toContain('TestContext');
            expect(loggedMessage).toContain('INFO');
            expect(loggedMessage).toContain('Test message');

            consoleSpy.mockRestore();
        });
    });

    // =============================================
    // isValidUUID
    // =============================================
    describe('isValidUUID', () => {
        it('should return true for valid UUIDv4', () => {
            expect(isValidUUID('123e4567-e89b-42d3-a456-426614174000')).toBe(true);
            expect(isValidUUID('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
        });

        it('should return false for invalid UUID', () => {
            expect(isValidUUID('not-a-uuid')).toBe(false);
            expect(isValidUUID('123')).toBe(false);
            expect(isValidUUID('')).toBe(false);
        });

        it('should return false for UUID with wrong version', () => {
            // Version 1 UUID (first digit after second hyphen should be 1)
            expect(isValidUUID('123e4567-e89b-12d3-a456-426614174000')).toBe(false);
        });
    });

    // =============================================
    // maskSensitive
    // =============================================
    describe('maskSensitive', () => {
        it('should mask middle of string', () => {
            const result = maskSensitive('1234567890', 2);
            expect(result).toBe('12***90');
        });

        it('should mask with default visible chars', () => {
            const result = maskSensitive('mysecretpassword');
            expect(result).toBe('myse***word');
        });

        it('should fully mask short strings', () => {
            const result = maskSensitive('abc', 4);
            expect(result).toBe('***');
        });

        it('should handle empty string', () => {
            const result = maskSensitive('');
            expect(result).toBe('');
        });
    });
});
