/**
 * Push Notification Service
 * Handles FCM registration and notifications
 */

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { useStore } from '../store';

// Configure notification handler
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
    }),
});

/**
 * Register for push notifications
 */
export async function registerForPushNotifications(): Promise<string | null> {
    let token: string | null = null;

    if (Platform.OS === 'android') {
        // Set notification channel for Android
        await Notifications.setNotificationChannelAsync('messages', {
            name: 'Messages',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#00a884',
        });
    }

    if (Device.isDevice) {
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }

        if (finalStatus !== 'granted') {
            console.log('Failed to get push notification permission');
            return null;
        }

        try {
            const pushToken = await Notifications.getExpoPushTokenAsync({
                projectId: 'your-project-id', // Replace with your Expo project ID
            });
            token = pushToken.data;

            // Store token in app state
            useStore.getState().setFcmToken(token);

            console.log('Push token:', token);
        } catch (error) {
            console.error('Error getting push token:', error);
        }
    } else {
        console.log('Push notifications require a physical device');
    }

    return token;
}

/**
 * Send push token to backend
 */
export async function registerTokenWithServer(token: string, serverUrl: string): Promise<void> {
    try {
        const { token: authToken, user } = useStore.getState();

        if (!authToken || !user) return;

        const response = await fetch(`${serverUrl.replace('ws', 'http')}/api/users/fcm-token`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${authToken}`,
            },
            body: JSON.stringify({
                userId: user.id,
                fcmToken: token,
                platform: Platform.OS,
            }),
        });

        if (!response.ok) {
            throw new Error('Failed to register FCM token');
        }

        console.log('FCM token registered with server');
    } catch (error) {
        console.error('Error registering FCM token:', error);
    }
}

/**
 * Handle received notification
 */
export function setupNotificationListeners() {
    // Handle notification received while app is in foreground
    const foregroundSubscription = Notifications.addNotificationReceivedListener(notification => {
        console.log('Notification received:', notification);
    });

    // Handle notification tap
    const responseSubscription = Notifications.addNotificationResponseReceivedListener(response => {
        const data = response.notification.request.content.data;
        console.log('Notification tapped:', data);

        // Navigate to chat if chatId is present
        if (data.chatId) {
            // Navigation would be handled here
        }
    });

    return () => {
        foregroundSubscription.remove();
        responseSubscription.remove();
    };
}

/**
 * Schedule local notification (for testing)
 */
export async function scheduleLocalNotification(title: string, body: string, data?: any) {
    await Notifications.scheduleNotificationAsync({
        content: {
            title,
            body,
            data,
            sound: 'default',
        },
        trigger: { seconds: 1 },
    });
}
