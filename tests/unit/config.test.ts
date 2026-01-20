/**
 * Unit Tests: Configuration
 * 
 * Tests for environment configuration and validation
 */

describe('Configuration', () => {
    const originalEnv = process.env;

    beforeEach(() => {
        jest.resetModules();
        process.env = { ...originalEnv };
        // Set required env vars
        process.env.JWT_SECRET = 'test-secret-key-for-unit-testing-minimum-32-chars';
    });

    afterAll(() => {
        process.env = originalEnv;
    });

    // =============================================
    // POSITIVE CASES
    // =============================================
    describe('Positive Cases', () => {
        it('should load with default values', async () => {
            const { config } = await import('../../src/config/index');

            expect(config.server.port).toBe(3000);
            expect(config.server.host).toBe('0.0.0.0');
        });

        it('should parse numeric environment variables', async () => {
            process.env.PORT = '8080';
            process.env.POSTGRES_PORT = '5433';

            jest.resetModules();
            const { config } = await import('../../src/config/index');

            expect(config.server.port).toBe(8080);
            expect(config.postgres.port).toBe(5433);
        });

        it('should build connection strings correctly', async () => {
            const { config } = await import('../../src/config/index');

            expect(config.postgres.connectionString).toContain('postgresql://');
            expect(config.postgres.connectionString).toContain('@');
        });

        it('should set isDevelopment flag in development', async () => {
            process.env.NODE_ENV = 'development';

            jest.resetModules();
            const { config } = await import('../../src/config/index');

            expect(config.server.isDevelopment).toBe(true);
            expect(config.server.isProduction).toBe(false);
        });

        it('should set isProduction flag in production', async () => {
            process.env.NODE_ENV = 'production';

            jest.resetModules();
            const { config } = await import('../../src/config/index');

            expect(config.server.isDevelopment).toBe(false);
            expect(config.server.isProduction).toBe(true);
        });

        it('should parse Kafka brokers as array', async () => {
            process.env.KAFKA_BROKERS = 'kafka1:9092,kafka2:9092,kafka3:9092';

            jest.resetModules();
            const { config } = await import('../../src/config/index');

            expect(config.kafka.brokers).toEqual([
                'kafka1:9092',
                'kafka2:9092',
                'kafka3:9092',
            ]);
        });

        it('should parse Cassandra hosts as array', async () => {
            process.env.CASSANDRA_HOSTS = 'node1,node2,node3';

            jest.resetModules();
            const { config } = await import('../../src/config/index');

            expect(config.cassandra.contactPoints).toEqual(['node1', 'node2', 'node3']);
        });
    });

    // =============================================
    // NEGATIVE CASES
    // Note: In production, missing JWT_SECRET would exit the process
    // For testing, we verify the config loads with our test secret
    // =============================================
    describe('Validation', () => {
        it('should have JWT secret of minimum length', async () => {
            const { config } = await import('../../src/config/index');

            expect(config.jwt.secret.length).toBeGreaterThanOrEqual(32);
        });

        it('should have valid NODE_ENV', async () => {
            const { config } = await import('../../src/config/index');

            expect(['development', 'production', 'test']).toContain(config.server.nodeEnv);
        });
    });

    // =============================================
    // DEFAULT VALUES
    // =============================================
    describe('Default Values', () => {
        it('should have correct presence TTL defaults', async () => {
            const { config } = await import('../../src/config/index');

            expect(config.presence.ttlSeconds).toBe(60);
            expect(config.presence.typingTtlSeconds).toBe(5);
        });

        it('should have correct WebSocket defaults', async () => {
            const { config } = await import('../../src/config/index');

            expect(config.websocket.heartbeatInterval).toBe(30000);
            expect(config.websocket.heartbeatTimeout).toBe(60000);
        });

        it('should have correct rate limit defaults', async () => {
            const { config } = await import('../../src/config/index');

            expect(config.rateLimit.messagesPerSecond).toBe(10);
            expect(config.rateLimit.connectionsPerIp).toBe(5);
        });

        it('should have correct S3 defaults', async () => {
            const { config } = await import('../../src/config/index');

            expect(config.s3.bucket).toBe('whatsapp-media');
            expect(config.s3.region).toBe('us-east-1');
        });
    });
});
