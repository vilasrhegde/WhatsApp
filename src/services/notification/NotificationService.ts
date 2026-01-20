/**
 * Push Notification Service (Backend)
 * 
 * Sends FCM notifications for new messages
 */

import { logger } from '@shared/utils';

interface DeviceToken {
    userId: string;
    fcmToken: string;
    platform: 'android' | 'ios';
    createdAt: Date;
}

interface NotificationPayload {
    title: string;
    body: string;
    data?: Record<string, string>;
}

// In-memory storage (use PostgreSQL in production)
const deviceTokens = new Map<string, DeviceToken>();

export class NotificationService {
    private fcmServerKey: string;
    private fcmUrl = 'https://fcm.googleapis.com/fcm/send';

    constructor() {
        this.fcmServerKey = process.env.FCM_SERVER_KEY || '';

        if (!this.fcmServerKey) {
            logger.warn('FCM_SERVER_KEY not set - push notifications disabled');
        }
    }

    /**
     * Register a device token for a user
     */
    async registerToken(userId: string, fcmToken: string, platform: 'android' | 'ios'): Promise<void> {
        deviceTokens.set(userId, {
            userId,
            fcmToken,
            platform,
            createdAt: new Date(),
        });

        logger.info(`Registered FCM token for user ${userId} (${platform})`);
    }

    /**
     * Remove a device token
     */
    async removeToken(userId: string): Promise<void> {
        deviceTokens.delete(userId);
        logger.info(`Removed FCM token for user ${userId}`);
    }

    /**
     * Get device token for a user
     */
    getToken(userId: string): DeviceToken | undefined {
        return deviceTokens.get(userId);
    }

    /**
     * Send push notification to a user
     */
    async sendNotification(
        userId: string,
        payload: NotificationPayload
    ): Promise<boolean> {
        const device = deviceTokens.get(userId);

        if (!device) {
            logger.debug(`No FCM token found for user ${userId}`);
            return false;
        }

        if (!this.fcmServerKey) {
            logger.debug('FCM disabled - skipping notification');
            return false;
        }

        try {
            const response = await fetch(this.fcmUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `key=${this.fcmServerKey}`,
                },
                body: JSON.stringify({
                    to: device.fcmToken,
                    notification: {
                        title: payload.title,
                        body: payload.body,
                        sound: 'default',
                        badge: 1,
                        click_action: 'FLUTTER_NOTIFICATION_CLICK',
                    },
                    data: payload.data || {},
                    android: {
                        priority: 'high',
                        notification: {
                            channel_id: 'messages',
                            color: '#00a884',
                        },
                    },
                    apns: {
                        payload: {
                            aps: {
                                sound: 'default',
                                badge: 1,
                            },
                        },
                    },
                }),
            });

            if (!response.ok) {
                const error = await response.text();
                logger.error(`FCM error: ${error}`);
                return false;
            }

            const result = await response.json();

            if (result.failure > 0) {
                // Token may be invalid, remove it
                if (result.results?.[0]?.error === 'NotRegistered') {
                    await this.removeToken(userId);
                }
                return false;
            }

            logger.debug(`Push notification sent to ${userId}`);
            return true;
        } catch (error) {
            logger.error('Failed to send FCM notification:', error);
            return false;
        }
    }

    /**
     * Send new message notification
     */
    async notifyNewMessage(
        recipientId: string,
        senderName: string,
        messagePreview: string,
        chatId: string
    ): Promise<boolean> {
        // Truncate message preview
        const preview = messagePreview.length > 100
            ? messagePreview.substring(0, 100) + '...'
            : messagePreview;

        return this.sendNotification(recipientId, {
            title: senderName,
            body: preview,
            data: {
                type: 'new_message',
                chatId,
                senderId: senderName,
            },
        });
    }

    /**
     * Send group message notification
     */
    async notifyGroupMessage(
        recipientId: string,
        groupName: string,
        senderName: string,
        messagePreview: string,
        chatId: string
    ): Promise<boolean> {
        const preview = messagePreview.length > 100
            ? messagePreview.substring(0, 100) + '...'
            : messagePreview;

        return this.sendNotification(recipientId, {
            title: groupName,
            body: `${senderName}: ${preview}`,
            data: {
                type: 'group_message',
                chatId,
                groupName,
            },
        });
    }
}

// Singleton instance
export const notificationService = new NotificationService();
