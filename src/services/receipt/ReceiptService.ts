import { execute, parseTimeUuid } from '../../database/cassandra/connection.js';
import { getConnection, getPublisher } from '../../database/redis/connection.js';
import { PUBSUB_CHANNELS } from '../../database/redis/schemas.js';
import { createLogger } from '../../shared/utils.js';
import { MessageReceipt } from '../../shared/types.js';
import { MESSAGE_STATUS } from '../../config/constants.js';

const logger = createLogger('ReceiptService');

/**
 * Receipt Service - Message delivery and read status tracking
 * 
 * Status flow:
 * 1. sent: Message stored on server
 * 2. delivered: Message received by recipient's device
 * 3. read: Message seen by recipient
 */
export class ReceiptService {

    /**
     * Mark message as delivered
     * Called when recipient's gateway receives the message
     */
    async markDelivered(
        messageId: string,
        recipientId: string,
        senderId: string,
        chatId: string
    ): Promise<void> {
        await this.updateStatus(messageId, recipientId, 'delivered');
        await this.notifySender(senderId, messageId, chatId, 'delivered');

        logger.debug('Message marked delivered', {
            messageId: messageId.slice(0, 8),
            recipient: recipientId.slice(0, 8)
        });
    }

    /**
     * Mark message as read
     * Called when client sends read acknowledgment
     */
    async markRead(
        messageId: string,
        recipientId: string,
        senderId: string,
        chatId: string
    ): Promise<void> {
        await this.updateStatus(messageId, recipientId, 'read');
        await this.notifySender(senderId, messageId, chatId, 'read');

        logger.debug('Message marked read', {
            messageId: messageId.slice(0, 8),
            recipient: recipientId.slice(0, 8)
        });
    }

    /**
     * Mark multiple messages as read (batch)
     */
    async markMultipleRead(
        receipts: Array<{
            messageId: string;
            senderId: string;
            chatId: string;
        }>,
        recipientId: string
    ): Promise<void> {
        for (const receipt of receipts) {
            await this.markRead(receipt.messageId, recipientId, receipt.senderId, receipt.chatId);
        }
    }

    /**
     * Update message status in Cassandra
     */
    private async updateStatus(
        messageId: string,
        recipientId: string,
        status: 'delivered' | 'read'
    ): Promise<void> {
        const query = `
      INSERT INTO message_status (message_id, recipient_id, status, updated_at)
      VALUES (?, ?, ?, ?)
    `;

        await execute(query, [
            parseTimeUuid(messageId),
            recipientId,
            status,
            new Date(),
        ]);
    }

    /**
     * Notify sender about receipt status
     */
    private async notifySender(
        senderId: string,
        messageId: string,
        chatId: string,
        status: 'delivered' | 'read'
    ): Promise<void> {
        // Check if sender is online
        const senderGateway = await getConnection(senderId);

        if (senderGateway) {
            // Route receipt to sender's gateway
            const channel = PUBSUB_CHANNELS.gatewayMessages(senderGateway);
            await getPublisher().publish(channel, JSON.stringify({
                event: 'message.receipt',
                data: {
                    messageId,
                    chatId,
                    status,
                    timestamp: new Date().toISOString(),
                },
                targetUserId: senderId,
            }));
        }
        // If offline, receipts will be synced when sender comes online
    }

    /**
     * Get message status
     */
    async getStatus(messageId: string): Promise<Map<string, 'sent' | 'delivered' | 'read'>> {
        const result = await execute(
            'SELECT recipient_id, status FROM message_status WHERE message_id = ?',
            [parseTimeUuid(messageId)]
        );

        const statusMap = new Map<string, 'sent' | 'delivered' | 'read'>();
        for (const row of result.rows) {
            statusMap.set(row.recipient_id.toString(), row.status);
        }

        return statusMap;
    }

    /**
     * Get all receipts for messages in a chat since a timestamp
     */
    async getReceiptsSince(
        chatId: string,
        sinceMessageId: string
    ): Promise<MessageReceipt[]> {
        // Get messages since the given message ID
        const messagesQuery = `
      SELECT message_id FROM messages 
      WHERE chat_id = ? AND message_id >= ?
    `;

        const messagesResult = await execute(messagesQuery, [
            chatId,
            parseTimeUuid(sinceMessageId),
        ]);

        const receipts: MessageReceipt[] = [];

        for (const row of messagesResult.rows) {
            const statusResult = await execute(
                'SELECT recipient_id, status, updated_at FROM message_status WHERE message_id = ?',
                [row.message_id]
            );

            for (const statusRow of statusResult.rows) {
                if (statusRow.status === 'delivered' || statusRow.status === 'read') {
                    receipts.push({
                        messageId: row.message_id.toString(),
                        chatId,
                        status: statusRow.status,
                        userId: statusRow.recipient_id.toString(),
                        timestamp: statusRow.updated_at,
                    });
                }
            }
        }

        return receipts;
    }
}

export const receiptService = new ReceiptService();
