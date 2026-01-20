import {
    S3Client,
    PutObjectCommand,
    GetObjectCommand,
    HeadObjectCommand,
    DeleteObjectCommand
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';
import { execute } from '../../database/cassandra/connection.js';
import { config } from '../../config/index.js';
import { createLogger } from '../../shared/utils.js';

const logger = createLogger('MediaService');

// Allowed MIME types
const ALLOWED_TYPES = {
    image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
    video: ['video/mp4', 'video/webm', 'video/quicktime'],
    audio: ['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/webm'],
    file: ['application/pdf', 'application/zip', 'text/plain'],
};

const MAX_FILE_SIZES = {
    image: 16 * 1024 * 1024,    // 16MB
    video: 100 * 1024 * 1024,   // 100MB
    audio: 16 * 1024 * 1024,    // 16MB
    file: 100 * 1024 * 1024,    // 100MB
};

export interface UploadUrlResult {
    mediaId: string;
    uploadUrl: string;
    expiresAt: Date;
}

export interface MediaMetadata {
    mediaId: string;
    uploaderId: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    downloadUrl: string;
    thumbnailUrl?: string;
}

/**
 * Media Service - S3 pre-signed URL generation
 * 
 * Flow (Side-Channel Upload):
 * 1. Client requests upload URL
 * 2. Server generates pre-signed S3 URL
 * 3. Client uploads directly to S3
 * 4. Client confirms upload, server stores metadata
 * 5. Server generates download URL
 */
export class MediaService {
    private s3Client: S3Client;

    constructor() {
        this.s3Client = new S3Client({
            endpoint: config.s3.endpoint,
            region: config.s3.region,
            credentials: {
                accessKeyId: config.s3.accessKeyId,
                secretAccessKey: config.s3.secretAccessKey,
            },
            forcePathStyle: true, // Required for MinIO
        });
    }

    /**
     * Generate pre-signed upload URL
     */
    async getUploadUrl(
        userId: string,
        fileName: string,
        mimeType: string,
        fileSize: number
    ): Promise<UploadUrlResult> {
        // Validate file type
        const mediaType = this.getMediaType(mimeType);
        if (!mediaType) {
            throw new Error(`Unsupported file type: ${mimeType}`);
        }

        // Validate file size
        const maxSize = MAX_FILE_SIZES[mediaType];
        if (fileSize > maxSize) {
            throw new Error(`File too large. Max size for ${mediaType}: ${maxSize / 1024 / 1024}MB`);
        }

        // Generate media ID and S3 key
        const mediaId = uuidv4();
        const extension = fileName.split('.').pop() || '';
        const s3Key = `${mediaType}/${userId}/${mediaId}.${extension}`;

        // Create pre-signed upload URL (15 minutes expiry)
        const command = new PutObjectCommand({
            Bucket: config.s3.bucket,
            Key: s3Key,
            ContentType: mimeType,
            ContentLength: fileSize,
            Metadata: {
                'uploader-id': userId,
                'original-filename': encodeURIComponent(fileName),
            },
        });

        const expiresIn = 15 * 60; // 15 minutes
        const uploadUrl = await getSignedUrl(this.s3Client, command, { expiresIn });
        const expiresAt = new Date(Date.now() + expiresIn * 1000);

        logger.debug('Upload URL generated', {
            mediaId,
            userId: userId.slice(0, 8),
            mimeType,
        });

        return { mediaId, uploadUrl, expiresAt };
    }

    /**
     * Confirm upload and store metadata
     */
    async confirmUpload(
        mediaId: string,
        userId: string,
        fileName: string,
        mimeType: string,
        fileSize: number
    ): Promise<MediaMetadata> {
        const mediaType = this.getMediaType(mimeType);
        const extension = fileName.split('.').pop() || '';
        const s3Key = `${mediaType}/${userId}/${mediaId}.${extension}`;

        // Verify file exists in S3
        try {
            await this.s3Client.send(new HeadObjectCommand({
                Bucket: config.s3.bucket,
                Key: s3Key,
            }));
        } catch (error) {
            throw new Error('File not found in storage. Upload may have failed.');
        }

        // Store metadata in Cassandra
        await execute(
            `INSERT INTO media_metadata (
        media_id, uploader_id, file_name, mime_type, file_size, s3_key, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [mediaId, userId, fileName, mimeType, fileSize, s3Key, new Date()]
        );

        // Generate download URL
        const downloadUrl = await this.getDownloadUrl(mediaId, s3Key);

        logger.info('Media upload confirmed', {
            mediaId,
            userId: userId.slice(0, 8),
            fileName,
        });

        return {
            mediaId,
            uploaderId: userId,
            fileName,
            mimeType,
            fileSize,
            downloadUrl,
        };
    }

    /**
     * Generate pre-signed download URL
     */
    async getDownloadUrl(mediaId: string, s3Key?: string): Promise<string> {
        // If s3Key not provided, look up from metadata
        if (!s3Key) {
            const result = await execute(
                'SELECT s3_key FROM media_metadata WHERE media_id = ?',
                [mediaId]
            );

            if (result.rowLength === 0) {
                throw new Error('Media not found');
            }

            s3Key = result.first().s3_key;
        }

        const command = new GetObjectCommand({
            Bucket: config.s3.bucket,
            Key: s3Key,
        });

        // 1 hour expiry for downloads
        const downloadUrl = await getSignedUrl(this.s3Client, command, {
            expiresIn: 60 * 60
        });

        return downloadUrl;
    }

    /**
     * Get media metadata
     */
    async getMetadata(mediaId: string): Promise<MediaMetadata | null> {
        const result = await execute(
            `SELECT * FROM media_metadata WHERE media_id = ?`,
            [mediaId]
        );

        if (result.rowLength === 0) return null;

        const row = result.first();
        const downloadUrl = await this.getDownloadUrl(mediaId, row.s3_key);

        return {
            mediaId: row.media_id.toString(),
            uploaderId: row.uploader_id.toString(),
            fileName: row.file_name,
            mimeType: row.mime_type,
            fileSize: row.file_size,
            downloadUrl,
            thumbnailUrl: row.thumbnail_s3_key
                ? await this.getDownloadUrl(mediaId, row.thumbnail_s3_key)
                : undefined,
        };
    }

    /**
     * Delete media
     */
    async deleteMedia(mediaId: string, userId: string): Promise<void> {
        // Get metadata
        const result = await execute(
            'SELECT uploader_id, s3_key, thumbnail_s3_key FROM media_metadata WHERE media_id = ?',
            [mediaId]
        );

        if (result.rowLength === 0) {
            throw new Error('Media not found');
        }

        const row = result.first();

        // Check ownership
        if (row.uploader_id.toString() !== userId) {
            throw new Error('Not authorized to delete this media');
        }

        // Delete from S3
        await this.s3Client.send(new DeleteObjectCommand({
            Bucket: config.s3.bucket,
            Key: row.s3_key,
        }));

        if (row.thumbnail_s3_key) {
            await this.s3Client.send(new DeleteObjectCommand({
                Bucket: config.s3.bucket,
                Key: row.thumbnail_s3_key,
            }));
        }

        // Delete metadata
        await execute('DELETE FROM media_metadata WHERE media_id = ?', [mediaId]);

        logger.info('Media deleted', { mediaId, userId: userId.slice(0, 8) });
    }

    /**
     * Get media type from MIME type
     */
    private getMediaType(mimeType: string): 'image' | 'video' | 'audio' | 'file' | null {
        for (const [type, mimes] of Object.entries(ALLOWED_TYPES)) {
            if (mimes.includes(mimeType)) {
                return type as 'image' | 'video' | 'audio' | 'file';
            }
        }
        return null;
    }
}

export const mediaService = new MediaService();
