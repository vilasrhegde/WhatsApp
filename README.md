# WhatsApp Clone Backend

A production-grade, scalable chat application backend designed to handle C10M (10 million concurrent users).

## Architecture

- **Gateway Layer**: Stateless WebSocket servers holding persistent connections
- **Service Layer**: Business logic (Chat, Group, User, Presence services)
- **Data Layer**: Redis (ephemeral state), Cassandra (messages), PostgreSQL (users), S3 (media)
- **Message Queue**: Kafka for async group message fan-out

## Features

- ✅ Real-time 1-on-1 and group messaging
- ✅ E2E encryption (Signal Protocol key management)
- ✅ Read receipts (delivered ✓, read ✓✓)
- ✅ Presence indicators (online/typing)
- ✅ Offline message sync
- ✅ Media sharing via S3 pre-signed URLs

## Quick Start

```bash
# Install dependencies
npm install

# Start infrastructure (Redis, Kafka, Cassandra, PostgreSQL)
npm run docker:up

# Run database migrations
npm run db:migrate

# Start development server
npm run dev
```

## Project Structure

```
src/
├── config/          # Configuration management
├── gateway/         # WebSocket Gateway Layer
├── services/        # Business Logic Services
│   ├── chat/        # 1-on-1 messaging
│   ├── group/       # Group messaging with fan-out
│   ├── user/        # Authentication & key management
│   ├── presence/    # Online/typing indicators
│   ├── receipt/     # Read receipts
│   ├── offline/     # Offline message queue
│   ├── crypto/      # Signal Protocol keys
│   └── media/       # S3 pre-signed URLs
├── workers/         # Kafka consumer workers
├── database/        # DB schemas & connections
└── shared/          # Shared types & utilities
```

## Environment Variables

See `.env.example` for required configuration.

## API Documentation

See [API.md](./docs/API.md) for WebSocket message formats and REST endpoints.
