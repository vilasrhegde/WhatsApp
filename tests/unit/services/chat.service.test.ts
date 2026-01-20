/**
 * Unit Tests: Chat Service
 * 
 * Tests for ChatService message routing and storage
 * Uses mocked database connections
 */

// Mock dependencies before importing
jest.mock('../../src/database/cassandra/connection', () => ({
    execute: jest.fn(),
    generateTimeUuid: jest.fn(() => ({
        toString: () => 'mock-timeuuid-123',
    })),
    parseTimeUuid: jest.fn((uuid) => uuid),
}));

jest.mock('../../src/database/redis/connection', () => ({
    getConnection: jest.fn(),
    addToOfflineQueue: jest.fn(),
    getPublisher: jest.fn(() => ({
        publish: jest.fn(),
    })),
}));

import { ChatService } from '../../src/services/chat/ChatService';
import { execute, generateTimeUuid } from '../../src/database/cassandra/connection';
import { getConnection, addToOfflineQueue, getPublisher } from '../../src/database/redis/connection';

const mockExecute = execute as jest.MockedFunction<typeof execute>;
const mockGetConnection = getConnection as jest.MockedFunction<typeof getConnection>;
const mockAddToOfflineQueue = addToOfflineQueue as jest.MockedFunction<typeof addToOfflineQueue>;

describe('ChatService', () => {
    let chatService: ChatService;

    const validRequest = {
        sender_id: '550e8400-e29b-41d4-a716-446655440000',
        recipient_id: '660e8400-e29b-41d4-a716-446655440001',
        recipient_type: 'individual' as const,
        message_type: 'text' as const,
        timestamp: Date.now(),
        content: {
            encrypted_payload: 'base64payload==',
            iv: 'base64iv==',
            key_version: 1,
        },
        request_id: 'req_unique_123',
    };

    beforeEach(() => {
        jest.clearAllMocks();
        chatService = new ChatService();
    });

    // =============================================
    // SEND MESSAGE - POSITIVE CASES
    // =============================================
    describe('sendMessage - Positive Cases', () => {
        it('should send message to online recipient', async () => {
            // No duplicate found
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [], first: () => null } as any);

            // Store message
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);

            // Update sender timeline
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);

            // Update recipient timeline
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);

            // Recipient is online
            mockGetConnection.mockResolvedValueOnce('gateway-1');

            const result = await chatService.sendMessage(validRequest);

            expect(result.success).toBe(true);
            expect(result.status).toBe('sent');
            expect(result.messageId).toBeDefined();
            expect(result.chatId).toContain('chat_');
        });

        it('should queue message for offline recipient', async () => {
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [], first: () => null } as any);
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);

            // Recipient is offline
            mockGetConnection.mockResolvedValueOnce(null);

            const result = await chatService.sendMessage(validRequest);

            expect(result.success).toBe(true);
            expect(result.status).toBe('queued');
            expect(mockAddToOfflineQueue).toHaveBeenCalledWith(
                validRequest.recipient_id,
                expect.any(String)
            );
        });

        it('should deduplicate based on request_id (idempotency)', async () => {
            // Duplicate found
            mockExecute.mockResolvedValueOnce({
                rowLength: 1,
                rows: [{
                    message_id: { toString: () => 'existing-msg-id' },
                    chat_id: { toString: () => 'existing-chat-id' },
                    server_timestamp: new Date(),
                }],
                first: () => ({
                    message_id: { toString: () => 'existing-msg-id' },
                    chat_id: { toString: () => 'existing-chat-id' },
                    server_timestamp: new Date(),
                }),
            } as any);

            const result = await chatService.sendMessage(validRequest);

            expect(result.success).toBe(true);
            expect(result.messageId).toBe('existing-msg-id');
            // Should not store message again
            expect(mockExecute).toHaveBeenCalledTimes(1);
        });

        it('should generate consistent chat ID for same user pair', async () => {
            mockExecute.mockResolvedValue({ rowLength: 0, rows: [], first: () => null } as any);
            mockGetConnection.mockResolvedValue('gateway-1');

            const result1 = await chatService.sendMessage(validRequest);

            // Send reverse direction
            const reverseRequest = {
                ...validRequest,
                sender_id: validRequest.recipient_id,
                recipient_id: validRequest.sender_id,
                request_id: 'req_different',
            };

            const result2 = await chatService.sendMessage(reverseRequest);

            expect(result1.chatId).toBe(result2.chatId);
        });
    });

    // =============================================
    // SEND MESSAGE - NEGATIVE CASES (Handled by Gateway validation)
    // Note: ChatService assumes validated input from Gateway
    // =============================================
    describe('sendMessage - Error Handling', () => {
        it('should handle Cassandra write failure', async () => {
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [], first: () => null } as any);
            mockExecute.mockRejectedValueOnce(new Error('Cassandra unavailable'));

            await expect(chatService.sendMessage(validRequest)).rejects.toThrow('Cassandra unavailable');
        });

        it('should handle Redis connection lookup failure', async () => {
            mockExecute.mockResolvedValue({ rowLength: 0, rows: [], first: () => null } as any);
            mockGetConnection.mockRejectedValueOnce(new Error('Redis unavailable'));

            await expect(chatService.sendMessage(validRequest)).rejects.toThrow('Redis unavailable');
        });
    });

    // =============================================
    // GET CHAT MESSAGES - POSITIVE CASES
    // =============================================
    describe('getChatMessages - Positive Cases', () => {
        it('should return messages for a chat', async () => {
            mockExecute.mockResolvedValueOnce({
                rowLength: 2,
                rows: [
                    {
                        chat_id: { toString: () => 'chat-123' },
                        message_id: { toString: () => 'msg-1' },
                        sender_id: { toString: () => 'user-1' },
                        recipient_id: { toString: () => 'user-2' },
                        recipient_type: 'individual',
                        message_type: 'text',
                        encrypted_payload: Buffer.from('payload'),
                        iv: Buffer.from('iv'),
                        key_version: 1,
                        client_timestamp: Date.now(),
                        server_timestamp: new Date(),
                        request_id: 'req-1',
                    },
                    {
                        chat_id: { toString: () => 'chat-123' },
                        message_id: { toString: () => 'msg-2' },
                        sender_id: { toString: () => 'user-2' },
                        recipient_id: { toString: () => 'user-1' },
                        recipient_type: 'individual',
                        message_type: 'text',
                        encrypted_payload: Buffer.from('payload2'),
                        iv: Buffer.from('iv2'),
                        key_version: 1,
                        client_timestamp: Date.now(),
                        server_timestamp: new Date(),
                        request_id: 'req-2',
                    },
                ],
            } as any);

            const messages = await chatService.getChatMessages('chat-123', 50);

            expect(messages).toHaveLength(2);
            expect(messages[0].chatId).toBe('chat-123');
        });

        it('should support pagination with beforeMessageId', async () => {
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);

            await chatService.getChatMessages('chat-123', 50, 'before-msg-id');

            expect(mockExecute).toHaveBeenCalledWith(
                expect.stringContaining('message_id <'),
                expect.arrayContaining(['chat-123', 'before-msg-id', 50])
            );
        });

        it('should limit results', async () => {
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);

            await chatService.getChatMessages('chat-123', 10);

            expect(mockExecute).toHaveBeenCalledWith(
                expect.stringContaining('LIMIT'),
                expect.arrayContaining([10])
            );
        });
    });

    // =============================================
    // GET CHAT MESSAGES - NEGATIVE CASES
    // =============================================
    describe('getChatMessages - Negative Cases', () => {
        it('should return empty array for non-existent chat', async () => {
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);

            const messages = await chatService.getChatMessages('non-existent-chat');

            expect(messages).toEqual([]);
        });
    });
});
