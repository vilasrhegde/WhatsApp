import { z } from 'zod';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Environment schema validation
const envSchema = z.object({
    // Server
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.string().transform(Number).default('3000'),
    HOST: z.string().default('0.0.0.0'),
    GATEWAY_ID: z.string().default('gateway-1'),

    // PostgreSQL
    POSTGRES_HOST: z.string().default('localhost'),
    POSTGRES_PORT: z.string().transform(Number).default('5432'),
    POSTGRES_USER: z.string().default('whatsapp'),
    POSTGRES_PASSWORD: z.string().default('whatsapp_secret'),
    POSTGRES_DB: z.string().default('whatsapp'),

    // Redis
    REDIS_HOST: z.string().default('localhost'),
    REDIS_PORT: z.string().transform(Number).default('6379'),
    REDIS_PASSWORD: z.string().optional(),

    // Cassandra
    CASSANDRA_HOSTS: z.string().default('localhost'),
    CASSANDRA_PORT: z.string().transform(Number).default('9042'),
    CASSANDRA_KEYSPACE: z.string().default('whatsapp'),
    CASSANDRA_DATACENTER: z.string().default('datacenter1'),

    // Kafka
    KAFKA_BROKERS: z.string().default('localhost:29092'),
    KAFKA_CLIENT_ID: z.string().default('whatsapp-backend'),
    KAFKA_GROUP_ID: z.string().default('whatsapp-consumers'),

    // S3/MinIO
    S3_ENDPOINT: z.string().default('http://localhost:9000'),
    S3_ACCESS_KEY: z.string().default('minioadmin'),
    S3_SECRET_KEY: z.string().default('minioadmin123'),
    S3_BUCKET: z.string().default('whatsapp-media'),
    S3_REGION: z.string().default('us-east-1'),

    // JWT
    JWT_SECRET: z.string().min(32),
    JWT_EXPIRES_IN: z.string().default('7d'),
    JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),

    // WebSocket
    WS_HEARTBEAT_INTERVAL: z.string().transform(Number).default('30000'),
    WS_HEARTBEAT_TIMEOUT: z.string().transform(Number).default('60000'),

    // Presence
    PRESENCE_TTL_SECONDS: z.string().transform(Number).default('60'),
    TYPING_TTL_SECONDS: z.string().transform(Number).default('5'),

    // Rate Limiting
    RATE_LIMIT_MESSAGES_PER_SECOND: z.string().transform(Number).default('10'),
    RATE_LIMIT_CONNECTIONS_PER_IP: z.string().transform(Number).default('5'),
});

// Parse and validate environment
const parseEnv = () => {
    const result = envSchema.safeParse(process.env);

    if (!result.success) {
        console.error('❌ Invalid environment variables:');
        console.error(result.error.format());
        process.exit(1);
    }

    return result.data;
};

export const env = parseEnv();

// Derived configurations
export const config = {
    server: {
        nodeEnv: env.NODE_ENV,
        port: env.PORT,
        host: env.HOST,
        gatewayId: env.GATEWAY_ID,
        isDevelopment: env.NODE_ENV === 'development',
        isProduction: env.NODE_ENV === 'production',
    },

    postgres: {
        host: env.POSTGRES_HOST,
        port: env.POSTGRES_PORT,
        user: env.POSTGRES_USER,
        password: env.POSTGRES_PASSWORD,
        database: env.POSTGRES_DB,
        connectionString: `postgresql://${env.POSTGRES_USER}:${env.POSTGRES_PASSWORD}@${env.POSTGRES_HOST}:${env.POSTGRES_PORT}/${env.POSTGRES_DB}`,
    },

    redis: {
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
        password: env.REDIS_PASSWORD || undefined,
    },

    cassandra: {
        contactPoints: env.CASSANDRA_HOSTS.split(','),
        port: env.CASSANDRA_PORT,
        keyspace: env.CASSANDRA_KEYSPACE,
        localDataCenter: env.CASSANDRA_DATACENTER,
    },

    kafka: {
        brokers: env.KAFKA_BROKERS.split(','),
        clientId: env.KAFKA_CLIENT_ID,
        groupId: env.KAFKA_GROUP_ID,
    },

    s3: {
        endpoint: env.S3_ENDPOINT,
        accessKeyId: env.S3_ACCESS_KEY,
        secretAccessKey: env.S3_SECRET_KEY,
        bucket: env.S3_BUCKET,
        region: env.S3_REGION,
    },

    jwt: {
        secret: env.JWT_SECRET,
        expiresIn: env.JWT_EXPIRES_IN,
        refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
    },

    websocket: {
        heartbeatInterval: env.WS_HEARTBEAT_INTERVAL,
        heartbeatTimeout: env.WS_HEARTBEAT_TIMEOUT,
    },

    presence: {
        ttlSeconds: env.PRESENCE_TTL_SECONDS,
        typingTtlSeconds: env.TYPING_TTL_SECONDS,
    },

    rateLimit: {
        messagesPerSecond: env.RATE_LIMIT_MESSAGES_PER_SECOND,
        connectionsPerIp: env.RATE_LIMIT_CONNECTIONS_PER_IP,
    },
} as const;

export type Config = typeof config;
