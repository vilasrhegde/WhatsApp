import Redis from 'ioredis';
import { config } from '../../config/index.js';
import { createLogger } from '../../shared/utils.js';

const logger = createLogger('Redis');

let redis: Redis | null = null;
let subscriber: Redis | null = null;
let publisher: Redis | null = null;

/**
 * Create a Redis connection with common options
 */
function createRedisClient(purpose: string): Redis {
    const client = new Redis({
        host: config.redis.host,
        port: config.redis.port,
        password: config.redis.password,
        retryStrategy: (times) => {
            const delay = Math.min(times * 50, 2000);
            logger.warn(`Redis ${purpose} reconnecting in ${delay}ms...`);
            return delay;
        },
        maxRetriesPerRequest: 3,
        enableReadyCheck: true,
        lazyConnect: true,
    });

    client.on('connect', () => {
        logger.info(`Redis ${purpose} connected`);
    });

    client.on('error', (err) => {
        logger.error(`Redis ${purpose} error`, { error: err.message });
    });

    client.on('close', () => {
        logger.warn(`Redis ${purpose} connection closed`);
    });

    return client;
}

/**
 * Initialize Redis connections
 */
export async function initRedis(): Promise<void> {
    if (redis) {
        logger.warn('Redis already initialized');
        return;
    }

    // Main client for get/set operations
    redis = createRedisClient('main');
    await redis.connect();

    // Dedicated client for pub/sub subscriber
    subscriber = createRedisClient('subscriber');
    await subscriber.connect();

    // Dedicated client for pub/sub publisher
    publisher = createRedisClient('publisher');
    await publisher.connect();

    logger.info('Redis initialized successfully');
}

/**
 * Get the main Redis client
 */
export function getRedis(): Redis {
    if (!redis) {
        throw new Error('Redis not initialized. Call initRedis() first.');
    }
    return redis;
}

/**
 * Get the subscriber client (for pub/sub)
 */
export function getSubscriber(): Redis {
    if (!subscriber) {
        throw new Error('Redis subscriber not initialized. Call initRedis() first.');
    }
    return subscriber;
}

/**
 * Get the publisher client (for pub/sub)
 */
export function getPublisher(): Redis {
    if (!publisher) {
        throw new Error('Redis publisher not initialized. Call initRedis() first.');
    }
    return publisher;
}

/**
 * Close all Redis connections
 */
export async function closeRedis(): Promise<void> {
    const closePromises: Promise<void>[] = [];

    if (redis) {
        closePromises.push(redis.quit().then(() => { redis = null; }));
    }
    if (subscriber) {
        closePromises.push(subscriber.quit().then(() => { subscriber = null; }));
    }
    if (publisher) {
        closePromises.push(publisher.quit().then(() => { publisher = null; }));
    }

    await Promise.all(closePromises);
    logger.info('Redis connections closed');
}

/**
 * Health check
 */
export async function healthCheck(): Promise<boolean> {
    try {
        const result = await getRedis().ping();
        return result === 'PONG';
    } catch {
        return false;
    }
}

// ============================================
// CONNECTION STATE OPERATIONS
// ============================================

import { CONNECTION_KEY, PRESENCE_KEY, TYPING_KEY, OFFLINE_QUEUE_KEY, GROUP_MEMBERS_KEY, RATE_LIMIT_KEY } from './schemas.js';

/**
 * Register a user connection to a gateway
 */
export async function setConnection(userId: string, gatewayId: string): Promise<void> {
    await getRedis().set(CONNECTION_KEY.build(userId), gatewayId);
}

/**
 * Get the gateway a user is connected to
 */
export async function getConnection(userId: string): Promise<string | null> {
    return getRedis().get(CONNECTION_KEY.build(userId));
}

/**
 * Remove a user connection
 */
export async function removeConnection(userId: string): Promise<void> {
    await getRedis().del(CONNECTION_KEY.build(userId));
}

// ============================================
// PRESENCE OPERATIONS
// ============================================

export interface PresenceData {
    status: 'online' | 'offline';
    lastSeen: number;
}

/**
 * Set user presence
 */
export async function setPresence(userId: string, status: 'online' | 'offline'): Promise<void> {
    const data: PresenceData = {
        status,
        lastSeen: Date.now(),
    };
    await getRedis().setex(
        PRESENCE_KEY.build(userId),
        PRESENCE_KEY.ttl,
        JSON.stringify(data)
    );
}

/**
 * Get user presence
 */
export async function getPresence(userId: string): Promise<PresenceData | null> {
    const data = await getRedis().get(PRESENCE_KEY.build(userId));
    if (!data) return null;
    return JSON.parse(data);
}

/**
 * Refresh presence TTL (called on heartbeat)
 */
export async function refreshPresence(userId: string): Promise<void> {
    await getRedis().expire(PRESENCE_KEY.build(userId), PRESENCE_KEY.ttl);
}

// ============================================
// TYPING INDICATOR OPERATIONS
// ============================================

/**
 * Set typing indicator
 */
export async function setTyping(chatId: string, userId: string): Promise<void> {
    await getRedis().setex(
        TYPING_KEY.build(chatId, userId),
        TYPING_KEY.ttl,
        '1'
    );
}

/**
 * Remove typing indicator
 */
export async function removeTyping(chatId: string, userId: string): Promise<void> {
    await getRedis().del(TYPING_KEY.build(chatId, userId));
}

/**
 * Get all users typing in a chat
 */
export async function getTypingUsers(chatId: string): Promise<string[]> {
    const pattern = TYPING_KEY.build(chatId, '*');
    const keys = await getRedis().keys(pattern);
    return keys.map((key) => TYPING_KEY.parse(key).userId);
}

// ============================================
// OFFLINE QUEUE OPERATIONS
// ============================================

/**
 * Add message to offline queue
 */
export async function addToOfflineQueue(userId: string, messageId: string): Promise<void> {
    await getRedis().lpush(OFFLINE_QUEUE_KEY.build(userId), messageId);
}

/**
 * Get all messages in offline queue
 */
export async function getOfflineQueue(userId: string): Promise<string[]> {
    return getRedis().lrange(OFFLINE_QUEUE_KEY.build(userId), 0, -1);
}

/**
 * Clear offline queue
 */
export async function clearOfflineQueue(userId: string): Promise<void> {
    await getRedis().del(OFFLINE_QUEUE_KEY.build(userId));
}

// ============================================
// GROUP MEMBERS CACHE
// ============================================

/**
 * Set group members
 */
export async function setGroupMembers(groupId: string, memberIds: string[]): Promise<void> {
    const key = GROUP_MEMBERS_KEY.build(groupId);
    await getRedis().del(key);
    if (memberIds.length > 0) {
        await getRedis().sadd(key, ...memberIds);
    }
}

/**
 * Get group members
 */
export async function getGroupMembers(groupId: string): Promise<string[]> {
    return getRedis().smembers(GROUP_MEMBERS_KEY.build(groupId));
}

/**
 * Add member to group
 */
export async function addGroupMember(groupId: string, userId: string): Promise<void> {
    await getRedis().sadd(GROUP_MEMBERS_KEY.build(groupId), userId);
}

/**
 * Remove member from group
 */
export async function removeGroupMember(groupId: string, userId: string): Promise<void> {
    await getRedis().srem(GROUP_MEMBERS_KEY.build(groupId), userId);
}

// ============================================
// RATE LIMITING
// ============================================

/**
 * Check and increment rate limit
 * Returns true if within limit, false if exceeded
 */
export async function checkRateLimit(userId: string, limit: number): Promise<boolean> {
    const key = RATE_LIMIT_KEY.build(userId);
    const current = await getRedis().incr(key);

    if (current === 1) {
        await getRedis().expire(key, RATE_LIMIT_KEY.ttl);
    }

    return current <= limit;
}
