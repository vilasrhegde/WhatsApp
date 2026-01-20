/**
 * Search Service
 * 
 * Provides message search functionality
 */

import { cassandraManager } from '@database/cassandra/connection';
import { logger } from '@shared/utils';

export interface SearchResult {
    messageId: string;
    chatId: string;
    senderId: string;
    content: string;
    timestamp: Date;
    matchedText: string;
}

export class SearchService {
    /**
     * Search messages for a user
     */
    async searchMessages(
        userId: string,
        query: string,
        limit: number = 50
    ): Promise<SearchResult[]> {
        if (!query || query.length < 2) {
            return [];
        }

        const searchTerm = query.toLowerCase();

        try {
            // Get user's chat timeline
            const timelineQuery = `
        SELECT message_id, chat_id, content, sender_id, created_at
        FROM user_messages
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT 500
      `;

            const result = await cassandraManager.execute(timelineQuery, [userId]);

            const matches: SearchResult[] = [];

            for (const row of result.rows) {
                const content = row.content?.encrypted_payload || '';

                // Simple text search (in production, use decoded content or Elasticsearch)
                if (content.toLowerCase().includes(searchTerm)) {
                    matches.push({
                        messageId: row.message_id.toString(),
                        chatId: row.chat_id.toString(),
                        senderId: row.sender_id,
                        content,
                        timestamp: row.created_at,
                        matchedText: this.extractMatch(content, searchTerm),
                    });
                }

                if (matches.length >= limit) break;
            }

            logger.debug(`Found ${matches.length} messages matching "${query}"`);
            return matches;
        } catch (error) {
            logger.error('Search failed:', error);
            return [];
        }
    }

    /**
     * Search within a specific chat
     */
    async searchInChat(
        chatId: string,
        query: string,
        limit: number = 50
    ): Promise<SearchResult[]> {
        if (!query || query.length < 2) {
            return [];
        }

        const searchTerm = query.toLowerCase();

        try {
            const messagesQuery = `
        SELECT message_id, sender_id, content, created_at
        FROM messages
        WHERE chat_id = ?
        ORDER BY created_at DESC
        LIMIT 500
      `;

            const result = await cassandraManager.execute(messagesQuery, [chatId]);

            const matches: SearchResult[] = [];

            for (const row of result.rows) {
                const content = row.content?.encrypted_payload || '';

                if (content.toLowerCase().includes(searchTerm)) {
                    matches.push({
                        messageId: row.message_id.toString(),
                        chatId,
                        senderId: row.sender_id,
                        content,
                        timestamp: row.created_at,
                        matchedText: this.extractMatch(content, searchTerm),
                    });
                }

                if (matches.length >= limit) break;
            }

            return matches;
        } catch (error) {
            logger.error('Chat search failed:', error);
            return [];
        }
    }

    /**
     * Extract context around matching text
     */
    private extractMatch(content: string, searchTerm: string): string {
        const lowerContent = content.toLowerCase();
        const index = lowerContent.indexOf(searchTerm);

        if (index === -1) return content.substring(0, 100);

        const start = Math.max(0, index - 30);
        const end = Math.min(content.length, index + searchTerm.length + 30);

        let match = content.substring(start, end);
        if (start > 0) match = '...' + match;
        if (end < content.length) match = match + '...';

        return match;
    }

    /**
     * Get search suggestions based on recent searches
     */
    async getSuggestions(userId: string): Promise<string[]> {
        // In production, store and retrieve recent searches
        return [];
    }
}

// Singleton instance
export const searchService = new SearchService();
