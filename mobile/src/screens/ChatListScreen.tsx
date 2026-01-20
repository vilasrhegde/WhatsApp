/**
 * Chat List Screen
 */

import React, { useEffect } from 'react';
import {
    View,
    Text,
    FlatList,
    TouchableOpacity,
    StyleSheet,
    Image,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useStore, Chat } from '../store';

// Demo chats
const DEMO_CHATS: Chat[] = [
    {
        id: 'chat-1',
        type: 'individual',
        name: 'Alice Johnson',
        avatarUrl: 'https://i.pravatar.cc/150?u=alice',
        lastMessage: {
            id: 'msg-1',
            chatId: 'chat-1',
            senderId: 'user-alice',
            content: 'Hey! How are you doing?',
            timestamp: new Date(Date.now() - 1000 * 60 * 5),
            status: 'read',
            type: 'text',
        },
        unreadCount: 0,
        isOnline: true,
        participants: ['user-alice'],
    },
    {
        id: 'chat-2',
        type: 'individual',
        name: 'Bob Smith',
        avatarUrl: 'https://i.pravatar.cc/150?u=bob',
        lastMessage: {
            id: 'msg-2',
            chatId: 'chat-2',
            senderId: 'user-bob',
            content: 'Can we meet tomorrow?',
            timestamp: new Date(Date.now() - 1000 * 60 * 30),
            status: 'delivered',
            type: 'text',
        },
        unreadCount: 2,
        isOnline: false,
        participants: ['user-bob'],
    },
    {
        id: 'chat-3',
        type: 'group',
        name: 'Project Team 🚀',
        avatarUrl: 'https://i.pravatar.cc/150?u=team',
        lastMessage: {
            id: 'msg-3',
            chatId: 'chat-3',
            senderId: 'user-charlie',
            content: 'Great progress everyone!',
            timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2),
            status: 'read',
            type: 'text',
        },
        unreadCount: 0,
        participants: ['user-alice', 'user-bob', 'user-charlie'],
    },
    {
        id: 'chat-4',
        type: 'individual',
        name: 'David Lee',
        avatarUrl: 'https://i.pravatar.cc/150?u=david',
        isTyping: true,
        unreadCount: 1,
        isOnline: true,
        participants: ['user-david'],
    },
];

export default function ChatListScreen() {
    const navigation = useNavigation<any>();
    const { chats, setChats, setActiveChat, user, isConnected } = useStore();

    useEffect(() => {
        if (chats.length === 0) {
            setChats(DEMO_CHATS);
        }
    }, []);

    const formatTime = (date: Date) => {
        const now = new Date();
        const diff = now.getTime() - date.getTime();
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));

        if (days === 0) {
            return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
        } else if (days === 1) {
            return 'Yesterday';
        } else {
            return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        }
    };

    const renderChat = ({ item: chat }: { item: Chat }) => (
        <TouchableOpacity
            style={styles.chatItem}
            onPress={() => {
                setActiveChat(chat);
                navigation.navigate('Chat', { chatId: chat.id, name: chat.name });
            }}
        >
            <View style={styles.avatarContainer}>
                <Image source={{ uri: chat.avatarUrl }} style={styles.avatar} />
                {chat.isOnline && <View style={styles.onlineDot} />}
            </View>

            <View style={styles.chatInfo}>
                <View style={styles.chatHeader}>
                    <Text style={styles.chatName}>{chat.name}</Text>
                    {chat.lastMessage && (
                        <Text style={styles.chatTime}>
                            {formatTime(chat.lastMessage.timestamp)}
                        </Text>
                    )}
                </View>
                <View style={styles.chatPreview}>
                    {chat.isTyping ? (
                        <Text style={styles.typingText}>typing...</Text>
                    ) : chat.lastMessage ? (
                        <Text style={styles.previewText} numberOfLines={1}>
                            {chat.lastMessage.status === 'read' && '✓✓ '}
                            {chat.lastMessage.status === 'delivered' && '✓✓ '}
                            {chat.lastMessage.content}
                        </Text>
                    ) : (
                        <Text style={styles.emptyText}>No messages yet</Text>
                    )}
                    {chat.unreadCount > 0 && (
                        <View style={styles.unreadBadge}>
                            <Text style={styles.unreadText}>{chat.unreadCount}</Text>
                        </View>
                    )}
                </View>
            </View>
        </TouchableOpacity>
    );

    return (
        <View style={styles.container}>
            {/* Connection Status */}
            {!isConnected && (
                <View style={styles.connectionBar}>
                    <Text style={styles.connectionText}>⚠️ Connecting to server...</Text>
                </View>
            )}

            {/* Header with Search */}
            <TouchableOpacity
                style={styles.searchBar}
                onPress={() => navigation.navigate('Search')}
            >
                <Text style={styles.searchIcon}>🔍</Text>
                <Text style={styles.searchPlaceholder}>Search messages</Text>
            </TouchableOpacity>

            {/* Chat List */}
            <FlatList
                data={chats}
                renderItem={renderChat}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111b21',
    },
    connectionBar: {
        backgroundColor: '#53180e',
        padding: 8,
        alignItems: 'center',
    },
    connectionText: {
        color: '#feb3a6',
        fontSize: 13,
    },
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#202c33',
        margin: 12,
        padding: 12,
        borderRadius: 8,
        gap: 12,
    },
    searchIcon: {
        fontSize: 16,
    },
    searchPlaceholder: {
        color: '#667781',
        fontSize: 15,
    },
    listContent: {
        paddingBottom: 20,
    },
    chatItem: {
        flexDirection: 'row',
        padding: 12,
        paddingHorizontal: 16,
        alignItems: 'center',
    },
    avatarContainer: {
        position: 'relative',
    },
    avatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#2a3942',
    },
    onlineDot: {
        position: 'absolute',
        bottom: 2,
        right: 2,
        width: 12,
        height: 12,
        borderRadius: 6,
        backgroundColor: '#00a884',
        borderWidth: 2,
        borderColor: '#111b21',
    },
    chatInfo: {
        flex: 1,
        marginLeft: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#2a3942',
        paddingBottom: 12,
    },
    chatHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    chatName: {
        fontSize: 16,
        color: '#e9edef',
        fontWeight: '500',
    },
    chatTime: {
        fontSize: 12,
        color: '#667781',
    },
    chatPreview: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    previewText: {
        flex: 1,
        fontSize: 14,
        color: '#8696a0',
    },
    typingText: {
        flex: 1,
        fontSize: 14,
        color: '#00a884',
    },
    emptyText: {
        flex: 1,
        fontSize: 14,
        color: '#667781',
        fontStyle: 'italic',
    },
    unreadBadge: {
        backgroundColor: '#00a884',
        borderRadius: 10,
        paddingHorizontal: 6,
        paddingVertical: 2,
        minWidth: 20,
        alignItems: 'center',
    },
    unreadText: {
        color: '#fff',
        fontSize: 11,
        fontWeight: '600',
    },
});
