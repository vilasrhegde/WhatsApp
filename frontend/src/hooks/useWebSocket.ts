/**
 * WebSocket Hook
 * 
 * Manages WebSocket connection to the backend
 * Handles reconnection, message routing, and state updates
 */

import { useEffect, useRef, useCallback } from 'react';
import { useStore } from '../store';

const WS_URL = 'ws://localhost:3000/ws';

interface WSMessage {
    event: string;
    data: any;
    requestId?: string;
}

export function useWebSocket() {
    const wsRef = useRef<WebSocket | null>(null);
    const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const reconnectAttempts = useRef(0);

    const {
        token,
        isAuthenticated,
        setConnected,
        setConnecting,
        addMessage,
        updateMessageStatus,
        setTyping,
        updatePresence,
    } = useStore();

    const connect = useCallback(() => {
        if (!token || wsRef.current?.readyState === WebSocket.OPEN) return;

        setConnecting(true);

        const ws = new WebSocket(`${WS_URL}?token=${token}`);
        wsRef.current = ws;

        ws.onopen = () => {
            console.log('WebSocket connected');
            setConnected(true);
            reconnectAttempts.current = 0;

            // Request sync
            send({ event: 'sync.request', data: {} });
        };

        ws.onmessage = (event) => {
            try {
                const message: WSMessage = JSON.parse(event.data);
                handleMessage(message);
            } catch (error) {
                console.error('Failed to parse WebSocket message:', error);
            }
        };

        ws.onclose = (event) => {
            console.log('WebSocket closed:', event.code, event.reason);
            setConnected(false);
            wsRef.current = null;

            // Reconnect with exponential backoff
            if (isAuthenticated && reconnectAttempts.current < 5) {
                const delay = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 30000);
                reconnectTimeoutRef.current = setTimeout(() => {
                    reconnectAttempts.current++;
                    connect();
                }, delay);
            }
        };

        ws.onerror = (error) => {
            console.error('WebSocket error:', error);
        };
    }, [token, isAuthenticated, setConnected, setConnecting]);

    const disconnect = useCallback(() => {
        if (reconnectTimeoutRef.current) {
            clearTimeout(reconnectTimeoutRef.current);
        }
        if (wsRef.current) {
            wsRef.current.close();
            wsRef.current = null;
        }
        setConnected(false);
    }, [setConnected]);

    const send = useCallback((message: WSMessage) => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify(message));
        } else {
            console.warn('WebSocket not connected');
        }
    }, []);

    const handleMessage = useCallback((message: WSMessage) => {
        const { event, data } = message;

        switch (event) {
            case 'connected':
                console.log('Connected to gateway:', data.gatewayId);
                break;

            case 'message.new':
                addMessage(data.chatId, {
                    id: data.messageId,
                    chatId: data.chatId,
                    senderId: data.senderId,
                    content: data.content?.encrypted_payload || '[Encrypted]',
                    timestamp: new Date(data.timestamp),
                    status: 'delivered',
                    type: data.messageType,
                });
                // Send delivery ACK
                send({
                    event: 'message.ack',
                    data: {
                        messageId: data.messageId,
                        chatId: data.chatId,
                        senderId: data.senderId,
                        status: 'delivered',
                    },
                });
                break;

            case 'message.ack':
                updateMessageStatus(data.chatId || '', data.messageId, data.status);
                break;

            case 'message.receipt':
                updateMessageStatus(data.chatId, data.messageId, data.status);
                break;

            case 'typing.indicator':
                setTyping(data.chatId, data.userId, data.isTyping);
                break;

            case 'presence.update':
                updatePresence({
                    userId: data.userId,
                    status: data.status,
                    lastSeen: data.lastSeen ? new Date(data.lastSeen) : undefined,
                });
                break;

            case 'sync.response':
                // Handle offline message sync
                if (data.messages) {
                    data.messages.forEach((msg: any) => {
                        addMessage(msg.chatId, {
                            id: msg.messageId,
                            chatId: msg.chatId,
                            senderId: msg.senderId,
                            content: msg.content?.encrypted_payload || '[Encrypted]',
                            timestamp: new Date(msg.timestamp),
                            status: 'delivered',
                            type: msg.messageType,
                        });
                    });
                }
                break;

            case 'error':
                console.error('Server error:', data.code, data.message);
                break;

            default:
                console.log('Unknown event:', event, data);
        }
    }, [addMessage, updateMessageStatus, setTyping, updatePresence, send]);

    // Connect when authenticated
    useEffect(() => {
        if (isAuthenticated && token) {
            connect();
        }
        return () => disconnect();
    }, [isAuthenticated, token, connect, disconnect]);

    // Send message helper
    const sendMessage = useCallback((
        recipientId: string,
        recipientType: 'individual' | 'group',
        content: string,
        messageType: string = 'text'
    ) => {
        const { user } = useStore.getState();
        if (!user) return null;

        const requestId = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

        send({
            event: 'message.send',
            data: {
                sender_id: user.id,
                recipient_id: recipientId,
                recipient_type: recipientType,
                message_type: messageType,
                timestamp: Date.now(),
                content: {
                    encrypted_payload: btoa(content), // Base64 encode (simplified)
                    iv: btoa(Math.random().toString()),
                    key_version: 1,
                },
                request_id: requestId,
            },
            requestId,
        });

        return requestId;
    }, [send]);

    // Typing indicator helpers
    const startTyping = useCallback((chatId: string) => {
        send({ event: 'typing.start', data: { chatId } });
    }, [send]);

    const stopTyping = useCallback((chatId: string) => {
        send({ event: 'typing.stop', data: { chatId } });
    }, [send]);

    // Mark messages as read
    const markAsRead = useCallback((messageId: string, chatId: string, senderId: string) => {
        send({
            event: 'message.ack',
            data: { messageId, chatId, senderId, status: 'read' },
        });
    }, [send]);

    return {
        send,
        sendMessage,
        startTyping,
        stopTyping,
        markAsRead,
        connect,
        disconnect,
    };
}
