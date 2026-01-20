/**
 * Unit Tests: Redis Schema Key Generation
 * 
 * Tests for Redis key pattern builders
 */

import {
    CONNECTION_KEY,
    PRESENCE_KEY,
    TYPING_KEY,
    OFFLINE_QUEUE_KEY,
    GROUP_MEMBERS_KEY,
    RATE_LIMIT_KEY,
    PREKEY_COUNT_KEY,
    USER_CHATS_KEY,
    PUBSUB_CHANNELS,
} from '../../src/database/redis/schemas';

describe('Redis Key Schemas', () => {

    // =============================================
    // CONNECTION_KEY
    // =============================================
    describe('CONNECTION_KEY', () => {
        it('should build correct key format', () => {
            const key = CONNECTION_KEY.build('user-123');
            expect(key).toBe('conn:user-123');
        });

        it('should parse user ID from key', () => {
            const userId = CONNECTION_KEY.parse('conn:user-456');
            expect(userId).toBe('user-456');
        });

        it('should handle UUID format', () => {
            const uuid = '550e8400-e29b-41d4-a716-446655440000';
            const key = CONNECTION_KEY.build(uuid);
            expect(key).toBe(`conn:${uuid}`);
        });
    });

    // =============================================
    // PRESENCE_KEY
    // =============================================
    describe('PRESENCE_KEY', () => {
        it('should build correct key format', () => {
            const key = PRESENCE_KEY.build('user-123');
            expect(key).toBe('presence:user-123');
        });

        it('should have TTL defined', () => {
            expect(PRESENCE_KEY.ttl).toBe(60);
        });

        it('should parse user ID from key', () => {
            const userId = PRESENCE_KEY.parse('presence:user-789');
            expect(userId).toBe('user-789');
        });
    });

    // =============================================
    // TYPING_KEY
    // =============================================
    describe('TYPING_KEY', () => {
        it('should build correct key format', () => {
            const key = TYPING_KEY.build('chat-123', 'user-456');
            expect(key).toBe('typing:chat-123:user-456');
        });

        it('should have short TTL', () => {
            expect(TYPING_KEY.ttl).toBe(5);
        });

        it('should parse chat and user IDs', () => {
            const parsed = TYPING_KEY.parse('typing:chat-abc:user-xyz');
            expect(parsed.chatId).toBe('chat-abc');
            expect(parsed.userId).toBe('user-xyz');
        });
    });

    // =============================================
    // OFFLINE_QUEUE_KEY
    // =============================================
    describe('OFFLINE_QUEUE_KEY', () => {
        it('should build correct key format', () => {
            const key = OFFLINE_QUEUE_KEY.build('user-123');
            expect(key).toBe('offline:user-123');
        });

        it('should parse user ID', () => {
            const userId = OFFLINE_QUEUE_KEY.parse('offline:user-999');
            expect(userId).toBe('user-999');
        });
    });

    // =============================================
    // GROUP_MEMBERS_KEY
    // =============================================
    describe('GROUP_MEMBERS_KEY', () => {
        it('should build correct key format', () => {
            const key = GROUP_MEMBERS_KEY.build('group-123');
            expect(key).toBe('group:group-123:members');
        });

        it('should parse group ID', () => {
            const groupId = GROUP_MEMBERS_KEY.parse('group:grp-abc:members');
            expect(groupId).toBe('grp-abc');
        });
    });

    // =============================================
    // RATE_LIMIT_KEY
    // =============================================
    describe('RATE_LIMIT_KEY', () => {
        it('should build correct key format', () => {
            const key = RATE_LIMIT_KEY.build('user-123');
            expect(key).toBe('rate:user-123');
        });

        it('should have 1 second TTL for sliding window', () => {
            expect(RATE_LIMIT_KEY.ttl).toBe(1);
        });
    });

    // =============================================
    // PREKEY_COUNT_KEY
    // =============================================
    describe('PREKEY_COUNT_KEY', () => {
        it('should build correct key format', () => {
            const key = PREKEY_COUNT_KEY.build('user-123');
            expect(key).toBe('prekeys:user-123:count');
        });

        it('should have cache TTL', () => {
            expect(PREKEY_COUNT_KEY.ttl).toBe(300); // 5 minutes
        });
    });

    // =============================================
    // USER_CHATS_KEY
    // =============================================
    describe('USER_CHATS_KEY', () => {
        it('should build correct key format', () => {
            const key = USER_CHATS_KEY.build('user-123');
            expect(key).toBe('user:user-123:chats');
        });
    });

    // =============================================
    // PUBSUB_CHANNELS
    // =============================================
    describe('PUBSUB_CHANNELS', () => {
        it('should build gateway messages channel', () => {
            const channel = PUBSUB_CHANNELS.gatewayMessages('gateway-1');
            expect(channel).toBe('gateway:gateway-1:messages');
        });

        it('should have presence updates channel', () => {
            expect(PUBSUB_CHANNELS.presenceUpdates).toBe('presence:updates');
        });

        it('should have typing updates channel', () => {
            expect(PUBSUB_CHANNELS.typingUpdates).toBe('typing:updates');
        });

        it('should have receipt updates channel', () => {
            expect(PUBSUB_CHANNELS.receiptUpdates).toBe('receipt:updates');
        });
    });

    // =============================================
    // EDGE CASES
    // =============================================
    describe('Edge Cases', () => {
        it('should handle empty string user ID', () => {
            const key = CONNECTION_KEY.build('');
            expect(key).toBe('conn:');
        });

        it('should handle special characters in IDs', () => {
            const key = CONNECTION_KEY.build('user@example.com');
            expect(key).toBe('conn:user@example.com');
        });

        it('should handle very long IDs', () => {
            const longId = 'a'.repeat(1000);
            const key = CONNECTION_KEY.build(longId);
            expect(key).toBe(`conn:${longId}`);
        });
    });
});
