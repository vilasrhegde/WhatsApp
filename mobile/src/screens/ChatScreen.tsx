/**
 * Chat Screen with Messages
 */

import React, { useState, useRef, useEffect } from 'react';
import {
    View,
    Text,
    FlatList,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    KeyboardAvoidingView,
    Platform,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useStore, Message } from '../store';
import { useWebSocket } from '../hooks/useWebSocket';

// Demo messages
const DEMO_MESSAGES: Record<string, Message[]> = {
    'chat-1': [
        { id: '1', chatId: 'chat-1', senderId: 'user-alice', content: 'Hey there! 👋', timestamp: new Date(Date.now() - 1000 * 60 * 60), status: 'read', type: 'text' },
        { id: '2', chatId: 'chat-1', senderId: 'me', content: 'Hi Alice! How are you?', timestamp: new Date(Date.now() - 1000 * 60 * 55), status: 'read', type: 'text' },
        { id: '3', chatId: 'chat-1', senderId: 'user-alice', content: "I'm doing great! Just finished the project.", timestamp: new Date(Date.now() - 1000 * 60 * 50), status: 'read', type: 'text' },
        { id: '4', chatId: 'chat-1', senderId: 'me', content: "That's awesome! 🎉", timestamp: new Date(Date.now() - 1000 * 60 * 45), status: 'read', type: 'text' },
        { id: '5', chatId: 'chat-1', senderId: 'user-alice', content: 'Hey! How are you doing?', timestamp: new Date(Date.now() - 1000 * 60 * 5), status: 'read', type: 'text' },
    ],
    'chat-2': [
        { id: '1', chatId: 'chat-2', senderId: 'user-bob', content: 'Are you free tomorrow?', timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2), status: 'read', type: 'text' },
        { id: '2', chatId: 'chat-2', senderId: 'me', content: 'Let me check my schedule', timestamp: new Date(Date.now() - 1000 * 60 * 60), status: 'delivered', type: 'text' },
        { id: '3', chatId: 'chat-2', senderId: 'user-bob', content: 'Can we meet tomorrow?', timestamp: new Date(Date.now() - 1000 * 60 * 30), status: 'delivered', type: 'text' },
    ],
};

export default function ChatScreen() {
    const route = useRoute<any>();
    const { chatId, name } = route.params;
    const flatListRef = useRef<FlatList>(null);

    const [inputText, setInputText] = useState('');
    const { messages, setMessages, addMessage, activeChat, user } = useStore();
    const { sendMessage } = useWebSocket();

    useEffect(() => {
        if (!messages[chatId]) {
            const demo = DEMO_MESSAGES[chatId] || [];
            setMessages(chatId, demo);
        }
    }, [chatId]);

    const chatMessages = messages[chatId] || [];

    const handleSend = () => {
        if (!inputText.trim() || !activeChat || !user) return;

        const newMessage: Message = {
            id: Date.now().toString(),
            chatId,
            senderId: 'me',
            content: inputText,
            timestamp: new Date(),
            status: 'sending',
            type: 'text',
        };

        addMessage(chatId, newMessage);
        sendMessage(
            activeChat.participants[0] || chatId,
            activeChat.type,
            inputText
        );

        setInputText('');

        // Scroll to bottom
        setTimeout(() => {
            flatListRef.current?.scrollToEnd({ animated: true });
        }, 100);
    };

    const formatTime = (date: Date) => {
        return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    };

    const getStatusIcon = (status: Message['status']) => {
        switch (status) {
            case 'sending': return '○';
            case 'sent': return '✓';
            case 'delivered': return '✓✓';
            case 'read': return '✓✓';
            default: return '';
        }
    };

    const renderMessage = ({ item: message }: { item: Message }) => {
        const isOutgoing = message.senderId === 'me';

        return (
            <View style={[styles.messageRow, isOutgoing && styles.messageRowOutgoing]}>
                <View style={[styles.bubble, isOutgoing ? styles.bubbleOutgoing : styles.bubbleIncoming]}>
                    <Text style={styles.messageText}>{message.content}</Text>
                    <View style={styles.messageMeta}>
                        <Text style={styles.messageTime}>{formatTime(message.timestamp)}</Text>
                        {isOutgoing && (
                            <Text style={[
                                styles.messageStatus,
                                message.status === 'read' && styles.statusRead
                            ]}>
                                {getStatusIcon(message.status)}
                            </Text>
                        )}
                    </View>
                </View>
            </View>
        );
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            keyboardVerticalOffset={90}
        >
            {/* Messages */}
            <FlatList
                ref={flatListRef}
                data={chatMessages}
                renderItem={renderMessage}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.messagesList}
                onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
            />

            {/* Input */}
            <View style={styles.inputContainer}>
                <TouchableOpacity style={styles.iconButton}>
                    <Text>😊</Text>
                </TouchableOpacity>
                <TextInput
                    style={styles.input}
                    value={inputText}
                    onChangeText={setInputText}
                    placeholder="Type a message"
                    placeholderTextColor="#667781"
                    multiline
                />
                <TouchableOpacity style={styles.iconButton}>
                    <Text>📎</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.sendButton, inputText.trim() && styles.sendButtonActive]}
                    onPress={handleSend}
                >
                    <Text style={styles.sendIcon}>➤</Text>
                </TouchableOpacity>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0b141a',
    },
    messagesList: {
        padding: 12,
        paddingBottom: 20,
    },
    messageRow: {
        marginBottom: 2,
    },
    messageRowOutgoing: {
        alignItems: 'flex-end',
    },
    bubble: {
        maxWidth: '75%',
        padding: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
    },
    bubbleIncoming: {
        backgroundColor: '#202c33',
        borderTopLeftRadius: 0,
    },
    bubbleOutgoing: {
        backgroundColor: '#005c4b',
        borderTopRightRadius: 0,
    },
    messageText: {
        color: '#e9edef',
        fontSize: 15,
        lineHeight: 20,
    },
    messageMeta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        marginTop: 4,
        gap: 4,
    },
    messageTime: {
        color: 'rgba(255,255,255,0.6)',
        fontSize: 11,
    },
    messageStatus: {
        color: 'rgba(255,255,255,0.6)',
        fontSize: 14,
        letterSpacing: -3,
    },
    statusRead: {
        color: '#53bdeb',
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        padding: 8,
        backgroundColor: '#202c33',
        gap: 8,
    },
    iconButton: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    input: {
        flex: 1,
        backgroundColor: '#2a3942',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 10,
        color: '#e9edef',
        fontSize: 15,
        maxHeight: 100,
    },
    sendButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#667781',
        justifyContent: 'center',
        alignItems: 'center',
    },
    sendButtonActive: {
        backgroundColor: '#00a884',
    },
    sendIcon: {
        color: '#fff',
        fontSize: 18,
    },
});
