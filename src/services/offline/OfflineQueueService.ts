import { execute, parseTimeUuid } from '../../database/cassandra/connection.js';
import {
    getOfflineQueue,
    clearOfflineQueue,
    getConnection,
    getPublisher
} from '../../database/redis/connection.js';
import { PUBSUB_CHANNELS } from '../../database/redis/schemas.js';
import { createLogger } from '../../shared/utils.js';
import { Message } from '../../shared/types.js';

const logger = createLogger('OfflineQueueService');

export interface SyncResult {
    messages: Message[];
    count: number;
    oldestTimestamp?: Date;
    newestTimestamp?: Date;
}

/**
 * Offline Queue Service - Store-and-forward for offline users
 * 
 * When a user is offline:
 * 1. Messages are stored in Cassandra (permanent)
 * 2. Message IDs are pushed to Redis offline queue
 * 
 * When user comes online:
 * 1. Fetch message IDs from Redis queue
 * 2. Load messages from Cassandra
 * 3. Deliver to client
 * 4. Clear Redis queue
 */
export class OfflineQueueService {

    /**
     * Process sync request when user comes online
     */
    async syncMessages(userId: string): Promise<SyncResult> {
        logger.debug('Starting offline sync', { userId: userId.slice(0, 8) });

        // Get queued message IDs from Redis
        const messageIds = await getOfflineQueue(userId);

        if (messageIds.length === 0) {
            logger.debug('No offline messages', { userId: userId.slice(0, 8) });
            return { messages: [], count: 0 };
        }

        // Fetch messages from Cassandra
        const messages = await this.fetchMessages(messageIds);

        // Sort by timestamp
        messages.sort((a, b) => a.serverTimestamp.getTime() - b.serverTimestamp.getTime());

        logger.info('Offline sync completed', {
            userId: userId.slice(0, 8),
            count: messages.length,
        });

        return {
            messages,
            count: messages.length,
            oldestTimestamp: messages[0]?.serverTimestamp,
            newestTimestamp: messages[messages.length - 1]?.serverTimestamp,
        };
    }

    /**
     * Clear offline queue after successful sync
     */
    async clearQueue(userId: string): Promise<void> {
        await clearOfflineQueue(userId);
        logger.debug('Offline queue cleared', { userId: userId.slice(0, 8) });
    }

    /**
     * Deliver synced messages to user's gateway
     */
    async deliverSyncedMessages(
        userId: string,
        gatewayId: string,
        messages: Message[]
    ): Promise<void> {
        if (messages.length === 0) return;

        const channel = PUBSUB_CHANNELS.gatewayMessages(gatewayId);

        // Send sync response
        await getPublisher().publish(channel, JSON.stringify({
            event: 'sync.response',
            data: {
                messages: messages.map(m => ({
                    messageId: m.messageId,
                    chatId: m.chatId,
                    senderId: m.senderId,
                    recipientType: m.recipientType,
                    messageType: m.messageType,
                    content: m.content,
                    timestamp: m.serverTimestamp.toISOString(),
                })),
                count: messages.length,
            },
            targetUserId: userId,
        }));

        logger.debug('Synced messages delivered', {
            userId: userId.slice(0, 8),
            count: messages.length,
        });
    }

    /**
     * Full sync flow: fetch, deliver, clear
     */
    async performFullSync(userId: string): Promise<SyncResult> {
        // Check if user is online
        const gatewayId = await getConnection(userId);

        if (!gatewayId) {
            logger.warn('Cannot sync - user offline', { userId: userId.slice(0, 8) });
            return { messages: [], count: 0 };
        }

        // Fetch messages
        const result = await this.syncMessages(userId);

        if (result.count > 0) {
            // Deliver to gateway
            await this.deliverSyncedMessages(userId, gatewayId, result.messages);

            // Clear queue after successful delivery
            await this.clearQueue(userId);
        }

        return result;
    }

    /**
     * Fetch messages from Cassandra by IDs
     */
    private async fetchMessages(messageIds: string[]): Promise<Message[]> {
        const messages: Message[] = [];

        // Process in batches to avoid query limits
        const batchSize = 100;

        for (let i = 0; i < messageIds.length; i += batchSize) {
            const batch = messageIds.slice(i, i + batchSize);

            // We need to query user_messages table since we have message IDs
            // but need to find chat_id for each
            for (const messageId of batch) {
                const result = await execute(
                    `SELECT * FROM user_messages WHERE message_id = ? ALLOW FILTERING`,
                    [parseTimeUuid(messageId)]
                );

                if (result.rowLength > 0) {
                    const row = result.first();

                    // Now fetch the full message
                    const messageResult = await execute(
                        `SELECT * FROM messages WHERE chat_id = ? AND message_id = ?`,
                        [row.chat_id, parseTimeUuid(messageId)]
                    );

                    if (messageResult.rowLength > 0) {
                        const msgRow = messageResult.first();
                        messages.push({
                            chatId: msgRow.chat_id.toString(),
                            messageId: msgRow.message_id.toString(),
                            senderId: msgRow.sender_id.toString(),
                            recipientId: msgRow.recipient_id.toString(),
                            recipientType: msgRow.recipient_type,
                            messageType: msgRow.message_type,
                            content: {
                                encryptedPayload: msgRow.encrypted_payload.toString('base64'),
                                iv: msgRow.iv.toString('base64'),
                                keyVersion: msgRow.key_version,
                            },
                            status: 'sent',
                            timestamp: new Date(msgRow.client_timestamp),
                            serverTimestamp: msgRow.server_timestamp,
                            requestId: msgRow.request_id,
                        });
                    }
                }
            }
        }

        return messages;
    }

    /**
     * Get queue size for a user (monitoring)
     */
    async getQueueSize(userId: string): Promise<number> {
        const queue = await getOfflineQueue(userId);
        return queue.length;
    }
}

export const offlineQueueService = new OfflineQueueService();
