/**
 * Unit Tests: Presence Service
 * 
 * Tests for PresenceService online/offline and typing indicators
 */

// Mock Redis before importing
jest.mock('../../src/database/redis/connection', () => ({
    setPresence: jest.fn(),
    getPresence: jest.fn(),
    refreshPresence: jest.fn(),
    setTyping: jest.fn(),
    removeTyping: jest.fn(),
    getTypingUsers: jest.fn(),
    getPublisher: jest.fn(() => ({ publish: jest.fn() })),
    getSubscriber: jest.fn(() => ({
        subscribe: jest.fn(),
        on: jest.fn(),
    })),
}));

import { PresenceService } from '../../src/services/presence/PresenceService';
import {
    setPresence,
    getPresence,
    refreshPresence,
    setTyping,
    removeTyping,
    getTypingUsers
} from '../../src/database/redis/connection';

const mockSetPresence = setPresence as jest.MockedFunction<typeof setPresence>;
const mockGetPresence = getPresence as jest.MockedFunction<typeof getPresence>;
const mockRefreshPresence = refreshPresence as jest.MockedFunction<typeof refreshPresence>;
const mockSetTyping = setTyping as jest.MockedFunction<typeof setTyping>;
const mockRemoveTyping = removeTyping as jest.MockedFunction<typeof removeTyping>;
const mockGetTypingUsers = getTypingUsers as jest.MockedFunction<typeof getTypingUsers>;

describe('PresenceService', () => {
    let presenceService: PresenceService;

    beforeEach(() => {
        jest.clearAllMocks();
        presenceService = new PresenceService();
    });

    // =============================================
    // SET ONLINE - POSITIVE CASES
    // =============================================
    describe('setOnline - Positive Cases', () => {
        it('should set user as online', async () => {
            mockSetPresence.mockResolvedValueOnce();

            await presenceService.setOnline('user-123');

            expect(mockSetPresence).toHaveBeenCalledWith('user-123', 'online');
        });
    });

    // =============================================
    // SET OFFLINE - POSITIVE CASES
    // =============================================
    describe('setOffline - Positive Cases', () => {
        it('should set user as offline', async () => {
            mockSetPresence.mockResolvedValueOnce();

            await presenceService.setOffline('user-123');

            expect(mockSetPresence).toHaveBeenCalledWith('user-123', 'offline');
        });
    });

    // =============================================
    // REFRESH ONLINE - POSITIVE CASES
    // =============================================
    describe('refreshOnline - Positive Cases', () => {
        it('should refresh presence TTL', async () => {
            mockRefreshPresence.mockResolvedValueOnce();

            await presenceService.refreshOnline('user-123');

            expect(mockRefreshPresence).toHaveBeenCalledWith('user-123');
        });
    });

    // =============================================
    // GET STATUS - POSITIVE CASES
    // =============================================
    describe('getStatus - Positive Cases', () => {
        it('should return online status', async () => {
            mockGetPresence.mockResolvedValueOnce({
                status: 'online',
                lastSeen: Date.now(),
            });

            const result = await presenceService.getStatus('user-123');

            expect(result.userId).toBe('user-123');
            expect(result.status).toBe('online');
            expect(result.lastSeen).toBeDefined();
        });

        it('should return offline status with lastSeen', async () => {
            const lastSeen = Date.now() - 60000;
            mockGetPresence.mockResolvedValueOnce({
                status: 'offline',
                lastSeen,
            });

            const result = await presenceService.getStatus('user-123');

            expect(result.status).toBe('offline');
            expect(result.lastSeen?.getTime()).toBe(lastSeen);
        });
    });

    // =============================================
    // GET STATUS - NEGATIVE CASES
    // =============================================
    describe('getStatus - Negative Cases', () => {
        it('should return offline for unknown user', async () => {
            mockGetPresence.mockResolvedValueOnce(null);

            const result = await presenceService.getStatus('unknown-user');

            expect(result.userId).toBe('unknown-user');
            expect(result.status).toBe('offline');
            expect(result.lastSeen).toBeUndefined();
        });
    });

    // =============================================
    // GET MULTIPLE STATUS - POSITIVE CASES
    // =============================================
    describe('getMultipleStatus - Positive Cases', () => {
        it('should return status for multiple users', async () => {
            mockGetPresence
                .mockResolvedValueOnce({ status: 'online', lastSeen: Date.now() })
                .mockResolvedValueOnce({ status: 'offline', lastSeen: Date.now() - 60000 })
                .mockResolvedValueOnce(null);

            const results = await presenceService.getMultipleStatus([
                'user-1',
                'user-2',
                'user-3',
            ]);

            expect(results).toHaveLength(3);
            expect(results[0].status).toBe('online');
            expect(results[1].status).toBe('offline');
            expect(results[2].status).toBe('offline');
        });

        it('should handle empty array', async () => {
            const results = await presenceService.getMultipleStatus([]);

            expect(results).toEqual([]);
            expect(mockGetPresence).not.toHaveBeenCalled();
        });
    });

    // =============================================
    // TYPING INDICATORS - POSITIVE CASES
    // =============================================
    describe('Typing Indicators - Positive Cases', () => {
        it('should set typing indicator', async () => {
            mockSetTyping.mockResolvedValueOnce();

            await presenceService.startTyping('chat-123', 'user-456');

            expect(mockSetTyping).toHaveBeenCalledWith('chat-123', 'user-456');
        });

        it('should remove typing indicator', async () => {
            mockRemoveTyping.mockResolvedValueOnce();

            await presenceService.stopTyping('chat-123', 'user-456');

            expect(mockRemoveTyping).toHaveBeenCalledWith('chat-123', 'user-456');
        });

        it('should get users typing in a chat', async () => {
            mockGetTypingUsers.mockResolvedValueOnce(['user-1', 'user-2']);

            const users = await presenceService.getTyping('chat-123');

            expect(users).toEqual(['user-1', 'user-2']);
        });
    });

    // =============================================
    // TYPING INDICATORS - NEGATIVE CASES
    // =============================================
    describe('Typing Indicators - Negative Cases', () => {
        it('should return empty array when no one is typing', async () => {
            mockGetTypingUsers.mockResolvedValueOnce([]);

            const users = await presenceService.getTyping('chat-123');

            expect(users).toEqual([]);
        });
    });

    // =============================================
    // SUBSCRIPTIONS - POSITIVE CASES
    // =============================================
    describe('Subscriptions - Positive Cases', () => {
        it('should allow subscribing to presence updates', () => {
            const callback = jest.fn();

            const unsubscribe = presenceService.subscribeToPresence('user-123', callback);

            expect(typeof unsubscribe).toBe('function');
        });

        it('should allow unsubscribing from presence updates', () => {
            const callback = jest.fn();

            const unsubscribe = presenceService.subscribeToPresence('user-123', callback);
            unsubscribe();

            // Should not throw
            expect(true).toBe(true);
        });

        it('should allow subscribing to typing updates', () => {
            const callback = jest.fn();

            const unsubscribe = presenceService.subscribeToTyping('chat-123', callback);

            expect(typeof unsubscribe).toBe('function');
        });
    });
});
