/**
 * Unit Tests: Message Schema Validation
 * 
 * Tests for message type validation and schemas
 */

import { MessageSendSchema } from '../../src/shared/types';

describe('Message Schema Validation', () => {

    const validMessage = {
        sender_id: '550e8400-e29b-41d4-a716-446655440000',
        recipient_id: '660e8400-e29b-41d4-a716-446655440001',
        recipient_type: 'individual' as const,
        message_type: 'text' as const,
        timestamp: Date.now(),
        content: {
            encrypted_payload: 'base64encodedpayload==',
            iv: 'base64iv==',
            key_version: 1,
        },
        request_id: 'req_123456',
    };

    // =============================================
    // POSITIVE CASES
    // =============================================
    describe('Positive Cases', () => {
        it('should validate correct message payload', () => {
            const result = MessageSendSchema.safeParse(validMessage);
            expect(result.success).toBe(true);
        });

        it('should accept individual recipient type', () => {
            const message = { ...validMessage, recipient_type: 'individual' };
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(true);
        });

        it('should accept group recipient type', () => {
            const message = { ...validMessage, recipient_type: 'group' };
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(true);
        });

        it('should accept all valid message types', () => {
            const types = ['text', 'image', 'video', 'audio', 'file', 'location'];

            for (const messageType of types) {
                const message = { ...validMessage, message_type: messageType };
                const result = MessageSendSchema.safeParse(message);
                expect(result.success).toBe(true);
            }
        });

        it('should accept any string for encrypted_payload', () => {
            const message = {
                ...validMessage,
                content: {
                    ...validMessage.content,
                    encrypted_payload: 'a'.repeat(10000), // Large payload
                },
            };
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(true);
        });
    });

    // =============================================
    // NEGATIVE CASES
    // =============================================
    describe('Negative Cases', () => {
        it('should reject missing sender_id', () => {
            const { sender_id, ...message } = validMessage;
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(false);
        });

        it('should reject invalid sender_id format', () => {
            const message = { ...validMessage, sender_id: 'not-a-uuid' };
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(false);
        });

        it('should reject missing recipient_id', () => {
            const { recipient_id, ...message } = validMessage;
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(false);
        });

        it('should reject invalid recipient_type', () => {
            const message = { ...validMessage, recipient_type: 'broadcast' };
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(false);
        });

        it('should reject invalid message_type', () => {
            const message = { ...validMessage, message_type: 'sticker' };
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(false);
        });

        it('should reject non-numeric timestamp', () => {
            const message = { ...validMessage, timestamp: '2024-01-01' };
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(false);
        });

        it('should reject missing content', () => {
            const { content, ...message } = validMessage;
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(false);
        });

        it('should reject missing encrypted_payload in content', () => {
            const message = {
                ...validMessage,
                content: {
                    iv: 'base64iv==',
                    key_version: 1,
                },
            };
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(false);
        });

        it('should reject missing iv in content', () => {
            const message = {
                ...validMessage,
                content: {
                    encrypted_payload: 'payload',
                    key_version: 1,
                },
            };
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(false);
        });

        it('should reject non-numeric key_version', () => {
            const message = {
                ...validMessage,
                content: {
                    ...validMessage.content,
                    key_version: 'v1',
                },
            };
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(false);
        });

        it('should reject missing request_id', () => {
            const { request_id, ...message } = validMessage;
            const result = MessageSendSchema.safeParse(message);
            expect(result.success).toBe(false);
        });

        it('should reject empty object', () => {
            const result = MessageSendSchema.safeParse({});
            expect(result.success).toBe(false);
        });

        it('should reject null', () => {
            const result = MessageSendSchema.safeParse(null);
            expect(result.success).toBe(false);
        });

        it('should reject undefined', () => {
            const result = MessageSendSchema.safeParse(undefined);
            expect(result.success).toBe(false);
        });
    });
});
