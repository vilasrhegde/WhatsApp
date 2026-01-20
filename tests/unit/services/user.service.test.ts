/**
 * Unit Tests: User Service
 * 
 * Tests for UserService authentication and key management
 * Uses mocked database connections
 */

import jwt from 'jsonwebtoken';

// Mock dependencies before importing the service
jest.mock('../../src/database/postgres/connection', () => ({
    query: jest.fn(),
    transaction: jest.fn(),
}));

import { UserService } from '../../src/services/user/UserService';
import { query, transaction } from '../../src/database/postgres/connection';

const mockQuery = query as jest.MockedFunction<typeof query>;
const mockTransaction = transaction as jest.MockedFunction<typeof transaction>;

describe('UserService', () => {
    let userService: UserService;

    beforeEach(() => {
        jest.clearAllMocks();
        userService = new UserService();
    });

    // =============================================
    // REGISTRATION - POSITIVE CASES
    // =============================================
    describe('register - Positive Cases', () => {
        it('should register a new user successfully', async () => {
            const userId = '550e8400-e29b-41d4-a716-446655440000';

            // Mock: no existing user
            mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

            // Mock: transaction creates user
            mockTransaction.mockImplementation(async (callback) => {
                const mockClient = {
                    query: jest.fn()
                        .mockResolvedValueOnce({ rows: [{ id: userId }] }) // Create user
                        .mockResolvedValueOnce({ rows: [] }), // Store identity key
                };
                return callback(mockClient as any);
            });

            // Mock: store refresh token
            mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 } as any);

            const result = await userService.register(
                '+1234567890',
                'Alice',
                'base64-identity-key'
            );

            expect(result.userId).toBe(userId);
            expect(result.accessToken).toBeDefined();
            expect(result.refreshToken).toBeDefined();
        });

        it('should generate valid JWT tokens', async () => {
            const userId = '550e8400-e29b-41d4-a716-446655440000';

            mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);
            mockTransaction.mockImplementation(async (callback) => {
                const mockClient = {
                    query: jest.fn()
                        .mockResolvedValueOnce({ rows: [{ id: userId }] })
                        .mockResolvedValueOnce({ rows: [] }),
                };
                return callback(mockClient as any);
            });
            mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 1 } as any);

            const result = await userService.register('+1234567890', 'Alice', 'key');

            // Verify token is valid JWT
            const decoded = jwt.decode(result.accessToken) as any;
            expect(decoded.userId).toBe(userId);
            expect(decoded.type).toBe('access');
        });
    });

    // =============================================
    // REGISTRATION - NEGATIVE CASES
    // =============================================
    describe('register - Negative Cases', () => {
        it('should reject duplicate phone number', async () => {
            // Mock: existing user found
            mockQuery.mockResolvedValueOnce({
                rows: [{ id: 'existing-user' }],
                rowCount: 1
            } as any);

            await expect(
                userService.register('+1234567890', 'Alice', 'key')
            ).rejects.toThrow('Phone number already registered');
        });
    });

    // =============================================
    // VERIFY TOKEN - POSITIVE CASES
    // =============================================
    describe('verifyToken - Positive Cases', () => {
        it('should verify valid access token', () => {
            const token = jwt.sign(
                { userId: 'user-123', type: 'access' },
                process.env.JWT_SECRET!,
                { expiresIn: '1h' }
            );

            const result = userService.verifyToken(token);

            expect(result.userId).toBe('user-123');
        });
    });

    // =============================================
    // VERIFY TOKEN - NEGATIVE CASES
    // =============================================
    describe('verifyToken - Negative Cases', () => {
        it('should reject expired token', () => {
            const token = jwt.sign(
                { userId: 'user-123', type: 'access' },
                process.env.JWT_SECRET!,
                { expiresIn: '-1s' } // Already expired
            );

            expect(() => userService.verifyToken(token)).toThrow('Invalid or expired token');
        });

        it('should reject token with wrong secret', () => {
            const token = jwt.sign(
                { userId: 'user-123', type: 'access' },
                'wrong-secret',
                { expiresIn: '1h' }
            );

            expect(() => userService.verifyToken(token)).toThrow('Invalid or expired token');
        });

        it('should reject refresh token used as access token', () => {
            const token = jwt.sign(
                { userId: 'user-123', type: 'refresh' },
                process.env.JWT_SECRET!,
                { expiresIn: '1h' }
            );

            expect(() => userService.verifyToken(token)).toThrow('Invalid token type');
        });

        it('should reject malformed token', () => {
            expect(() => userService.verifyToken('invalid.token.here')).toThrow();
        });

        it('should reject empty token', () => {
            expect(() => userService.verifyToken('')).toThrow();
        });
    });

    // =============================================
    // GET USER - POSITIVE CASES
    // =============================================
    describe('getUser - Positive Cases', () => {
        it('should return user by ID', async () => {
            mockQuery.mockResolvedValueOnce({
                rows: [{
                    id: 'user-123',
                    phoneNumber: '+1234567890',
                    displayName: 'Alice',
                    avatarUrl: null,
                    createdAt: new Date(),
                    updatedAt: new Date(),
                }],
                rowCount: 1,
            } as any);

            const result = await userService.getUser('user-123');

            expect(result).toBeDefined();
            expect(result?.displayName).toBe('Alice');
        });
    });

    // =============================================
    // GET USER - NEGATIVE CASES
    // =============================================
    describe('getUser - Negative Cases', () => {
        it('should return null for non-existent user', async () => {
            mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

            const result = await userService.getUser('non-existent-id');

            expect(result).toBeNull();
        });
    });

    // =============================================
    // PRE-KEY BUNDLE - POSITIVE CASES
    // =============================================
    describe('getPreKeyBundle - Positive Cases', () => {
        it('should return complete pre-key bundle', async () => {
            // Mock identity key
            mockQuery.mockResolvedValueOnce({
                rows: [{ public_key: 'identity-public-key' }],
                rowCount: 1,
            } as any);

            // Mock signed pre-key
            mockQuery.mockResolvedValueOnce({
                rows: [{ key_id: 1, public_key: 'signed-pk', signature: 'sig' }],
                rowCount: 1,
            } as any);

            // Mock one-time pre-key
            mockQuery.mockResolvedValueOnce({
                rows: [{ id: 1, key_id: 100, public_key: 'one-time-pk' }],
                rowCount: 1,
            } as any);

            const result = await userService.getPreKeyBundle('user-123');

            expect(result).toBeDefined();
            expect(result?.identityKey).toBe('identity-public-key');
            expect(result?.signedPreKey.keyId).toBe(1);
            expect(result?.preKey?.keyId).toBe(100);
        });

        it('should return bundle without one-time pre-key if exhausted', async () => {
            mockQuery.mockResolvedValueOnce({
                rows: [{ public_key: 'identity-pk' }],
                rowCount: 1,
            } as any);

            mockQuery.mockResolvedValueOnce({
                rows: [{ key_id: 1, public_key: 'signed-pk', signature: 'sig' }],
                rowCount: 1,
            } as any);

            // No one-time pre-keys available
            mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

            const result = await userService.getPreKeyBundle('user-123');

            expect(result).toBeDefined();
            expect(result?.preKey).toBeUndefined();
        });
    });

    // =============================================
    // PRE-KEY BUNDLE - NEGATIVE CASES
    // =============================================
    describe('getPreKeyBundle - Negative Cases', () => {
        it('should return null if identity key not found', async () => {
            mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

            const result = await userService.getPreKeyBundle('user-123');

            expect(result).toBeNull();
        });

        it('should return null if signed pre-key not found', async () => {
            mockQuery.mockResolvedValueOnce({
                rows: [{ public_key: 'identity-pk' }],
                rowCount: 1,
            } as any);

            // No signed pre-key
            mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 } as any);

            const result = await userService.getPreKeyBundle('user-123');

            expect(result).toBeNull();
        });
    });

    // =============================================
    // UPLOAD PRE-KEYS - POSITIVE CASES
    // =============================================
    describe('uploadPreKeys - Positive Cases', () => {
        it('should upload batch of pre-keys', async () => {
            mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 3 } as any);

            const preKeys = [
                { keyId: 1, publicKey: 'pk1' },
                { keyId: 2, publicKey: 'pk2' },
                { keyId: 3, publicKey: 'pk3' },
            ];

            await expect(
                userService.uploadPreKeys('user-123', preKeys)
            ).resolves.not.toThrow();

            expect(mockQuery).toHaveBeenCalled();
        });

        it('should handle empty pre-key array', async () => {
            await expect(
                userService.uploadPreKeys('user-123', [])
            ).resolves.not.toThrow();

            // Should not call database for empty array
            expect(mockQuery).not.toHaveBeenCalled();
        });
    });

    // =============================================
    // GET PRE-KEY COUNT - POSITIVE CASES
    // =============================================
    describe('getPreKeyCount - Positive Cases', () => {
        it('should return count of available pre-keys', async () => {
            mockQuery.mockResolvedValueOnce({
                rows: [{ count: '42' }],
                rowCount: 1,
            } as any);

            const count = await userService.getPreKeyCount('user-123');

            expect(count).toBe(42);
        });

        it('should return zero when no pre-keys', async () => {
            mockQuery.mockResolvedValueOnce({
                rows: [{ count: '0' }],
                rowCount: 1,
            } as any);

            const count = await userService.getPreKeyCount('user-123');

            expect(count).toBe(0);
        });
    });
});
