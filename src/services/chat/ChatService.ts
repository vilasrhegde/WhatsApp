import { execute, generateTimeUuid, parseTimeUuid } from '../../database/cassandra/connection.js';
import {
    getConnection,
    addToOfflineQueue,
    getPublisher
} from '../../database/redis/connection.js';
import { PUBSUB_CHANNELS } from '../../database/redis/schemas.js';
import { createLogger, generateChatId } from '../../shared/utils.js';
import { Message, MessageSendRequest, EncryptedContent } from '../../shared/types.js';
import { config } from '../../config/index.js';

const logger = createLogger('ChatService');

export interface SendMessageResult {
    success: boolean;
    messageId: string;
    chatId: string;
    status: 'sent' | 'queued';
    timestamp: Date;
}

/**
 * Chat Service - Handles 1-on-1 message routing
 * 
 * Flow:
 * 1. Validate incoming message
 * 2. Generate chat ID and message ID
 * 3. Store encrypted message in Cassandra
 * 4. Check if recipient is online (Redis lookup)
 * 5. If online: route to recipient's gateway
 * 6. If offline: add to offline queue
 */
export class ChatService {

    /**
     * Send a message to an individual recipient
     */
    async sendMessage(request: MessageSendRequest): Promise<SendMessageResult> {
        const { sender_id, recipient_id, message_type, timestamp, content, request_id } = request;

        // Generate IDs
        const chatId = generateChatId(sender_id, recipient_id);
        const messageId = generateTimeUuid();
        const serverTimestamp = new Date();

        logger.debug('Processing message', {
            chatId,
            messageId: messageId.toString(),
            sender: sender_id.slice(0, 8)
        });

        // Check for duplicate (idempotency)
        const existing = await this.findByRequestId(request_id);
        if (existing) {
            logger.info('Duplicate message detected', { request_id });
            return {
                success: true,
                messageId: existing.messageId,
                chatId: existing.chatId,
                status: 'sent',
                timestamp: existing.serverTimestamp,
            };
        }

        // Store message in Cassandra
        await this.storeMessage({
            chatId,
            messageId: messageId.toString(),
            senderId: sender_id,
            recipientId: recipient_id,
            recipientType: 'individual',
            messageType: message_type,
            content: {
                encryptedPayload: content.encrypted_payload,
                iv: content.iv,
                keyVersion: content.key_version,
            },
            status: 'sent',
            timestamp: new Date(timestamp),
            serverTimestamp,
            requestId: request_id,
        });

        // Update user message timeline
        await this.updateUserTimeline(sender_id, messageId.toString(), chatId, sender_id, message_type, true);
        await this.updateUserTimeline(recipient_id, messageId.toString(), chatId, sender_id, message_type, false);

        // Check recipient connection status
        const recipientGateway = await getConnection(recipient_id);

        if (recipientGateway) {
            // Recipient is online - route message
            await this.routeToGateway(recipientGateway, {
                event: 'message.new',
                data: {
                    messageId: messageId.toString(),
                    chatId,
                    senderId: sender_id,
                    messageType: message_type,
                    content,
                    timestamp: serverTimestamp.toISOString(),
                },
                targetUserId: recipient_id,
            });

            logger.debug('Message routed to online recipient', {
                recipient: recipient_id.slice(0, 8),
                gateway: recipientGateway
            });

            return {
                success: true,
                messageId: messageId.toString(),
                chatId,
                status: 'sent',
                timestamp: serverTimestamp,
            };
        } else {
            // Recipient is offline - queue for later
            await addToOfflineQueue(recipient_id, messageId.toString());

            logger.debug('Message queued for offline recipient', {
                recipient: recipient_id.slice(0, 8)
            });

            return {
                success: true,
                messageId: messageId.toString(),
                chatId,
                status: 'queued',
                timestamp: serverTimestamp,
            };
        }
    }

    /**
     * Store message in Cassandra
     */
    private async storeMessage(message: Message): Promise<void> {
        const query = `
      INSERT INTO messages (
        chat_id, message_id, sender_id, recipient_id, recipient_type,
        message_type, encrypted_payload, iv, key_version,
        server_timestamp, client_timestamp, request_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

        await execute(query, [
            message.chatId,
            parseTimeUuid(message.messageId),
            message.senderId,
            message.recipientId,
            message.recipientType,
            message.messageType,
            Buffer.from(message.content.encryptedPayload, 'base64'),
            Buffer.from(message.content.iv, 'base64'),
            message.content.keyVersion,
            message.serverTimestamp,
            message.timestamp.getTime(),
            message.requestId,
        ]);
    }

    /**
     * Update user's message timeline
     */
    private async updateUserTimeline(
        userId: string,
        messageId: string,
        chatId: string,
        senderId: string,
        messageType: string,
        isSender: boolean
    ): Promise<void> {
        const query = `
      INSERT INTO user_messages (
        user_id, message_id, chat_id, sender_id, message_type, is_sender, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

        await execute(query, [
            userId,
            parseTimeUuid(messageId),
            chatId,
            senderId,
            messageType,
            isSender,
            new Date(),
        ]);
    }

    /**
     * Find message by request ID (for idempotency)
     */
    private async findByRequestId(requestId: string): Promise<{ messageId: string; chatId: string; serverTimestamp: Date } | null> {
        const query = 'SELECT message_id, chat_id, server_timestamp FROM messages WHERE request_id = ? LIMIT 1 ALLOW FILTERING';
        const result = await execute(query, [requestId]);

        if (result.rowLength === 0) return null;

        const row = result.first();
        return {
            messageId: row.message_id.toString(),
            chatId: row.chat_id.toString(),
            serverTimestamp: row.server_timestamp,
        };
    }

    /**
     * Route message to a specific gateway via Redis pub/sub
     */
    private async routeToGateway(
        gatewayId: string,
        message: { event: string; data: any; targetUserId: string }
    ): Promise<void> {
        const channel = PUBSUB_CHANNELS.gatewayMessages(gatewayId);
        await getPublisher().publish(channel, JSON.stringify(message));
    }

    /**
     * Get messages for a chat (with pagination)
     */
    async getChatMessages(
        chatId: string,
        limit: number = 50,
        beforeMessageId?: string
    ): Promise<Message[]> {
        let query: string;
        let params: any[];

        if (beforeMessageId) {
            query = `
        SELECT * FROM messages 
        WHERE chat_id = ? AND message_id < ? 
        ORDER BY message_id DESC 
        LIMIT ?
      `;
            params = [chatId, parseTimeUuid(beforeMessageId), limit];
        } else {
            query = `
        SELECT * FROM messages 
        WHERE chat_id = ? 
        ORDER BY message_id DESC 
        LIMIT ?
      `;
            params = [chatId, limit];
        }

        const result = await execute(query, params);

        return result.rows.map((row) => ({
            chatId: row.chat_id.toString(),
            messageId: row.message_id.toString(),
            senderId: row.sender_id.toString(),
            recipientId: row.recipient_id.toString(),
            recipientType: row.recipient_type,
            messageType: row.message_type,
            content: {
                encryptedPayload: row.encrypted_payload.toString('base64'),
                iv: row.iv.toString('base64'),
                keyVersion: row.key_version,
            },
            status: 'sent',
            timestamp: new Date(row.client_timestamp),
            serverTimestamp: row.server_timestamp,
            requestId: row.request_id,
        }));
    }
}

// Singleton instance
export const chatService = new ChatService();
