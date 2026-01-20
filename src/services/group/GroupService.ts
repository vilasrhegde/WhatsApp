import { Kafka, Producer, Partitioners } from 'kafkajs';
import { execute, generateTimeUuid, parseTimeUuid } from '../../database/cassandra/connection.js';
import { getGroupMembers, getConnection, addToOfflineQueue, getPublisher, getRedis, setGroupMembers } from '../../database/redis/connection.js';
import { query as pgQuery } from '../../database/postgres/connection.js';
import { KAFKA_TOPICS } from '../../config/constants.js';
import { PUBSUB_CHANNELS } from '../../database/redis/schemas.js';
import { config } from '../../config/index.js';
import { createLogger } from '../../shared/utils.js';
import { MessageSendRequest } from '../../shared/types.js';

const logger = createLogger('GroupService');

let kafkaProducer: Producer | null = null;

export interface GroupMessageResult {
    success: boolean;
    messageId: string;
    groupId: string;
    memberCount: number;
    timestamp: Date;
}

/**
 * Group Service - Handles group message fan-out via Kafka
 * 
 * Flow:
 * 1. Receive group message
 * 2. Store message in Cassandra (once)
 * 3. Get group members from Redis cache (or PostgreSQL)
 * 4. Publish N fan-out jobs to Kafka
 * 5. Fan-Out Workers deliver to individual members
 */
export class GroupService {

    /**
     * Initialize Kafka producer
     */
    async initialize(): Promise<void> {
        const kafka = new Kafka({
            clientId: config.kafka.clientId,
            brokers: config.kafka.brokers,
        });

        kafkaProducer = kafka.producer({
            createPartitioner: Partitioners.DefaultPartitioner,
        });

        await kafkaProducer.connect();
        logger.info('Kafka producer connected');
    }

    /**
     * Send a message to a group
     */
    async sendGroupMessage(request: MessageSendRequest): Promise<GroupMessageResult> {
        const { sender_id, recipient_id: groupId, message_type, timestamp, content, request_id } = request;

        const messageId = generateTimeUuid();
        const serverTimestamp = new Date();

        logger.debug('Processing group message', {
            groupId: groupId.slice(0, 8),
            sender: sender_id.slice(0, 8),
            messageId: messageId.toString(),
        });

        // Store message in Cassandra (using groupId as chatId)
        await this.storeGroupMessage({
            chatId: groupId,
            messageId: messageId.toString(),
            senderId: sender_id,
            recipientId: groupId,
            recipientType: 'group',
            messageType: message_type,
            content: {
                encryptedPayload: content.encrypted_payload,
                iv: content.iv,
                keyVersion: content.key_version,
            },
            serverTimestamp,
            clientTimestamp: timestamp,
            requestId: request_id,
        });

        // Get group members
        let members = await getGroupMembers(groupId);

        // If cache miss, load from PostgreSQL
        if (members.length === 0) {
            members = await this.loadGroupMembersFromDB(groupId);
            if (members.length > 0) {
                await setGroupMembers(groupId, members);
            }
        }

        // Filter out the sender
        const recipients = members.filter(m => m !== sender_id);

        if (recipients.length === 0) {
            logger.warn('No recipients for group message', { groupId });
            return {
                success: true,
                messageId: messageId.toString(),
                groupId,
                memberCount: 0,
                timestamp: serverTimestamp,
            };
        }

        // Publish fan-out jobs to Kafka
        await this.publishFanOutJobs(groupId, messageId.toString(), sender_id, recipients, content, message_type, serverTimestamp);

        logger.debug('Group message fan-out initiated', {
            groupId: groupId.slice(0, 8),
            recipientCount: recipients.length,
        });

        return {
            success: true,
            messageId: messageId.toString(),
            groupId,
            memberCount: recipients.length,
            timestamp: serverTimestamp,
        };
    }

    /**
     * Store group message in Cassandra
     */
    private async storeGroupMessage(message: {
        chatId: string;
        messageId: string;
        senderId: string;
        recipientId: string;
        recipientType: string;
        messageType: string;
        content: { encryptedPayload: string; iv: string; keyVersion: number };
        serverTimestamp: Date;
        clientTimestamp: number;
        requestId: string;
    }): Promise<void> {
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
            message.clientTimestamp,
            message.requestId,
        ]);
    }

    /**
     * Load group members from PostgreSQL
     */
    private async loadGroupMembersFromDB(groupId: string): Promise<string[]> {
        const result = await pgQuery<{ user_id: string }>(
            'SELECT user_id FROM group_members WHERE group_id = $1',
            [groupId]
        );
        return result.rows.map(row => row.user_id);
    }

    /**
     * Publish fan-out jobs to Kafka
     */
    private async publishFanOutJobs(
        groupId: string,
        messageId: string,
        senderId: string,
        recipients: string[],
        content: { encrypted_payload: string; iv: string; key_version: number },
        messageType: string,
        timestamp: Date
    ): Promise<void> {
        if (!kafkaProducer) {
            throw new Error('Kafka producer not initialized');
        }

        const messages = recipients.map(recipientId => ({
            key: recipientId,
            value: JSON.stringify({
                type: 'group_message',
                groupId,
                messageId,
                senderId,
                recipientId,
                content,
                messageType,
                timestamp: timestamp.toISOString(),
            }),
        }));

        await kafkaProducer.send({
            topic: KAFKA_TOPICS.GROUP_FANOUT,
            messages,
        });
    }

    /**
     * Create a new group
     */
    async createGroup(
        name: string,
        createdBy: string,
        initialMembers: string[]
    ): Promise<{ groupId: string }> {
        const result = await pgQuery<{ id: string }>(
            `INSERT INTO groups (name, created_by) VALUES ($1, $2) RETURNING id`,
            [name, createdBy]
        );

        const groupId = result.rows[0].id;

        // Add creator as admin
        await pgQuery(
            `INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'admin')`,
            [groupId, createdBy]
        );

        // Add initial members
        for (const memberId of initialMembers) {
            if (memberId !== createdBy) {
                await pgQuery(
                    `INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'member')`,
                    [groupId, memberId]
                );
            }
        }

        // Cache members in Redis
        await setGroupMembers(groupId, [createdBy, ...initialMembers.filter(m => m !== createdBy)]);

        logger.info('Group created', { groupId, memberCount: initialMembers.length + 1 });

        return { groupId };
    }

    /**
     * Add member to group
     */
    async addMember(groupId: string, userId: string, addedBy: string): Promise<void> {
        // Check if adder is admin
        const adminCheck = await pgQuery(
            `SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2`,
            [groupId, addedBy]
        );

        if (adminCheck.rows.length === 0 || adminCheck.rows[0].role !== 'admin') {
            throw new Error('Only admins can add members');
        }

        await pgQuery(
            `INSERT INTO group_members (group_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [groupId, userId]
        );

        // Update cache
        const members = await this.loadGroupMembersFromDB(groupId);
        await setGroupMembers(groupId, members);

        logger.info('Member added to group', { groupId, userId });
    }

    /**
     * Get group info
     */
    async getGroup(groupId: string): Promise<{
        id: string;
        name: string;
        members: Array<{ userId: string; role: string }>;
    } | null> {
        const groupResult = await pgQuery<{ id: string; name: string }>(
            'SELECT id, name FROM groups WHERE id = $1',
            [groupId]
        );

        if (groupResult.rows.length === 0) return null;

        const membersResult = await pgQuery<{ user_id: string; role: string }>(
            'SELECT user_id, role FROM group_members WHERE group_id = $1',
            [groupId]
        );

        return {
            id: groupResult.rows[0].id,
            name: groupResult.rows[0].name,
            members: membersResult.rows.map(r => ({ userId: r.user_id, role: r.role })),
        };
    }

    /**
     * Shutdown Kafka producer
     */
    async shutdown(): Promise<void> {
        if (kafkaProducer) {
            await kafkaProducer.disconnect();
            kafkaProducer = null;
            logger.info('Kafka producer disconnected');
        }
    }
}

export const groupService = new GroupService();
