/**
 * Jest Test Setup
 * 
 * This file runs before all tests and sets up:
 * - Environment variables for testing
 * - Mock configurations
 * - Global test utilities
 */

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-unit-testing-minimum-32-chars';
process.env.POSTGRES_HOST = 'localhost';
process.env.REDIS_HOST = 'localhost';
process.env.CASSANDRA_HOSTS = 'localhost';
process.env.KAFKA_BROKERS = 'localhost:9092';
process.env.S3_ENDPOINT = 'http://localhost:9000';

// Increase timeout for async tests
jest.setTimeout(10000);

// Global test utilities
global.testUtils = {
    generateUUID: () => 'test-uuid-' + Math.random().toString(36).substr(2, 9),
    generatePhoneNumber: () => '+1' + Math.floor(Math.random() * 9000000000 + 1000000000),
};

// Suppress console logs in tests (optional)
if (process.env.SILENT_TESTS === 'true') {
    global.console = {
        ...console,
        log: jest.fn(),
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
    };
}

// Clean up after all tests
afterAll(async () => {
    // Allow async operations to complete
    await new Promise((resolve) => setTimeout(resolve, 100));
});
