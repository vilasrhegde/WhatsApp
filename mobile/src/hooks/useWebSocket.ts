/**
 * WebSocket Hook for Mobile
 */

import { useEffect, useRef, useCallback } from 'react';
import { useStore } from '../store';

interface WSMessage {
    event: string;
    data: any;
}

export function useWebSocket() {
    const wsRef = useRef<WebSocket | null>(null);
    const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    const {
        serverUrl,
        token,
        isAuthenticated,
        setConnected,
        addMessage,
        updateMessageStatus,
    } = useStore();

    const connect = useCallback(() => {
        if (!token || wsRef.current?.readyState === WebSocket.OPEN) return;

        const wsUrl = serverUrl.replace('http', 'ws') + `/ws?token=${token}`;
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
            console.log('WebSocket connected');
            setConnected(true);

            // Request sync
            ws.send(JSON.stringify({ event: 'sync.request', data: {} }));
        };

        ws.onmessage = (event) => {
            try {
                const message: WSMessage = JSON.parse(event.data);
                handleMessage(message);
            } catch (error) {
                console.error('Failed to parse message:', error);
            }
        };

        ws.onclose = () => {
            console.log('WebSocket closed');
            setConnected(false);
            wsRef.current = null;

            // Reconnect after 3 seconds
            if (isAuthenticated) {
                reconnectTimeoutRef.current = setTimeout(() => {
                    connect();
                }, 3000);
            }
        };

        ws.onerror = (error) => {
            console.error('WebSocket error:', error);
        };
    }, [serverUrl, token, isAuthenticated, setConnected]);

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
        }
    }, []);

    const handleMessage = useCallback((message: WSMessage) => {
        const { event, data } = message;

        switch (event) {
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

            case 'message.receipt':
                updateMessageStatus(data.chatId, data.messageId, data.status);
                break;

            case 'sync.response':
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
        }
    }, [addMessage, updateMessageStatus, send]);

    useEffect(() => {
        if (isAuthenticated && token) {
            connect();
        }
        return () => disconnect();
    }, [isAuthenticated, token, connect, disconnect]);

    const sendMessage = useCallback((
        recipientId: string,
        recipientType: 'individual' | 'group',
        content: string
    ) => {
        const { user } = useStore.getState();
        if (!user) return;

        send({
            event: 'message.send',
            data: {
                sender_id: user.id,
                recipient_id: recipientId,
                recipient_type: recipientType,
                message_type: 'text',
                timestamp: Date.now(),
                content: {
                    encrypted_payload: btoa(content),
                    iv: btoa(Math.random().toString()),
                    key_version: 1,
                },
                request_id: `req_${Date.now()}`,
            },
        });
    }, [send]);

    return { send, sendMessage, connect, disconnect };
}
