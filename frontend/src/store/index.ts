/**
 * Application State Store (Zustand)
 * 
 * Manages: user, chats, messages, presence, connection status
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

export interface PresenceUpdate {
    userId: string;
    status: 'online' | 'offline';
    lastSeen?: Date;
}

interface AppState {
    // Auth
    user: User | null;
    token: string | null;
    isAuthenticated: boolean;

    // Connection
    isConnected: boolean;
    isConnecting: boolean;

    // Chats
    chats: Chat[];
    activeChat: Chat | null;

    // Messages
    messages: Record<string, Message[]>; // chatId -> messages

    // Typing
    typingUsers: Record<string, string[]>; // chatId -> userIds

    // Actions
    setUser: (user: User, token: string) => void;
    logout: () => void;
    setConnected: (connected: boolean) => void;
    setConnecting: (connecting: boolean) => void;

    setChats: (chats: Chat[]) => void;
    setActiveChat: (chat: Chat | null) => void;
    updateChat: (chatId: string, updates: Partial<Chat>) => void;

    addMessage: (chatId: string, message: Message) => void;
    updateMessageStatus: (chatId: string, messageId: string, status: Message['status']) => void;
    setMessages: (chatId: string, messages: Message[]) => void;

    setTyping: (chatId: string, userId: string, isTyping: boolean) => void;
    updatePresence: (update: PresenceUpdate) => void;
}

export const useStore = create<AppState>((set, get) => ({
    // Initial state
    user: null,
    token: localStorage.getItem('token'),
    isAuthenticated: !!localStorage.getItem('token'),
    isConnected: false,
    isConnecting: false,
    chats: [],
    activeChat: null,
    messages: {},
    typingUsers: {},

    // Auth actions
    setUser: (user, token) => {
        localStorage.setItem('token', token);
        set({ user, token, isAuthenticated: true });
    },

    logout: () => {
        localStorage.removeItem('token');
        set({
            user: null,
            token: null,
            isAuthenticated: false,
            chats: [],
            activeChat: null,
            messages: {},
        });
    },

    // Connection actions
    setConnected: (connected) => set({ isConnected: connected, isConnecting: false }),
    setConnecting: (connecting) => set({ isConnecting: connecting }),

    // Chat actions
    setChats: (chats) => set({ chats }),

    setActiveChat: (chat) => set({ activeChat: chat }),

    updateChat: (chatId, updates) => set((state) => ({
        chats: state.chats.map((c) =>
            c.id === chatId ? { ...c, ...updates } : c
        ),
        activeChat: state.activeChat?.id === chatId
            ? { ...state.activeChat, ...updates }
            : state.activeChat,
    })),

    // Message actions
    addMessage: (chatId, message) => set((state) => {
        const chatMessages = state.messages[chatId] || [];
        return {
            messages: {
                ...state.messages,
                [chatId]: [...chatMessages, message],
            },
        };
    }),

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

    // Presence actions
    setTyping: (chatId, userId, isTyping) => set((state) => {
        const current = state.typingUsers[chatId] || [];
        const updated = isTyping
            ? [...new Set([...current, userId])]
            : current.filter((id) => id !== userId);

        return {
            typingUsers: {
                ...state.typingUsers,
                [chatId]: updated,
            },
        };
    }),

    updatePresence: (update) => set((state) => ({
        chats: state.chats.map((chat) => {
            if (chat.type === 'individual' && chat.participants.includes(update.userId)) {
                return { ...chat, isOnline: update.status === 'online' };
            }
            return chat;
        }),
    })),
}));
