/**
 * Redis Key Schemas and Patterns
 * 
 * Redis is used for:
 * 1. Connection state (which gateway holds which user)
 * 2. Presence (online/offline, typing)
 * 3. Offline message queue pointers
 * 4. Rate limiting
 * 5. Caching (group members, pre-key availability)
 */

/**
 * Key: conn:{userId}
 * Value: gatewayId (string)
 * TTL: None (deleted on disconnect)
 * 
 * Maps a user to their connected gateway server.
 * Used for routing messages to the correct gateway.
 */
export const CONNECTION_KEY = {
    pattern: 'conn:{userId}',
    build: (userId: string) => `conn:${userId}`,
    parse: (key: string) => key.split(':')[1],
};

/**
 * Key: presence:{userId}
 * Value: JSON { status: 'online'|'offline', lastSeen: timestamp }
 * TTL: 60 seconds (refreshed on heartbeat)
 * 
 * User presence status with auto-expiry.
 */
export const PRESENCE_KEY = {
    pattern: 'presence:{userId}',
    build: (userId: string) => `presence:${userId}`,
    parse: (key: string) => key.split(':')[1],
    ttl: 60, // seconds
};

/**
 * Key: typing:{chatId}:{userId}
 * Value: "1"
 * TTL: 5 seconds (auto-expires)
 * 
 * Typing indicator with short TTL.
 */
export const TYPING_KEY = {
    pattern: 'typing:{chatId}:{userId}',
    build: (chatId: string, userId: string) => `typing:${chatId}:${userId}`,
    parse: (key: string) => {
        const parts = key.split(':');
        return { chatId: parts[1], userId: parts[2] };
    },
    ttl: 5, // seconds
};

/**
 * Key: offline:{userId}
 * Value: List of messageIds (LPUSH/LRANGE)
 * TTL: None (cleared on sync)
 * 
 * Queue of message IDs waiting for delivery.
 */
export const OFFLINE_QUEUE_KEY = {
    pattern: 'offline:{userId}',
    build: (userId: string) => `offline:${userId}`,
    parse: (key: string) => key.split(':')[1],
};

/**
 * Key: group:{groupId}:members
 * Value: Set of userIds (SADD/SMEMBERS)
 * TTL: None (updated on membership change)
 * 
 * Cached group membership for fast fan-out.
 */
export const GROUP_MEMBERS_KEY = {
    pattern: 'group:{groupId}:members',
    build: (groupId: string) => `group:${groupId}:members`,
    parse: (key: string) => key.split(':')[1],
};

/**
 * Key: rate:{userId}
 * Value: Integer (message count)
 * TTL: 1 second (sliding window)
 * 
 * Rate limiting counter per user.
 */
export const RATE_LIMIT_KEY = {
    pattern: 'rate:{userId}',
    build: (userId: string) => `rate:${userId}`,
    parse: (key: string) => key.split(':')[1],
    ttl: 1, // seconds
};

/**
 * Key: prekeys:{userId}:count
 * Value: Integer (available pre-key count)
 * TTL: 5 minutes (cache)
 * 
 * Cached count of available one-time pre-keys.
 */
export const PREKEY_COUNT_KEY = {
    pattern: 'prekeys:{userId}:count',
    build: (userId: string) => `prekeys:${userId}:count`,
    parse: (key: string) => key.split(':')[1],
    ttl: 300, // 5 minutes
};

/**
 * Key: user:{userId}:chats
 * Value: Set of chatIds
 * TTL: None
 * 
 * User's active chats for presence subscription.
 */
export const USER_CHATS_KEY = {
    pattern: 'user:{userId}:chats',
    build: (userId: string) => `user:${userId}:chats`,
    parse: (key: string) => key.split(':')[1],
};

/**
 * PubSub Channels
 */
export const PUBSUB_CHANNELS = {
    // Message delivery to specific gateway
    gatewayMessages: (gatewayId: string) => `gateway:${gatewayId}:messages`,

    // Presence updates broadcast
    presenceUpdates: 'presence:updates',

    // Typing indicator broadcast
    typingUpdates: 'typing:updates',

    // Read receipt broadcast
    receiptUpdates: 'receipt:updates',
};

/**
 * All key patterns for documentation/debugging
 */
export const ALL_PATTERNS = {
    CONNECTION_KEY,
    PRESENCE_KEY,
    TYPING_KEY,
    OFFLINE_QUEUE_KEY,
    GROUP_MEMBERS_KEY,
    RATE_LIMIT_KEY,
    PREKEY_COUNT_KEY,
    USER_CHATS_KEY,
    PUBSUB_CHANNELS,
};
