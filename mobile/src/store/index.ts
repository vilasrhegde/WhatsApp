/**
 * Mobile App Store (Zustand)
 */

import { create } from 'zustand';

export interface User {
    id: string;
    phoneNumber: string;
    displayName: string;
    avatarUrl?: string;
}

export interface Message {
    id: string;
    chatId: string;
    senderId: string;
    content: string;
    timestamp: Date;
    status: 'sending' | 'sent' | 'delivered' | 'read';
    type: 'text' | 'image' | 'file';
}

export interface Chat {
    id: string;
    type: 'individual' | 'group';
    name: string;
    avatarUrl?: string;
    lastMessage?: Message;
    unreadCount: number;
    isOnline?: boolean;
    isTyping?: boolean;
    participants: string[];
}

interface AppState {
    // Server config
    serverUrl: string;

    // Auth
    user: User | null;
    token: string | null;
    isAuthenticated: boolean;

    // Connection
    isConnected: boolean;

    // FCM
    fcmToken: string | null;

    // Chats
    chats: Chat[];
    activeChat: Chat | null;

    // Messages
    messages: Record<string, Message[]>;

    // Search
    searchResults: Message[];

    // Actions
    setServerUrl: (url: string) => void;
    setUser: (user: User, token: string) => void;
    logout: () => void;
    setConnected: (connected: boolean) => void;
    setFcmToken: (token: string) => void;
    setChats: (chats: Chat[]) => void;
    setActiveChat: (chat: Chat | null) => void;
    addMessage: (chatId: string, message: Message) => void;
    updateMessageStatus: (chatId: string, messageId: string, status: Message['status']) => void;
    setMessages: (chatId: string, messages: Message[]) => void;
    setSearchResults: (results: Message[]) => void;
}

export const useStore = create<AppState>((set) => ({
    // Initial state
    serverUrl: 'ws://192.168.1.100:3000', // Will be configured by user
    user: null,
    token: null,
    isAuthenticated: false,
    isConnected: false,
    fcmToken: null,
    chats: [],
    activeChat: null,
    messages: {},
    searchResults: [],

    // Actions
    setServerUrl: (url) => set({ serverUrl: url }),

    setUser: (user, token) => set({ user, token, isAuthenticated: true }),

    logout: () => set({
        user: null,
        token: null,
        isAuthenticated: false,
        chats: [],
        activeChat: null,
        messages: {},
    }),

    setConnected: (connected) => set({ isConnected: connected }),

    setFcmToken: (token) => set({ fcmToken: token }),

    setChats: (chats) => set({ chats }),

    setActiveChat: (chat) => set({ activeChat: chat }),

    addMessage: (chatId, message) => set((state) => ({
        messages: {
            ...state.messages,
            [chatId]: [...(state.messages[chatId] || []), message],
        },
    })),

    updateMessageStatus: (chatId, messageId, status) => set((state) => ({
        messages: {
            ...state.messages,
            [chatId]: (state.messages[chatId] || []).map((m) =>
                m.id === messageId ? { ...m, status } : m
            ),
        },
    })),

    setMessages: (chatId, messages) => set((state) => ({
        messages: {
            ...state.messages,
            [chatId]: messages,
        },
    })),

    setSearchResults: (results) => set({ searchResults: results }),
}));
