/**
 * Main App Entry Point
 */

import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useStore } from './src/store';
import { useWebSocket } from './src/hooks/useWebSocket';
import { registerForPushNotifications } from './src/services/notifications';

// Screens
import LoginScreen from './src/screens/LoginScreen';
import ServerConfigScreen from './src/screens/ServerConfigScreen';
import ChatListScreen from './src/screens/ChatListScreen';
import ChatScreen from './src/screens/ChatScreen';
import SearchScreen from './src/screens/SearchScreen';

const Stack = createNativeStackNavigator();

// Dark theme
const DarkTheme = {
    ...DefaultTheme,
    colors: {
        ...DefaultTheme.colors,
        background: '#111b21',
        card: '#202c33',
        text: '#e9edef',
        border: '#2a3942',
        primary: '#00a884',
    },
};

function AppNavigator() {
    const { isAuthenticated, serverUrl } = useStore();
    useWebSocket();

    // Setup push notifications
    useEffect(() => {
        registerForPushNotifications();
    }, []);

    return (
        <Stack.Navigator
            screenOptions={{
                headerStyle: { backgroundColor: '#202c33' },
                headerTintColor: '#e9edef',
                headerTitleStyle: { fontWeight: '600' },
            }}
        >
            {!serverUrl || serverUrl === 'ws://192.168.1.100:3000' ? (
                <Stack.Screen
                    name="ServerConfig"
                    component={ServerConfigScreen}
                    options={{ title: 'Server Setup' }}
                />
            ) : !isAuthenticated ? (
                <Stack.Screen
                    name="Login"
                    component={LoginScreen}
                    options={{ title: 'WhatsApp Clone' }}
                />
            ) : (
                <>
                    <Stack.Screen
                        name="ChatList"
                        component={ChatListScreen}
                        options={{ title: 'Chats' }}
                    />
                    <Stack.Screen
                        name="Chat"
                        component={ChatScreen}
                        options={{ title: '' }}
                    />
                    <Stack.Screen
                        name="Search"
                        component={SearchScreen}
                        options={{ title: 'Search Messages' }}
                    />
                </>
            )}
        </Stack.Navigator>
    );
}

export default function App() {
    return (
        <NavigationContainer theme={DarkTheme}>
            <StatusBar style="light" />
            <AppNavigator />
        </NavigationContainer>
    );
}
