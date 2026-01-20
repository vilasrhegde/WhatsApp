import { z } from 'zod';
import { MESSAGE_TYPES, RECIPIENT_TYPES, MESSAGE_STATUS } from '../config/constants.js';

/**
 * User entity
 */
export interface User {
    id: string;
    phoneNumber: string;
    displayName: string;
    avatarUrl?: string;
    createdAt: Date;
    updatedAt: Date;
}

/**
 * Encrypted content payload (client-side encrypted)
 */
export interface EncryptedContent {
    encryptedPayload: string;  // Base64 encoded
    iv: string;                 // Initialization vector
    keyVersion: number;         // Encryption key version
}

/**
 * Message entity stored in Cassandra
 */
export interface Message {
    chatId: string;
    messageId: string;
    senderId: string;
    recipientId: string;
    recipientType: 'individual' | 'group';
    messageType: keyof typeof MESSAGE_TYPES;
    content: EncryptedContent;
    status: keyof typeof MESSAGE_STATUS;
    timestamp: Date;
    serverTimestamp: Date;
    requestId: string;  // Idempotency key
}

/**
 * Message send request schema (from API spec)
 */
export const MessageSendSchema = z.object({
    sender_id: z.string().uuid(),
    recipient_id: z.string().uuid(),
    recipient_type: z.enum(['individual', 'group']),
    message_type: z.enum(['text', 'image', 'video', 'audio', 'file', 'location']),
    timestamp: z.number(),
    content: z.object({
        encrypted_payload: z.string(),
        iv: z.string(),
        key_version: z.number(),
    }),
    request_id: z.string(),
});

export type MessageSendRequest = z.infer<typeof MessageSendSchema>;

/**
 * Message receipt/ACK
 */
export interface MessageReceipt {
    messageId: string;
    chatId: string;
    status: 'delivered' | 'read';
    userId: string;
    timestamp: Date;
}

/**
 * Presence status
 */
export interface PresenceStatus {
    userId: string;
    status: 'online' | 'offline';
    lastSeen?: Date;
}

/**
 * Typing indicator
 */
export interface TypingIndicator {
    chatId: string;
    userId: string;
    isTyping: boolean;
}

/**
 * Group entity
 */
export interface Group {
    id: string;
    name: string;
    description?: string;
    avatarUrl?: string;
    createdBy: string;
    createdAt: Date;
    updatedAt: Date;
}

/**
 * Group member
 */
export interface GroupMember {
    groupId: string;
    userId: string;
    role: 'admin' | 'member';
    joinedAt: Date;
}

/**
 * Signal Protocol keys
 */
export interface IdentityKey {
    userId: string;
    publicKey: string;  // Base64 encoded
    createdAt: Date;
}

export interface PreKey {
    userId: string;
    keyId: number;
    publicKey: string;  // Base64 encoded
    used: boolean;
}

export interface SignedPreKey {
    userId: string;
    keyId: number;
    publicKey: string;
    signature: string;
    createdAt: Date;
}

/**
 * Pre-key bundle for X3DH handshake
 */
export interface PreKeyBundle {
    identityKey: string;
    signedPreKey: {
        keyId: number;
        publicKey: string;
        signature: string;
    };
    preKey?: {
        keyId: number;
        publicKey: string;
    };
}

/**
 * WebSocket message wrapper
 */
export interface WSMessage<T = unknown> {
    event: string;
    data: T;
    requestId?: string;
}

/**
 * API Error response
 */
export interface ApiError {
    code: string;
    message: string;
    details?: Record<string, unknown>;
}

/**
 * Pagination params
 */
export interface PaginationParams {
    cursor?: string;
    limit: number;
}

/**
 * Paginated response
 */
export interface PaginatedResponse<T> {
    items: T[];
    nextCursor?: string;
    hasMore: boolean;
}
