import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { query, transaction } from '../../database/postgres/connection.js';
import { config } from '../../config/index.js';
import { createLogger } from '../../shared/utils.js';
import { User, PreKeyBundle } from '../../shared/types.js';

const logger = createLogger('UserService');

export interface RegisterResult {
    userId: string;
    accessToken: string;
    refreshToken: string;
}

export interface LoginResult {
    user: User;
    accessToken: string;
    refreshToken: string;
}

/**
 * User Service - Authentication and key management
 * 
 * Responsibilities:
 * 1. User registration and login
 * 2. JWT token management
 * 3. Signal Protocol key storage (identity, signed pre-keys, one-time pre-keys)
 */
export class UserService {

    /**
     * Register a new user
     */
    async register(
        phoneNumber: string,
        displayName: string,
        identityPublicKey: string
    ): Promise<RegisterResult> {
        // Check if phone number already exists
        const existing = await query<{ id: string }>(
            'SELECT id FROM users WHERE phone_number = $1',
            [phoneNumber]
        );

        if (existing.rows.length > 0) {
            throw new Error('Phone number already registered');
        }

        // Create user and identity key in transaction
        const userId = await transaction(async (client) => {
            const userResult = await client.query<{ id: string }>(
                `INSERT INTO users (phone_number, display_name) VALUES ($1, $2) RETURNING id`,
                [phoneNumber, displayName]
            );

            const id = userResult.rows[0].id;

            // Store identity key
            await client.query(
                `INSERT INTO identity_keys (user_id, public_key) VALUES ($1, $2)`,
                [id, identityPublicKey]
            );

            return id;
        });

        // Generate tokens
        const { accessToken, refreshToken } = await this.generateTokens(userId);

        logger.info('User registered', { userId, phoneNumber: phoneNumber.slice(0, 4) + '***' });

        return { userId, accessToken, refreshToken };
    }

    /**
     * Login user (simplified - would normally verify OTP)
     */
    async login(phoneNumber: string): Promise<LoginResult> {
        const result = await query<User>(
            `SELECT id, phone_number as "phoneNumber", display_name as "displayName", 
              avatar_url as "avatarUrl", created_at as "createdAt", updated_at as "updatedAt"
       FROM users WHERE phone_number = $1`,
            [phoneNumber]
        );

        if (result.rows.length === 0) {
            throw new Error('User not found');
        }

        const user = result.rows[0];
        const { accessToken, refreshToken } = await this.generateTokens(user.id);

        logger.info('User logged in', { userId: user.id });

        return { user, accessToken, refreshToken };
    }

    /**
     * Generate access and refresh tokens
     */
    private async generateTokens(userId: string): Promise<{ accessToken: string; refreshToken: string }> {
        const accessToken = jwt.sign(
            { userId, type: 'access' },
            config.jwt.secret,
            { expiresIn: config.jwt.expiresIn }
        );

        const refreshToken = jwt.sign(
            { userId, type: 'refresh' },
            config.jwt.secret,
            { expiresIn: config.jwt.refreshExpiresIn }
        );

        // Store refresh token hash (simplified - should hash in production)
        await query(
            `INSERT INTO auth_tokens (user_id, refresh_token_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '30 days')`,
            [userId, refreshToken.slice(-64)]
        );

        return { accessToken, refreshToken };
    }

    /**
     * Verify access token
     */
    verifyToken(token: string): { userId: string } {
        try {
            const payload = jwt.verify(token, config.jwt.secret) as { userId: string; type: string };
            if (payload.type !== 'access') {
                throw new Error('Invalid token type');
            }
            return { userId: payload.userId };
        } catch (error) {
            throw new Error('Invalid or expired token');
        }
    }

    /**
     * Get user by ID
     */
    async getUser(userId: string): Promise<User | null> {
        const result = await query<User>(
            `SELECT id, phone_number as "phoneNumber", display_name as "displayName",
              avatar_url as "avatarUrl", created_at as "createdAt", updated_at as "updatedAt"
       FROM users WHERE id = $1`,
            [userId]
        );

        return result.rows[0] || null;
    }

    /**
     * Upload signed pre-key (rotated periodically)
     */
    async uploadSignedPreKey(
        userId: string,
        keyId: number,
        publicKey: string,
        signature: string
    ): Promise<void> {
        await query(
            `INSERT INTO signed_pre_keys (user_id, key_id, public_key, signature)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, key_id) DO UPDATE SET
         public_key = EXCLUDED.public_key,
         signature = EXCLUDED.signature,
         created_at = NOW()`,
            [userId, keyId, publicKey, signature]
        );

        logger.debug('Signed pre-key uploaded', { userId: userId.slice(0, 8), keyId });
    }

    /**
     * Upload one-time pre-keys (batch)
     */
    async uploadPreKeys(
        userId: string,
        preKeys: Array<{ keyId: number; publicKey: string }>
    ): Promise<void> {
        if (preKeys.length === 0) return;

        // Batch insert
        const values = preKeys.map((_, i) =>
            `($1, $${i * 2 + 2}, $${i * 2 + 3})`
        ).join(', ');

        const params = [userId];
        preKeys.forEach(pk => {
            params.push(pk.keyId as any, pk.publicKey);
        });

        await query(
            `INSERT INTO pre_keys (user_id, key_id, public_key) VALUES ${values}
       ON CONFLICT (user_id, key_id) DO NOTHING`,
            params
        );

        logger.debug('Pre-keys uploaded', { userId: userId.slice(0, 8), count: preKeys.length });
    }

    /**
     * Get pre-key bundle for initiating E2E session
     */
    async getPreKeyBundle(userId: string): Promise<PreKeyBundle | null> {
        // Get identity key
        const identityResult = await query<{ public_key: string }>(
            'SELECT public_key FROM identity_keys WHERE user_id = $1',
            [userId]
        );

        if (identityResult.rows.length === 0) return null;

        // Get latest signed pre-key
        const signedResult = await query<{ key_id: number; public_key: string; signature: string }>(
            `SELECT key_id, public_key, signature FROM signed_pre_keys 
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
            [userId]
        );

        if (signedResult.rows.length === 0) return null;

        // Get and consume one-time pre-key
        const preKeyResult = await query<{ id: number; key_id: number; public_key: string }>(
            `UPDATE pre_keys SET used = true, used_at = NOW()
       WHERE id = (
         SELECT id FROM pre_keys WHERE user_id = $1 AND used = false
         ORDER BY key_id LIMIT 1
       )
       RETURNING id, key_id, public_key`,
            [userId]
        );

        const bundle: PreKeyBundle = {
            identityKey: identityResult.rows[0].public_key,
            signedPreKey: {
                keyId: signedResult.rows[0].key_id,
                publicKey: signedResult.rows[0].public_key,
                signature: signedResult.rows[0].signature,
            },
        };

        // Include one-time pre-key if available
        if (preKeyResult.rows.length > 0) {
            bundle.preKey = {
                keyId: preKeyResult.rows[0].key_id,
                publicKey: preKeyResult.rows[0].public_key,
            };
        }

        logger.debug('Pre-key bundle fetched', {
            userId: userId.slice(0, 8),
            hasOneTimeKey: !!bundle.preKey
        });

        return bundle;
    }

    /**
     * Get available pre-key count (for replenishment reminders)
     */
    async getPreKeyCount(userId: string): Promise<number> {
        const result = await query<{ count: string }>(
            'SELECT COUNT(*) as count FROM pre_keys WHERE user_id = $1 AND used = false',
            [userId]
        );
        return parseInt(result.rows[0].count, 10);
    }
}

export const userService = new UserService();
