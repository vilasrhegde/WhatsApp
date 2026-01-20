import {
    setPresence,
    getPresence,
    refreshPresence,
    setTyping,
    removeTyping,
    getTypingUsers,
    getPublisher,
    getSubscriber,
    PresenceData
} from '../../database/redis/connection.js';
import { PUBSUB_CHANNELS } from '../../database/redis/schemas.js';
import { config } from '../../config/index.js';
import { createLogger } from '../../shared/utils.js';
import { PresenceStatus, TypingIndicator } from '../../shared/types.js';

const logger = createLogger('PresenceService');

type PresenceCallback = (update: PresenceStatus) => void;
type TypingCallback = (indicator: TypingIndicator) => void;

/**
 * Presence Service - Online/Offline status and typing indicators
 * 
 * Features:
 * 1. Online/Offline status with TTL (auto-expires)
 * 2. Typing indicators with short TTL
 * 3. Pub/Sub for real-time presence updates
 */
export class PresenceService {
    private presenceCallbacks: Map<string, PresenceCallback[]> = new Map();
    private typingCallbacks: Map<string, TypingCallback[]> = new Map();
    private initialized = false;

    /**
     * Initialize presence subscriptions
     */
    async initialize(): Promise<void> {
        if (this.initialized) return;

        const subscriber = getSubscriber();

        // Subscribe to presence channel
        await subscriber.subscribe(PUBSUB_CHANNELS.presenceUpdates);
        await subscriber.subscribe(PUBSUB_CHANNELS.typingUpdates);

        subscriber.on('message', (channel, message) => {
            try {
                const data = JSON.parse(message);

                if (channel === PUBSUB_CHANNELS.presenceUpdates) {
                    this.handlePresenceUpdate(data);
                } else if (channel === PUBSUB_CHANNELS.typingUpdates) {
                    this.handleTypingUpdate(data);
                }
            } catch (error) {
                logger.error('Error handling presence message', { error });
            }
        });

        this.initialized = true;
        logger.info('Presence service initialized');
    }

    /**
     * Set user online
     */
    async setOnline(userId: string): Promise<void> {
        await setPresence(userId, 'online');
        await this.broadcastPresence(userId, 'online');
        logger.debug('User online', { userId: userId.slice(0, 8) });
    }

    /**
     * Set user offline
     */
    async setOffline(userId: string): Promise<void> {
        await setPresence(userId, 'offline');
        await this.broadcastPresence(userId, 'offline');
        logger.debug('User offline', { userId: userId.slice(0, 8) });
    }

    /**
     * Refresh online status (called on heartbeat)
     */
    async refreshOnline(userId: string): Promise<void> {
        await refreshPresence(userId);
    }

    /**
     * Get user presence
     */
    async getStatus(userId: string): Promise<PresenceStatus> {
        const data = await getPresence(userId);

        if (!data) {
            return { userId, status: 'offline' };
        }

        return {
            userId,
            status: data.status,
            lastSeen: new Date(data.lastSeen),
        };
    }

    /**
     * Get presence for multiple users
     */
    async getMultipleStatus(userIds: string[]): Promise<PresenceStatus[]> {
        return Promise.all(userIds.map(id => this.getStatus(id)));
    }

    /**
     * Start typing indicator
     */
    async startTyping(chatId: string, userId: string): Promise<void> {
        await setTyping(chatId, userId);
        await this.broadcastTyping(chatId, userId, true);
    }

    /**
     * Stop typing indicator
     */
    async stopTyping(chatId: string, userId: string): Promise<void> {
        await removeTyping(chatId, userId);
        await this.broadcastTyping(chatId, userId, false);
    }

    /**
     * Get users currently typing in a chat
     */
    async getTyping(chatId: string): Promise<string[]> {
        return getTypingUsers(chatId);
    }

    /**
     * Subscribe to presence updates for a user
     */
    subscribeToPresence(userId: string, callback: PresenceCallback): () => void {
        const callbacks = this.presenceCallbacks.get(userId) || [];
        callbacks.push(callback);
        this.presenceCallbacks.set(userId, callbacks);

        // Return unsubscribe function
        return () => {
            const cbs = this.presenceCallbacks.get(userId);
            if (cbs) {
                const index = cbs.indexOf(callback);
                if (index > -1) cbs.splice(index, 1);
            }
        };
    }

    /**
     * Subscribe to typing updates for a chat
     */
    subscribeToTyping(chatId: string, callback: TypingCallback): () => void {
        const callbacks = this.typingCallbacks.get(chatId) || [];
        callbacks.push(callback);
        this.typingCallbacks.set(chatId, callbacks);

        return () => {
            const cbs = this.typingCallbacks.get(chatId);
            if (cbs) {
                const index = cbs.indexOf(callback);
                if (index > -1) cbs.splice(index, 1);
            }
        };
    }

    /**
     * Broadcast presence update via pub/sub
     */
    private async broadcastPresence(userId: string, status: 'online' | 'offline'): Promise<void> {
        const message = JSON.stringify({
            userId,
            status,
            timestamp: Date.now(),
        });

        await getPublisher().publish(PUBSUB_CHANNELS.presenceUpdates, message);
    }

    /**
     * Broadcast typing update via pub/sub
     */
    private async broadcastTyping(chatId: string, userId: string, isTyping: boolean): Promise<void> {
        const message = JSON.stringify({
            chatId,
            userId,
            isTyping,
            timestamp: Date.now(),
        });

        await getPublisher().publish(PUBSUB_CHANNELS.typingUpdates, message);
    }

    /**
     * Handle incoming presence update from pub/sub
     */
    private handlePresenceUpdate(data: { userId: string; status: 'online' | 'offline'; timestamp: number }): void {
        const callbacks = this.presenceCallbacks.get(data.userId);
        if (callbacks) {
            const update: PresenceStatus = {
                userId: data.userId,
                status: data.status,
                lastSeen: new Date(data.timestamp),
            };
            callbacks.forEach(cb => cb(update));
        }
    }

    /**
     * Handle incoming typing update from pub/sub
     */
    private handleTypingUpdate(data: { chatId: string; userId: string; isTyping: boolean }): void {
        const callbacks = this.typingCallbacks.get(data.chatId);
        if (callbacks) {
            const indicator: TypingIndicator = {
                chatId: data.chatId,
                userId: data.userId,
                isTyping: data.isTyping,
            };
            callbacks.forEach(cb => cb(indicator));
        }
    }
}

export const presenceService = new PresenceService();
