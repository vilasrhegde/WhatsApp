/**
 * Unit Tests: Media Service
 * 
 * Tests for MediaService S3 pre-signed URL generation
 */

// Mock AWS SDK
jest.mock('@aws-sdk/client-s3', () => ({
    S3Client: jest.fn().mockImplementation(() => ({
        send: jest.fn(),
    })),
    PutObjectCommand: jest.fn(),
    GetObjectCommand: jest.fn(),
    HeadObjectCommand: jest.fn(),
    DeleteObjectCommand: jest.fn(),
}));

jest.mock('@aws-sdk/s3-request-presigner', () => ({
    getSignedUrl: jest.fn().mockResolvedValue('https://s3.example.com/signed-url'),
}));

jest.mock('../../src/database/cassandra/connection', () => ({
    execute: jest.fn(),
}));

import { MediaService } from '../../src/services/media/MediaService';
import { S3Client, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { execute } from '../../src/database/cassandra/connection';

const mockExecute = execute as jest.MockedFunction<typeof execute>;
const mockGetSignedUrl = getSignedUrl as jest.MockedFunction<typeof getSignedUrl>;

describe('MediaService', () => {
    let mediaService: MediaService;
    let mockS3Send: jest.Mock;

    beforeEach(() => {
        jest.clearAllMocks();
        mockS3Send = jest.fn();
        (S3Client as jest.Mock).mockImplementation(() => ({
            send: mockS3Send,
        }));
        mediaService = new MediaService();
    });

    // =============================================
    // GET UPLOAD URL - POSITIVE CASES
    // =============================================
    describe('getUploadUrl - Positive Cases', () => {
        it('should generate upload URL for image', async () => {
            const result = await mediaService.getUploadUrl(
                'user-123',
                'photo.jpg',
                'image/jpeg',
                1024 * 1024 // 1MB
            );

            expect(result.mediaId).toBeDefined();
            expect(result.uploadUrl).toContain('signed-url');
            expect(result.expiresAt).toBeInstanceOf(Date);
        });

        it('should generate upload URL for video', async () => {
            const result = await mediaService.getUploadUrl(
                'user-123',
                'video.mp4',
                'video/mp4',
                10 * 1024 * 1024 // 10MB
            );

            expect(result.mediaId).toBeDefined();
            expect(result.uploadUrl).toBeDefined();
        });

        it('should generate upload URL for audio', async () => {
            const result = await mediaService.getUploadUrl(
                'user-123',
                'voice.mp3',
                'audio/mpeg',
                2 * 1024 * 1024 // 2MB
            );

            expect(result.mediaId).toBeDefined();
        });

        it('should generate upload URL for PDF', async () => {
            const result = await mediaService.getUploadUrl(
                'user-123',
                'document.pdf',
                'application/pdf',
                5 * 1024 * 1024 // 5MB
            );

            expect(result.mediaId).toBeDefined();
        });

        it('should generate unique media IDs', async () => {
            const result1 = await mediaService.getUploadUrl(
                'user-123',
                'file1.jpg',
                'image/jpeg',
                1024
            );

            const result2 = await mediaService.getUploadUrl(
                'user-123',
                'file2.jpg',
                'image/jpeg',
                1024
            );

            expect(result1.mediaId).not.toBe(result2.mediaId);
        });
    });

    // =============================================
    // GET UPLOAD URL - NEGATIVE CASES
    // =============================================
    describe('getUploadUrl - Negative Cases', () => {
        it('should reject unsupported file type', async () => {
            await expect(
                mediaService.getUploadUrl(
                    'user-123',
                    'script.exe',
                    'application/x-executable',
                    1024
                )
            ).rejects.toThrow('Unsupported file type');
        });

        it('should reject image over 16MB', async () => {
            await expect(
                mediaService.getUploadUrl(
                    'user-123',
                    'huge.jpg',
                    'image/jpeg',
                    17 * 1024 * 1024
                )
            ).rejects.toThrow('File too large');
        });

        it('should reject video over 100MB', async () => {
            await expect(
                mediaService.getUploadUrl(
                    'user-123',
                    'huge.mp4',
                    'video/mp4',
                    101 * 1024 * 1024
                )
            ).rejects.toThrow('File too large');
        });

        it('should reject unknown MIME type', async () => {
            await expect(
                mediaService.getUploadUrl(
                    'user-123',
                    'file.xyz',
                    'application/unknown',
                    1024
                )
            ).rejects.toThrow('Unsupported file type');
        });
    });

    // =============================================
    // CONFIRM UPLOAD - POSITIVE CASES
    // =============================================
    describe('confirmUpload - Positive Cases', () => {
        it('should confirm upload and store metadata', async () => {
            // Mock S3 HeadObject (file exists)
            mockS3Send.mockResolvedValueOnce({});

            // Mock Cassandra insert
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any);

            const result = await mediaService.confirmUpload(
                'media-123',
                'user-456',
                'photo.jpg',
                'image/jpeg',
                1024 * 1024
            );

            expect(result.mediaId).toBe('media-123');
            expect(result.uploaderId).toBe('user-456');
            expect(result.fileName).toBe('photo.jpg');
            expect(result.downloadUrl).toBeDefined();
        });
    });

    // =============================================
    // CONFIRM UPLOAD - NEGATIVE CASES
    // =============================================
    describe('confirmUpload - Negative Cases', () => {
        it('should reject if file not found in S3', async () => {
            // Mock S3 HeadObject (file not found)
            mockS3Send.mockRejectedValueOnce(new Error('Not Found'));

            await expect(
                mediaService.confirmUpload(
                    'media-123',
                    'user-456',
                    'photo.jpg',
                    'image/jpeg',
                    1024
                )
            ).rejects.toThrow('File not found in storage');
        });
    });

    // =============================================
    // GET DOWNLOAD URL - POSITIVE CASES
    // =============================================
    describe('getDownloadUrl - Positive Cases', () => {
        it('should generate download URL with s3Key', async () => {
            const url = await mediaService.getDownloadUrl(
                'media-123',
                'image/user-456/media-123.jpg'
            );

            expect(url).toContain('signed-url');
            expect(mockGetSignedUrl).toHaveBeenCalled();
        });

        it('should lookup s3Key if not provided', async () => {
            mockExecute.mockResolvedValueOnce({
                rowLength: 1,
                first: () => ({ s3_key: 'image/user/media.jpg' }),
                rows: [{ s3_key: 'image/user/media.jpg' }],
            } as any);

            const url = await mediaService.getDownloadUrl('media-123');

            expect(url).toBeDefined();
            expect(mockExecute).toHaveBeenCalled();
        });
    });

    // =============================================
    // GET DOWNLOAD URL - NEGATIVE CASES
    // =============================================
    describe('getDownloadUrl - Negative Cases', () => {
        it('should throw if media not found', async () => {
            mockExecute.mockResolvedValueOnce({
                rowLength: 0,
                rows: [],
            } as any);

            await expect(
                mediaService.getDownloadUrl('non-existent')
            ).rejects.toThrow('Media not found');
        });
    });

    // =============================================
    // GET METADATA - POSITIVE CASES
    // =============================================
    describe('getMetadata - Positive Cases', () => {
        it('should return media metadata', async () => {
            mockExecute.mockResolvedValueOnce({
                rowLength: 1,
                first: () => ({
                    media_id: { toString: () => 'media-123' },
                    uploader_id: { toString: () => 'user-456' },
                    file_name: 'photo.jpg',
                    mime_type: 'image/jpeg',
                    file_size: 1024,
                    s3_key: 'image/user-456/media-123.jpg',
                    thumbnail_s3_key: null,
                }),
                rows: [],
            } as any);

            const metadata = await mediaService.getMetadata('media-123');

            expect(metadata?.mediaId).toBe('media-123');
            expect(metadata?.fileName).toBe('photo.jpg');
            expect(metadata?.downloadUrl).toBeDefined();
        });
    });

    // =============================================
    // GET METADATA - NEGATIVE CASES
    // =============================================
    describe('getMetadata - Negative Cases', () => {
        it('should return null for unknown media', async () => {
            mockExecute.mockResolvedValueOnce({
                rowLength: 0,
                rows: [],
            } as any);

            const metadata = await mediaService.getMetadata('non-existent');

            expect(metadata).toBeNull();
        });
    });

    // =============================================
    // DELETE MEDIA - POSITIVE CASES
    // =============================================
    describe('deleteMedia - Positive Cases', () => {
        it('should delete media owned by user', async () => {
            mockExecute.mockResolvedValueOnce({
                rowLength: 1,
                first: () => ({
                    uploader_id: { toString: () => 'user-123' },
                    s3_key: 'image/user-123/media.jpg',
                    thumbnail_s3_key: null,
                }),
                rows: [],
            } as any);

            mockS3Send.mockResolvedValueOnce({}); // Delete file
            mockExecute.mockResolvedValueOnce({ rowLength: 0, rows: [] } as any); // Delete metadata

            await expect(
                mediaService.deleteMedia('media-123', 'user-123')
            ).resolves.not.toThrow();
        });
    });

    // =============================================
    // DELETE MEDIA - NEGATIVE CASES
    // =============================================
    describe('deleteMedia - Negative Cases', () => {
        it('should reject delete by non-owner', async () => {
            mockExecute.mockResolvedValueOnce({
                rowLength: 1,
                first: () => ({
                    uploader_id: { toString: () => 'user-123' },
                    s3_key: 'image/user-123/media.jpg',
                    thumbnail_s3_key: null,
                }),
                rows: [],
            } as any);

            await expect(
                mediaService.deleteMedia('media-123', 'other-user')
            ).rejects.toThrow('Not authorized');
        });

        it('should reject delete of non-existent media', async () => {
            mockExecute.mockResolvedValueOnce({
                rowLength: 0,
                rows: [],
            } as any);

            await expect(
                mediaService.deleteMedia('non-existent', 'user-123')
            ).rejects.toThrow('Media not found');
        });
    });
});
