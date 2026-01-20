import { Pool, PoolClient, QueryResult } from 'pg';
import { config } from '../../config/index.js';
import { createLogger } from '../../shared/utils.js';

const logger = createLogger('PostgreSQL');

let pool: Pool | null = null;

/**
 * Initialize PostgreSQL connection pool
 */
export async function initPostgres(): Promise<void> {
    if (pool) {
        logger.warn('PostgreSQL pool already initialized');
        return;
    }

    pool = new Pool({
        host: config.postgres.host,
        port: config.postgres.port,
        user: config.postgres.user,
        password: config.postgres.password,
        database: config.postgres.database,
        max: 20,                    // Maximum connections in pool
        idleTimeoutMillis: 30000,   // Close idle connections after 30s
        connectionTimeoutMillis: 5000,
    });

    // Test connection
    try {
        const client = await pool.connect();
        await client.query('SELECT NOW()');
        client.release();
        logger.info('PostgreSQL connected successfully');
    } catch (error) {
        logger.error('Failed to connect to PostgreSQL', { error });
        throw error;
    }

    // Handle pool errors
    pool.on('error', (err) => {
        logger.error('Unexpected PostgreSQL pool error', { error: err.message });
    });
}

/**
 * Get the connection pool
 */
export function getPool(): Pool {
    if (!pool) {
        throw new Error('PostgreSQL pool not initialized. Call initPostgres() first.');
    }
    return pool;
}

/**
 * Execute a query with automatic connection handling
 */
export async function query<T = any>(
    text: string,
    params?: any[]
): Promise<QueryResult<T>> {
    const start = Date.now();
    const result = await getPool().query<T>(text, params);
    const duration = Date.now() - start;

    if (config.server.isDevelopment) {
        logger.debug('Query executed', {
            text: text.slice(0, 100),
            duration: `${duration}ms`,
            rows: result.rowCount
        });
    }

    return result;
}

/**
 * Execute multiple queries in a transaction
 */
export async function transaction<T>(
    callback: (client: PoolClient) => Promise<T>
): Promise<T> {
    const client = await getPool().connect();

    try {
        await client.query('BEGIN');
        const result = await callback(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

/**
 * Close the connection pool
 */
export async function closePostgres(): Promise<void> {
    if (pool) {
        await pool.end();
        pool = null;
        logger.info('PostgreSQL pool closed');
    }
}

/**
 * Health check
 */
export async function healthCheck(): Promise<boolean> {
    try {
        await query('SELECT 1');
        return true;
    } catch {
        return false;
    }
}
