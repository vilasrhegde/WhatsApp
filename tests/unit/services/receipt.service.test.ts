/**
 * Unit Tests: Receipt Service
 * 
 * Tests for ReceiptService message delivery and read status tracking
 */

// Mock dependencies
jest.mock('../../src/database/cassandra/connection', () => ({
    execute: jest.fn(),
    parseTimeUuid: jest.fn((uuid) => uuid),
}));

jest.mock('../../src/database/redis/connection', () => ({
    getConnection: jest.fn(),
    getPublisher: jest.fn(() => ({
        publish: jest.fn().mockResolvedValue(1),
    })),
}));

import { ReceiptService } from '../../src/services/receipt/ReceiptService';
import { execute } from '../../src/database/cassandra/connection';
import { getConnection, getPublisher } from '../../src/database/redis/connection';

const mockExecute = execute as jest.MockedFunction<typeof execute>;
const mockGetConnection = getConnection as jest.MockedFunction<typeof getConnection>;

describe('ReceiptService', () => {
    let receiptService: ReceiptService;

    beforeEach(() => {
        jest.clearAllMocks();
        receiptService = new ReceiptService();
    });

    // =============================================
    // MARK DELIVERED - POSITIVE CASES
    // =============================================
    describe('markDelivered - Positive Cases', () => {
        it('should update status to delivered', async () => {
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);
            mockGetConnection.mockResolvedValueOnce('gateway-1');

            await receiptService.markDelivered(
                'msg-123',
                'recipient-456',
                'sender-789',
                'chat-abc'
            );

            expect(mockExecute).toHaveBeenCalledWith(
                expect.stringContaining('INSERT INTO message_status'),
                expect.arrayContaining(['msg-123', 'recipient-456', 'delivered'])
            );
        });

        it('should notify sender if online', async () => {
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);
            mockGetConnection.mockResolvedValueOnce('gateway-1');

            const mockPublish = jest.fn().mockResolvedValue(1);
            (getPublisher as jest.Mock).mockReturnValue({ publish: mockPublish });

            await receiptService.markDelivered(
                'msg-123',
                'recipient-456',
                'sender-789',
                'chat-abc'
            );

            expect(mockPublish).toHaveBeenCalledWith(
                expect.stringContaining('gateway-1'),
                expect.stringContaining('delivered')
            );
        });
    });

    // =============================================
    // MARK DELIVERED - NEGATIVE CASES
    // =============================================
    describe('markDelivered - Negative Cases', () => {
        it('should not notify if sender is offline', async () => {
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);
            mockGetConnection.mockResolvedValueOnce(null); // Sender offline

            const mockPublish = jest.fn();
            (getPublisher as jest.Mock).mockReturnValue({ publish: mockPublish });

            await receiptService.markDelivered(
                'msg-123',
                'recipient-456',
                'sender-789',
                'chat-abc'
            );

            // Status should still be updated
            expect(mockExecute).toHaveBeenCalled();
            // But no notification sent
            expect(mockPublish).not.toHaveBeenCalled();
        });
    });

    // =============================================
    // MARK READ - POSITIVE CASES
    // =============================================
    describe('markRead - Positive Cases', () => {
        it('should update status to read', async () => {
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);
            mockGetConnection.mockResolvedValueOnce('gateway-1');

            await receiptService.markRead(
                'msg-123',
                'recipient-456',
                'sender-789',
                'chat-abc'
            );

            expect(mockExecute).toHaveBeenCalledWith(
                expect.stringContaining('INSERT INTO message_status'),
                expect.arrayContaining(['msg-123', 'recipient-456', 'read'])
            );
        });

        it('should notify sender with read status', async () => {
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);
            mockGetConnection.mockResolvedValueOnce('gateway-1');

            const mockPublish = jest.fn().mockResolvedValue(1);
            (getPublisher as jest.Mock).mockReturnValue({ publish: mockPublish });

            await receiptService.markRead(
                'msg-123',
                'recipient-456',
                'sender-789',
                'chat-abc'
            );

            expect(mockPublish).toHaveBeenCalledWith(
                expect.any(String),
                expect.stringContaining('read')
            );
        });
    });

    // =============================================
    // MARK MULTIPLE READ - POSITIVE CASES
    // =============================================
    describe('markMultipleRead - Positive Cases', () => {
        it('should mark multiple messages as read', async () => {
            mockExecute.mockResolvedValue({ rowLength: 0, rows: [] } as any);
            mockGetConnection.mockResolvedValue('gateway-1');

            const receipts = [
                { messageId: 'msg-1', senderId: 'sender-1', chatId: 'chat-1' },
                { messageId: 'msg-2', senderId: 'sender-2', chatId: 'chat-2' },
                { messageId: 'msg-3', senderId: 'sender-1', chatId: 'chat-1' },
            ];

            await receiptService.markMultipleRead(receipts, 'recipient-123');

            expect(mockExecute).toHaveBeenCalledTimes(3);
        });

        it('should handle empty array', async () => {
            await receiptService.markMultipleRead([], 'recipient-123');

            expect(mockExecute).not.toHaveBeenCalled();
        });
    });

    // =============================================
    // GET STATUS - POSITIVE CASES
    // =============================================
    describe('getStatus - Positive Cases', () => {
        it('should return status map for message', async () => {
            mockExecute.mockResolvedValueOnce({
                rowLength: 2,
                rows: [
                    { recipient_id: { toString: () => 'user-1' }, status: 'delivered' },
                    { recipient_id: { toString: () => 'user-2' }, status: 'read' },
                ],
            } as any);

            const statusMap = await receiptService.getStatus('msg-123');

            expect(statusMap.get('user-1')).toBe('delivered');
            expect(statusMap.get('user-2')).toBe('read');
        });
    });

    // =============================================
    // GET STATUS - NEGATIVE CASES
    // =============================================
    describe('getStatus - Negative Cases', () => {
        it('should return empty map for unknown message', async () => {
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);

            const statusMap = await receiptService.getStatus('non-existent-msg');

            expect(statusMap.size).toBe(0);
        });
    });
});
