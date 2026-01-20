-- WhatsApp Clone: Cassandra Schema
-- Purpose: Message history (write-optimized), read receipts, offline queue

-- Create keyspace
CREATE KEYSPACE IF NOT EXISTS whatsapp
WITH replication = {
    'class': 'SimpleStrategy',
    'replication_factor': 1
};

USE whatsapp;

-- ============================================
-- MESSAGES TABLE
-- Partitioned by chat_id for even distribution
-- Clustered by message_id (TIMEUUID) for ordered retrieval
-- ============================================
CREATE TABLE IF NOT EXISTS messages (
    chat_id UUID,                    -- Partition key: individual chat or group
    message_id TIMEUUID,             -- Clustering key: time-based UUID
    sender_id UUID,
    recipient_id UUID,               -- Individual user or group ID
    recipient_type TEXT,             -- 'individual' | 'group'
    message_type TEXT,               -- 'text' | 'image' | 'video' | 'audio' | 'file'
    encrypted_payload BLOB,          -- E2E encrypted content
    iv BLOB,                         -- Initialization vector
    key_version INT,                 -- Encryption key version
    server_timestamp TIMESTAMP,      -- Server receipt time
    client_timestamp BIGINT,         -- Client-provided timestamp (ms)
    request_id TEXT,                 -- Idempotency key
    PRIMARY KEY ((chat_id), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC)
AND compaction = {'class': 'TimeWindowCompactionStrategy', 'compaction_window_size': 1, 'compaction_window_unit': 'DAYS'}
AND gc_grace_seconds = 864000;      -- 10 days

-- Index for looking up messages by request_id (idempotency check)
CREATE INDEX IF NOT EXISTS idx_messages_request_id ON messages(request_id);

-- ============================================
-- MESSAGE STATUS TABLE
-- Tracks delivery and read status per message per recipient
-- ============================================
CREATE TABLE IF NOT EXISTS message_status (
    message_id TIMEUUID,
    recipient_id UUID,
    status TEXT,                     -- 'sent' | 'delivered' | 'read'
    updated_at TIMESTAMP,
    PRIMARY KEY ((message_id), recipient_id)
);

-- ============================================
-- USER MESSAGES TIMELINE
-- Secondary index for fetching all messages for a user
-- Used for offline sync and search
-- ============================================
CREATE TABLE IF NOT EXISTS user_messages (
    user_id UUID,
    message_id TIMEUUID,
    chat_id UUID,
    sender_id UUID,
    message_type TEXT,
    is_sender BOOLEAN,               -- True if user is the sender
    created_at TIMESTAMP,
    PRIMARY KEY ((user_id), message_id)
) WITH CLUSTERING ORDER BY (message_id DESC);

-- ============================================
-- CHAT METADATA
-- Last message info for chat list display
-- ============================================
CREATE TABLE IF NOT EXISTS chat_metadata (
    user_id UUID,
    chat_id UUID,
    chat_type TEXT,                  -- 'individual' | 'group'
    other_user_id UUID,              -- For individual chats
    group_id UUID,                   -- For group chats
    last_message_id TIMEUUID,
    last_message_preview TEXT,       -- First 100 chars (unencrypted preview if available)
    last_message_time TIMESTAMP,
    unread_count INT,
    muted BOOLEAN,
    pinned BOOLEAN,
    PRIMARY KEY ((user_id), last_message_time, chat_id)
) WITH CLUSTERING ORDER BY (last_message_time DESC, chat_id ASC);

-- ============================================
-- OFFLINE MESSAGE QUEUE
-- Stores message IDs pending delivery to offline users
-- ============================================
CREATE TABLE IF NOT EXISTS offline_queue (
    user_id UUID,
    message_id TIMEUUID,
    chat_id UUID,
    priority INT,                    -- Higher = more important
    created_at TIMESTAMP,
    PRIMARY KEY ((user_id), created_at, message_id)
) WITH CLUSTERING ORDER BY (created_at ASC, message_id ASC)
AND default_time_to_live = 2592000; -- 30 days TTL

-- ============================================
-- MEDIA METADATA
-- Stores metadata for uploaded media files
-- ============================================
CREATE TABLE IF NOT EXISTS media_metadata (
    media_id UUID PRIMARY KEY,
    uploader_id UUID,
    file_name TEXT,
    mime_type TEXT,
    file_size BIGINT,
    s3_key TEXT,
    thumbnail_s3_key TEXT,
    width INT,
    height INT,
    duration_seconds INT,            -- For audio/video
    created_at TIMESTAMP
);

-- ============================================
-- USER LAST SEEN
-- Denormalized for fast presence queries
-- ============================================
CREATE TABLE IF NOT EXISTS user_last_seen (
    user_id UUID PRIMARY KEY,
    last_seen TIMESTAMP,
    is_online BOOLEAN
);
