/**
 * Kafka topic definitions for async message processing
 */
export const KAFKA_TOPICS = {
    // Group message fan-out
    GROUP_FANOUT: 'group.fanout',

    // Offline message delivery
    OFFLINE_DELIVERY: 'offline.delivery',

    // Read receipt processing
    RECEIPTS: 'message.receipts',

    // Presence updates (for subscribed users)
    PRESENCE: 'user.presence',

    // Dead letter queue for failed messages
    DLQ: 'dead.letter.queue',
} as const;

/**
 * Redis key patterns for ephemeral state
 */
export const REDIS_KEYS = {
    // Connection state: user_id -> gateway_id
    connection: (userId: string) => `conn:${userId}`,

    // Presence: online/offline status
    presence: (userId: string) => `presence:${userId}`,

    // Typing indicator: chat_id:user_id -> 1
    typing: (chatId: string, userId: string) => `typing:${chatId}:${userId}`,

    // Offline message queue: user_id -> list of message_ids
    offlineQueue: (userId: string) => `offline:${userId}`,

    // Group members cache: group_id -> set of user_ids
    groupMembers: (groupId: string) => `group:${groupId}:members`,

    // Rate limiting: user_id -> message count
    rateLimit: (userId: string) => `rate:${userId}`,

    // User's active chats for presence subscription
    userChats: (userId: string) => `user:${userId}:chats`,
} as const;

/**
 * Message types supported by the system
 */
export const MESSAGE_TYPES = {
    TEXT: 'text',
    IMAGE: 'image',
    VIDEO: 'video',
    AUDIO: 'audio',
    FILE: 'file',
    LOCATION: 'location',
} as const;

/**
 * Recipient types for message routing
 */
export const RECIPIENT_TYPES = {
    INDIVIDUAL: 'individual',
    GROUP: 'group',
} as const;

/**
 * Message delivery status
 */
export const MESSAGE_STATUS = {
    SENT: 'sent',         // Stored on server
    DELIVERED: 'delivered', // Received by recipient's device
    READ: 'read',         // Seen by recipient
    FAILED: 'failed',     // Delivery failed
} as const;

/**
 * WebSocket event types (client <-> server)
 */
export const WS_EVENTS = {
    // Client -> Server
    MESSAGE_SEND: 'message.send',
    MESSAGE_ACK: 'message.ack',
    TYPING_START: 'typing.start',
    TYPING_STOP: 'typing.stop',
    PRESENCE_SUBSCRIBE: 'presence.subscribe',
    SYNC_REQUEST: 'sync.request',

    // Server -> Client
    MESSAGE_NEW: 'message.new',
    MESSAGE_RECEIPT: 'message.receipt',
    TYPING_INDICATOR: 'typing.indicator',
    PRESENCE_UPDATE: 'presence.update',
    SYNC_RESPONSE: 'sync.response',
    ERROR: 'error',
} as const;

/**
 * HTTP status codes
 */
export const HTTP_STATUS = {
    OK: 200,
    CREATED: 201,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    TOO_MANY_REQUESTS: 429,
    INTERNAL_SERVER_ERROR: 500,
} as const;
