import { Client, types, mapping } from 'cassandra-driver';
import { config } from '../../config/index.js';
import { createLogger } from '../../shared/utils.js';

const logger = createLogger('Cassandra');

let client: Client | null = null;

/**
 * Initialize Cassandra client
 */
export async function initCassandra(): Promise<void> {
    if (client) {
        logger.warn('Cassandra client already initialized');
        return;
    }

    client = new Client({
        contactPoints: config.cassandra.contactPoints,
        localDataCenter: config.cassandra.localDataCenter,
        keyspace: config.cassandra.keyspace,
        pooling: {
            coreConnectionsPerHost: {
                [types.distance.local]: 2,
                [types.distance.remote]: 1,
            },
        },
        queryOptions: {
            consistency: types.consistencies.localQuorum,
            prepare: true,
        },
    });

    try {
        await client.connect();
        logger.info('Cassandra connected successfully', {
            hosts: client.hosts.length,
            keyspace: config.cassandra.keyspace,
        });
    } catch (error) {
        logger.error('Failed to connect to Cassandra', { error });
        throw error;
    }
}

/**
 * Get the Cassandra client
 */
export function getClient(): Client {
    if (!client) {
        throw new Error('Cassandra client not initialized. Call initCassandra() first.');
    }
    return client;
}

/**
 * Execute a CQL query
 */
export async function execute(
    query: string,
    params?: any[],
    options?: { prepare?: boolean; consistency?: types.consistencies }
): Promise<types.ResultSet> {
    const start = Date.now();
    const result = await getClient().execute(query, params, {
        prepare: options?.prepare ?? true,
        consistency: options?.consistency,
    });
    const duration = Date.now() - start;

    if (config.server.isDevelopment) {
        logger.debug('Query executed', {
            query: query.slice(0, 100),
            duration: `${duration}ms`,
            rows: result.rowLength,
        });
    }

    return result;
}

/**
 * Execute a batch of queries
 */
export async function batch(
    queries: Array<{ query: string; params?: any[] }>
): Promise<void> {
    const batchQueries = queries.map((q) => ({
        query: q.query,
        params: q.params,
    }));

    await getClient().batch(batchQueries, { prepare: true });
}

/**
 * Stream large result sets
 */
export function stream(
    query: string,
    params?: any[],
    options?: { fetchSize?: number }
): NodeJS.ReadableStream {
    return getClient().stream(query, params, {
        prepare: true,
        fetchSize: options?.fetchSize || 1000,
    });
}

/**
 * Close the Cassandra client
 */
export async function closeCassandra(): Promise<void> {
    if (client) {
        await client.shutdown();
        client = null;
        logger.info('Cassandra client closed');
    }
}

/**
 * Health check
 */
export async function healthCheck(): Promise<boolean> {
    try {
        await execute('SELECT now() FROM system.local');
        return true;
    } catch {
        return false;
    }
}

/**
 * Generate a TimeUUID (for message IDs)
 */
export function generateTimeUuid(): types.TimeUuid {
    return types.TimeUuid.now();
}

/**
 * Parse a TimeUUID from string
 */
export function parseTimeUuid(uuid: string): types.TimeUuid {
    return types.TimeUuid.fromString(uuid);
}
