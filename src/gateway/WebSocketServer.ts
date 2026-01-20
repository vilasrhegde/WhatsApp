import WebSocket, { WebSocketServer as WSServer } from 'ws';
import http from 'http';
import { URL } from 'url';
import {
    setConnection,
    removeConnection,
    getSubscriber,
    checkRateLimit
} from '../database/redis/connection.js';
import { PUBSUB_CHANNELS } from '../database/redis/schemas.js';
import { userService } from '../services/user/UserService.js';
import { presenceService } from '../services/presence/PresenceService.js';
import { chatService } from '../services/chat/ChatService.js';
import { groupService } from '../services/group/GroupService.js';
import { receiptService } from '../services/receipt/ReceiptService.js';
import { offlineQueueService } from '../services/offline/OfflineQueueService.js';
import { config } from '../config/index.js';
import { WS_EVENTS } from '../config/constants.js';
import { createLogger } from '../shared/utils.js';
import { WSMessage, MessageSendSchema } from '../shared/types.js';

const logger = createLogger('WebSocketServer');

interface AuthenticatedSocket extends WebSocket {
    userId: string;
    isAlive: boolean;
}

/**
 * WebSocket Gateway Server
 * 
 * Responsibilities:
 * 1. Accept WebSocket connections with JWT auth
 * 2. Register connections in Redis
 * 3. Route messages to appropriate services
 * 4. Handle heartbeats for connection health
 * 5. Deliver messages from Redis pub/sub
 */
export class WebSocketGateway {
    private wss: WSServer | null = null;
    private httpServer: http.Server | null = null;
    private connections: Map<string, AuthenticatedSocket> = new Map();
    private heartbeatInterval: NodeJS.Timeout | null = null;

    /**
     * Start the WebSocket server
     */
    async start(): Promise<void> {
        // Create HTTP server
        this.httpServer = http.createServer((req, res) => {
            // Health check endpoint
            if (req.url === '/health') {
                res.writeHead(200);
                res.end('OK');
                return;
            }
            res.writeHead(404);
            res.end();
        });

        // Create WebSocket server
        this.wss = new WSServer({
            server: this.httpServer,
            path: '/ws',
        });

        // Handle new connections
        this.wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
            this.handleConnection(ws, req);
        });

        // Subscribe to gateway messages
        await this.subscribeToMessages();

        // Start heartbeat monitoring
        this.startHeartbeat();

        // Start listening
        await new Promise<void>((resolve) => {
            this.httpServer!.listen(config.server.port, config.server.host, () => {
                logger.info(`WebSocket server listening on ${config.server.host}:${config.server.port}`);
                resolve();
            });
        });
    }

    /**
     * Handle new WebSocket connection
     */
    private async handleConnection(ws: WebSocket, req: http.IncomingMessage): Promise<void> {
        const socket = ws as AuthenticatedSocket;

        try {
            // Extract token from query string
            const url = new URL(req.url || '', `http://${req.headers.host}`);
            const token = url.searchParams.get('token');

            if (!token) {
                this.sendError(socket, 'AUTH_REQUIRED', 'Authentication token required');
                socket.close(4001, 'Authentication required');
                return;
            }

            // Verify token
            const { userId } = userService.verifyToken(token);
            socket.userId = userId;
            socket.isAlive = true;

            // Register connection in Redis
            await setConnection(userId, config.server.gatewayId);
            this.connections.set(userId, socket);

            // Set user online
            await presenceService.setOnline(userId);

            logger.info('Client connected', { userId: userId.slice(0, 8) });

            // Trigger offline sync
            this.triggerOfflineSync(userId);

            // Set up message handlers
            socket.on('message', (data) => this.handleMessage(socket, data));
            socket.on('pong', () => { socket.isAlive = true; });
            socket.on('close', () => this.handleDisconnect(socket));
            socket.on('error', (err) => {
                logger.error('Socket error', { userId: userId.slice(0, 8), error: err.message });
            });

            // Send welcome message
            this.send(socket, {
                event: 'connected',
                data: { userId, gatewayId: config.server.gatewayId },
            });

        } catch (error: any) {
            logger.error('Connection error', { error: error.message });
            this.sendError(socket, 'AUTH_FAILED', error.message);
            socket.close(4002, 'Authentication failed');
        }
    }

    /**
     * Handle incoming WebSocket message
     */
    private async handleMessage(socket: AuthenticatedSocket, data: WebSocket.RawData): Promise<void> {
        try {
            const message: WSMessage = JSON.parse(data.toString());
            const { userId } = socket;

            // Rate limiting
            const allowed = await checkRateLimit(userId, config.rateLimit.messagesPerSecond);
            if (!allowed) {
                this.sendError(socket, 'RATE_LIMITED', 'Too many messages');
                return;
            }

            logger.debug('Message received', { userId: userId.slice(0, 8), event: message.event });

            switch (message.event) {
                case WS_EVENTS.MESSAGE_SEND:
                    await this.handleMessageSend(socket, message.data);
                    break;

                case WS_EVENTS.MESSAGE_ACK:
                    await this.handleMessageAck(socket, message.data);
                    break;

                case WS_EVENTS.TYPING_START:
                    await this.handleTypingStart(socket, message.data);
                    break;

                case WS_EVENTS.TYPING_STOP:
                    await this.handleTypingStop(socket, message.data);
                    break;

                case WS_EVENTS.SYNC_REQUEST:
                    await this.handleSyncRequest(socket);
                    break;

                default:
                    this.sendError(socket, 'UNKNOWN_EVENT', `Unknown event: ${message.event}`);
            }
        } catch (error: any) {
            logger.error('Message handling error', { error: error.message });
            this.sendError(socket, 'MESSAGE_ERROR', error.message);
        }
    }

    /**
     * Handle message send request
     */
    private async handleMessageSend(socket: AuthenticatedSocket, data: any): Promise<void> {
        // Validate message format
        const parsed = MessageSendSchema.safeParse(data);
        if (!parsed.success) {
            this.sendError(socket, 'INVALID_MESSAGE', 'Invalid message format');
            return;
        }

        const request = parsed.data;

        // Ensure sender matches authenticated user
        if (request.sender_id !== socket.userId) {
            this.sendError(socket, 'FORBIDDEN', 'Sender ID mismatch');
            return;
        }

        let result;
        if (request.recipient_type === 'individual') {
            result = await chatService.sendMessage(request);
        } else {
            result = await groupService.sendGroupMessage(request);
        }

        // Send ACK to sender
        this.send(socket, {
            event: 'message.ack',
            data: {
                requestId: request.request_id,
                messageId: result.messageId,
                status: result.status,
                timestamp: result.timestamp,
            },
        });
    }

    /**
     * Handle message acknowledgment (delivery/read)
     */
    private async handleMessageAck(socket: AuthenticatedSocket, data: any): Promise<void> {
        const { messageId, chatId, senderId, status } = data;

        if (status === 'delivered') {
            await receiptService.markDelivered(messageId, socket.userId, senderId, chatId);
        } else if (status === 'read') {
            await receiptService.markRead(messageId, socket.userId, senderId, chatId);
        }
    }

    /**
     * Handle typing start
     */
    private async handleTypingStart(socket: AuthenticatedSocket, data: any): Promise<void> {
        await presenceService.startTyping(data.chatId, socket.userId);
    }

    /**
     * Handle typing stop
     */
    private async handleTypingStop(socket: AuthenticatedSocket, data: any): Promise<void> {
        await presenceService.stopTyping(data.chatId, socket.userId);
    }

    /**
     * Handle sync request
     */
    private async handleSyncRequest(socket: AuthenticatedSocket): Promise<void> {
        await offlineQueueService.performFullSync(socket.userId);
    }

    /**
     * Handle client disconnect
     */
    private async handleDisconnect(socket: AuthenticatedSocket): Promise<void> {
        const { userId } = socket;

        this.connections.delete(userId);
        await removeConnection(userId);
        await presenceService.setOffline(userId);

        logger.info('Client disconnected', { userId: userId.slice(0, 8) });
    }

    /**
     * Subscribe to gateway messages via Redis pub/sub
     */
    private async subscribeToMessages(): Promise<void> {
        const subscriber = getSubscriber();
        const channel = PUBSUB_CHANNELS.gatewayMessages(config.server.gatewayId);

        await subscriber.subscribe(channel);

        subscriber.on('message', (ch, message) => {
            if (ch === channel) {
                this.handleGatewayMessage(message);
            }
        });

        logger.info('Subscribed to gateway messages', { channel });
    }

    /**
     * Handle message from Redis pub/sub
     */
    private handleGatewayMessage(message: string): void {
        try {
            const { event, data, targetUserId } = JSON.parse(message);

            const socket = this.connections.get(targetUserId);
            if (socket && socket.readyState === WebSocket.OPEN) {
                this.send(socket, { event, data });

                // Mark as delivered if it's a new message
                if (event === 'message.new') {
                    receiptService.markDelivered(
                        data.messageId,
                        targetUserId,
                        data.senderId,
                        data.chatId
                    ).catch(err => logger.error('Failed to mark delivered', { error: err.message }));
                }
            }
        } catch (error: any) {
            logger.error('Error handling gateway message', { error: error.message });
        }
    }

    /**
     * Trigger offline sync for newly connected user
     */
    private async triggerOfflineSync(userId: string): Promise<void> {
        try {
            await offlineQueueService.performFullSync(userId);
        } catch (error: any) {
            logger.error('Offline sync failed', { userId: userId.slice(0, 8), error: error.message });
        }
    }

    /**
     * Start heartbeat monitoring
     */
    private startHeartbeat(): void {
        this.heartbeatInterval = setInterval(() => {
            this.connections.forEach((socket, userId) => {
                if (!socket.isAlive) {
                    logger.debug('Terminating inactive connection', { userId: userId.slice(0, 8) });
                    socket.terminate();
                    return;
                }

                socket.isAlive = false;
                socket.ping();

                // Refresh presence TTL
                presenceService.refreshOnline(userId).catch(() => { });
            });
        }, config.websocket.heartbeatInterval);
    }

    /**
     * Send message to client
     */
    private send(socket: WebSocket, message: WSMessage): void {
        if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify(message));
        }
    }

    /**
     * Send error to client
     */
    private sendError(socket: WebSocket, code: string, message: string): void {
        this.send(socket, {
            event: WS_EVENTS.ERROR,
            data: { code, message },
        });
    }

    /**
     * Get connected user count
     */
    getConnectionCount(): number {
        return this.connections.size;
    }

    /**
     * Shutdown the server
     */
    async shutdown(): Promise<void> {
        logger.info('Shutting down WebSocket server...');

        // Stop heartbeat
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
        }

        // Close all connections
        for (const [userId, socket] of this.connections) {
            await removeConnection(userId);
            socket.close(1001, 'Server shutting down');
        }
        this.connections.clear();

        // Close servers
        return new Promise((resolve) => {
            if (this.wss) {
                this.wss.close(() => {
                    if (this.httpServer) {
                        this.httpServer.close(() => {
                            logger.info('WebSocket server shut down');
                            resolve();
                        });
                    } else {
                        resolve();
                    }
                });
            } else {
                resolve();
            }
        });
    }
}

export const wsGateway = new WebSocketGateway();
