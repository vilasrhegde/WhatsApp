import { Kafka, Consumer, EachMessagePayload } from 'kafkajs';
import { getConnection, addToOfflineQueue, getPublisher } from '../database/redis/connection.js';
import { KAFKA_TOPICS } from '../config/constants.js';
import { PUBSUB_CHANNELS } from '../database/redis/schemas.js';
import { config } from '../config/index.js';
import { createLogger, sleep } from '../shared/utils.js';

const logger = createLogger('FanOutWorker');

interface FanOutMessage {
    type: 'group_message';
    groupId: string;
    messageId: string;
    senderId: string;
    recipientId: string;
    content: {
        encrypted_payload: string;
        iv: string;
        key_version: number;
    };
    messageType: string;
    timestamp: string;
}

/**
 * Fan-Out Worker - Distributes group messages to individual users
 * 
 * Consumes from Kafka topic and:
 * 1. Checks if recipient is online
 * 2. If online: routes to their gateway via Redis pub/sub
 * 3. If offline: adds to offline queue
 */
export class FanOutWorker {
    private consumer: Consumer | null = null;
    private running = false;

    /**
     * Start the worker
     */
    async start(): Promise<void> {
        const kafka = new Kafka({
            clientId: `${config.kafka.clientId}-fanout-worker`,
            brokers: config.kafka.brokers,
        });

        this.consumer = kafka.consumer({
            groupId: `${config.kafka.groupId}-fanout`,
        });

        await this.consumer.connect();
        await this.consumer.subscribe({
            topic: KAFKA_TOPICS.GROUP_FANOUT,
            fromBeginning: false,
        });

        this.running = true;

        await this.consumer.run({
            eachMessage: async (payload) => {
                await this.processMessage(payload);
            },
        });

        logger.info('Fan-Out Worker started');
    }

    /**
     * Process individual fan-out message
     */
    private async processMessage(payload: EachMessagePayload): Promise<void> {
        const { topic, partition, message } = payload;

        try {
            if (!message.value) return;

            const data: FanOutMessage = JSON.parse(message.value.toString());

            logger.debug('Processing fan-out message', {
                messageId: data.messageId.slice(0, 8),
                recipient: data.recipientId.slice(0, 8),
            });

            // Check if recipient is online
            const gatewayId = await getConnection(data.recipientId);

            if (gatewayId) {
                // Route to recipient's gateway
                const channel = PUBSUB_CHANNELS.gatewayMessages(gatewayId);
                await getPublisher().publish(channel, JSON.stringify({
                    event: 'message.new',
                    data: {
                        messageId: data.messageId,
                        chatId: data.groupId,
                        senderId: data.senderId,
                        messageType: data.messageType,
                        content: data.content,
                        timestamp: data.timestamp,
                        isGroup: true,
                    },
                    targetUserId: data.recipientId,
                }));

                logger.debug('Message routed to online recipient', {
                    recipient: data.recipientId.slice(0, 8),
                });
            } else {
                // Add to offline queue
                await addToOfflineQueue(data.recipientId, data.messageId);

                logger.debug('Message queued for offline recipient', {
                    recipient: data.recipientId.slice(0, 8),
                });
            }
        } catch (error: any) {
            logger.error('Error processing fan-out message', {
                error: error.message,
                partition,
                offset: message.offset,
            });

            // TODO: Send to dead letter queue
        }
    }

    /**
     * Stop the worker
     */
    async stop(): Promise<void> {
        this.running = false;

        if (this.consumer) {
            await this.consumer.disconnect();
            this.consumer = null;
        }

        logger.info('Fan-Out Worker stopped');
    }
}

export const fanOutWorker = new FanOutWorker();
