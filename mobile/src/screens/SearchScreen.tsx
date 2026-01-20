/**
 * Search Screen
 */

import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    TextInput,
    FlatList,
    TouchableOpacity,
    StyleSheet,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useStore, Message } from '../store';

export default function SearchScreen() {
    const [query, setQuery] = useState('');
    const navigation = useNavigation<any>();
    const { messages, chats, setActiveChat, setSearchResults, searchResults } = useStore();

    const handleSearch = useCallback((text: string) => {
        setQuery(text);

        if (text.length < 2) {
            setSearchResults([]);
            return;
        }

        const results: Message[] = [];
        const searchTerm = text.toLowerCase();

        // Search through all messages
        Object.entries(messages).forEach(([chatId, chatMessages]) => {
            chatMessages.forEach((msg) => {
                if (msg.content.toLowerCase().includes(searchTerm)) {
                    results.push(msg);
                }
            });
        });

        // Sort by date (newest first)
        results.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

        setSearchResults(results.slice(0, 50));
    }, [messages, setSearchResults]);

    const getChatName = (chatId: string) => {
        const chat = chats.find(c => c.id === chatId);
        return chat?.name || 'Unknown';
    };

    const formatDate = (date: Date) => {
        const now = new Date();
        const diff = now.getTime() - date.getTime();
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));

        if (days === 0) {
            return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
        } else if (days === 1) {
            return 'Yesterday';
        } else {
            return date.toLocaleDateString();
        }
    };

    const highlightMatch = (text: string, search: string) => {
        if (!search) return text;

        const parts = text.split(new RegExp(`(${search})`, 'gi'));
        return parts.map((part, i) =>
            part.toLowerCase() === search.toLowerCase()
                ? <Text key={i} style={styles.highlight}>{part}</Text>
                : part
        );
    };

    const renderResult = ({ item: message }: { item: Message }) => (
        <TouchableOpacity
            style={styles.resultItem}
            onPress={() => {
                const chat = chats.find(c => c.id === message.chatId);
                if (chat) {
                    setActiveChat(chat);
                    navigation.navigate('Chat', { chatId: chat.id, name: chat.name });
                }
            }}
        >
            <View style={styles.resultHeader}>
                <Text style={styles.chatName}>{getChatName(message.chatId)}</Text>
                <Text style={styles.resultTime}>{formatDate(message.timestamp)}</Text>
            </View>
            <Text style={styles.resultContent} numberOfLines={2}>
                {highlightMatch(message.content, query)}
            </Text>
        </TouchableOpacity>
    );

    return (
        <View style={styles.container}>
            {/* Search Input */}
            <View style={styles.searchContainer}>
                <Text style={styles.searchIcon}>🔍</Text>
                <TextInput
                    style={styles.searchInput}
                    value={query}
                    onChangeText={handleSearch}
                    placeholder="Search messages..."
                    placeholderTextColor="#667781"
                    autoFocus
                />
                {query.length > 0 && (
                    <TouchableOpacity onPress={() => { setQuery(''); setSearchResults([]); }}>
                        <Text style={styles.clearButton}>✕</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Results */}
            {query.length < 2 ? (
                <View style={styles.emptyState}>
                    <Text style={styles.emptyIcon}>🔍</Text>
                    <Text style={styles.emptyText}>Search for messages</Text>
                    <Text style={styles.emptyHint}>Type at least 2 characters</Text>
                </View>
            ) : searchResults.length === 0 ? (
                <View style={styles.emptyState}>
                    <Text style={styles.emptyIcon}>😕</Text>
                    <Text style={styles.emptyText}>No results found</Text>
                    <Text style={styles.emptyHint}>Try different keywords</Text>
                </View>
            ) : (
                <FlatList
                    data={searchResults}
                    renderItem={renderResult}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.resultsList}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111b21',
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#202c33',
        margin: 12,
        paddingHorizontal: 12,
        borderRadius: 8,
        gap: 12,
    },
    searchIcon: {
        fontSize: 16,
    },
    searchInput: {
        flex: 1,
        paddingVertical: 14,
        color: '#e9edef',
        fontSize: 15,
    },
    clearButton: {
        color: '#667781',
        fontSize: 16,
        padding: 4,
    },
    resultsList: {
        padding: 12,
        paddingTop: 0,
    },
    resultItem: {
        backgroundColor: '#202c33',
        padding: 12,
        borderRadius: 8,
        marginBottom: 8,
    },
    resultHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    chatName: {
        color: '#00a884',
        fontSize: 14,
        fontWeight: '500',
    },
    resultTime: {
        color: '#667781',
        fontSize: 12,
    },
    resultContent: {
        color: '#e9edef',
        fontSize: 14,
        lineHeight: 20,
    },
    highlight: {
        backgroundColor: '#00a884',
        color: '#fff',
    },
    emptyState: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
    },
    emptyIcon: {
        fontSize: 48,
        marginBottom: 16,
    },
    emptyText: {
        color: '#e9edef',
        fontSize: 18,
        fontWeight: '500',
        marginBottom: 8,
    },
    emptyHint: {
        color: '#667781',
        fontSize: 14,
    },
});
