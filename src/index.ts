import { createLogger } from './shared/utils.js';
import { config } from './config/index.js';

// Database connections
import { initPostgres, closePostgres } from './database/postgres/connection.js';
import { initCassandra, closeCassandra } from './database/cassandra/connection.js';
import { initRedis, closeRedis } from './database/redis/connection.js';

// Services
import { groupService } from './services/group/GroupService.js';
import { presenceService } from './services/presence/PresenceService.js';

// Gateway
import { wsGateway } from './gateway/WebSocketServer.js';

// Workers
import { fanOutWorker } from './workers/FanOutWorker.js';

const logger = createLogger('Main');

async function main() {
    logger.info('🚀 Starting WhatsApp Clone Backend...', {
        nodeEnv: config.server.nodeEnv,
        port: config.server.port,
        gatewayId: config.server.gatewayId,
    });

    try {
        // Phase 1: Initialize database connections
        logger.info('Connecting to databases...');
        await initRedis();
        await initPostgres();
        await initCassandra();

        // Phase 2: Initialize services
        logger.info('Initializing services...');
        await groupService.initialize();
        await presenceService.initialize();

        // Phase 3: Start Kafka workers
        logger.info('Starting Kafka workers...');
        await fanOutWorker.start();

        // Phase 4: Start WebSocket Gateway
        logger.info('Starting WebSocket gateway...');
        await wsGateway.start();

        logger.info('✅ Server started successfully', {
            port: config.server.port,
            gatewayId: config.server.gatewayId,
        });

    } catch (error: any) {
        logger.error('Failed to start server', { error: error.message });
        process.exit(1);
    }

    // Graceful shutdown handler
    const shutdown = async (signal: string) => {
        logger.info(`Received ${signal}, shutting down gracefully...`);

        try {
            // Stop accepting new connections
            await wsGateway.shutdown();

            // Stop workers
            await fanOutWorker.stop();

            // Shutdown services
            await groupService.shutdown();

            // Close database connections
            await closeRedis();
            await closeCassandra();
            await closePostgres();

            logger.info('Shutdown complete');
            process.exit(0);
        } catch (error: any) {
            logger.error('Error during shutdown', { error: error.message });
            process.exit(1);
        }
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

main();
