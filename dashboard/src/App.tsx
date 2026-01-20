/**
 * Admin Dashboard App
 * 
 * Real-time monitoring of WhatsApp Clone backend
 */

import { useState, useEffect } from 'react';
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    AreaChart,
    Area,
} from 'recharts';

interface Metrics {
    connectedUsers: number;
    messagesPerSecond: number;
    kafkaLag: number;
    redisMemory: number;
    postgresConnections: number;
    cassandraOps: number;
}

interface ServiceHealth {
    name: string;
    status: 'healthy' | 'warning' | 'error';
    latency: number;
    details: string;
}

interface LogEntry {
    time: string;
    type: 'info' | 'success' | 'warning' | 'error';
    message: string;
}

// Generate mock data for charts
const generateChartData = (points: number = 20) => {
    return Array.from({ length: points }, (_, i) => ({
        time: new Date(Date.now() - (points - i) * 3000).toLocaleTimeString('en-US', {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        }),
        messages: Math.floor(Math.random() * 500) + 200,
        connections: Math.floor(Math.random() * 100) + 150,
        latency: Math.floor(Math.random() * 50) + 10,
        cpu: Math.floor(Math.random() * 30) + 20,
    }));
};

const INITIAL_SERVICES: ServiceHealth[] = [
    { name: 'WebSocket Gateway', status: 'healthy', latency: 12, details: 'Port 3000' },
    { name: 'Redis', status: 'healthy', latency: 2, details: 'Memory: 128MB' },
    { name: 'PostgreSQL', status: 'healthy', latency: 8, details: '12/100 connections' },
    { name: 'Cassandra', status: 'healthy', latency: 15, details: '3 nodes, RF=3' },
    { name: 'Kafka', status: 'healthy', latency: 5, details: '3 brokers' },
    { name: 'MinIO (S3)', status: 'healthy', latency: 18, details: 'Bucket: whatsapp-media' },
];

const INITIAL_LOGS: LogEntry[] = [
    { time: '12:34:56', type: 'success', message: 'User alice_123 connected from gateway-1' },
    { time: '12:34:52', type: 'info', message: 'Message delivered to bob_456 (chat_abc)' },
    { time: '12:34:48', type: 'success', message: 'Group message fan-out completed: 150 recipients' },
    { time: '12:34:45', type: 'info', message: 'Pre-key bundle requested for user charlie_789' },
    { time: '12:34:40', type: 'warning', message: 'Rate limit triggered for user spam_user' },
    { time: '12:34:35', type: 'info', message: 'Offline sync: 12 messages delivered to david_012' },
];

function App() {
    const [isConnected, setIsConnected] = useState(true);
    const [lastUpdated, setLastUpdated] = useState(new Date());
    const [chartData, setChartData] = useState(generateChartData());
    const [metrics, setMetrics] = useState<Metrics>({
        connectedUsers: 1247,
        messagesPerSecond: 342,
        kafkaLag: 0,
        redisMemory: 128,
        postgresConnections: 12,
        cassandraOps: 1580,
    });
    const [services, setServices] = useState<ServiceHealth[]>(INITIAL_SERVICES);
    const [logs, setLogs] = useState<LogEntry[]>(INITIAL_LOGS);

    // Simulate real-time updates
    useEffect(() => {
        const interval = setInterval(() => {
            // Update metrics
            setMetrics(prev => ({
                connectedUsers: prev.connectedUsers + Math.floor(Math.random() * 10) - 5,
                messagesPerSecond: Math.floor(Math.random() * 200) + 250,
                kafkaLag: Math.floor(Math.random() * 5),
                redisMemory: prev.redisMemory + Math.floor(Math.random() * 4) - 2,
                postgresConnections: Math.floor(Math.random() * 8) + 10,
                cassandraOps: Math.floor(Math.random() * 500) + 1400,
            }));

            // Update chart data
            setChartData(prev => {
                const newPoint = {
                    time: new Date().toLocaleTimeString('en-US', {
                        hour12: false,
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit'
                    }),
                    messages: Math.floor(Math.random() * 500) + 200,
                    connections: Math.floor(Math.random() * 100) + 150,
                    latency: Math.floor(Math.random() * 50) + 10,
                    cpu: Math.floor(Math.random() * 30) + 20,
                };
                return [...prev.slice(1), newPoint];
            });

            // Add new log occasionally
            if (Math.random() > 0.7) {
                const newLogs: LogEntry[] = [
                    { time: '12:35:00', type: 'success', message: 'New user registered: user_' + Math.random().toString(36).slice(2, 8) },
                    { time: '12:35:00', type: 'info', message: 'Message sent in chat_' + Math.random().toString(36).slice(2, 6) },
                    { time: '12:35:00', type: 'info', message: 'Typing indicator: user typing in chat' },
                ];
                const randomLog = newLogs[Math.floor(Math.random() * newLogs.length)];
                randomLog.time = new Date().toLocaleTimeString('en-US', { hour12: false });
                setLogs(prev => [randomLog, ...prev.slice(0, 9)]);
            }

            setLastUpdated(new Date());
        }, 3000);

        return () => clearInterval(interval);
    }, []);

    return (
        <div className="dashboard">
            {/* Header */}
            <header className="dashboard-header">
                <div className="header-left">
                    <div className="logo">
                        <svg viewBox="0 0 39 39" fill="#22c55e">
                            <path d="M10.7 32.8l.6.3c2.5 1.5 5.3 2.2 8.1 2.2 8.8 0 16-7.2 16-16 0-4.2-1.7-8.3-4.7-11.3s-7-4.7-11.3-4.7c-8.8 0-16 7.2-15.9 16.1 0 3 .9 5.9 2.4 8.4l.4.6-1.6 5.9 6-1.5z" />
                        </svg>
                        <h1>WhatsApp <span>Dashboard</span></h1>
                    </div>
                    <div className={`connection-status ${isConnected ? '' : 'disconnected'}`}>
                        <span className="status-dot" />
                        {isConnected ? 'Connected' : 'Disconnected'}
                    </div>
                </div>
                <div className="header-right">
                    <span className="last-updated">
                        Updated: {lastUpdated.toLocaleTimeString()}
                    </span>
                </div>
            </header>

            {/* Main Content */}
            <main className="dashboard-content">
                {/* Stats Grid */}
                <section className="stats-grid">
                    <div className="stat-card">
                        <div className="stat-header">
                            <div className="stat-icon users">👥</div>
                            <span className="stat-trend up">+5.2%</span>
                        </div>
                        <div className="stat-value">{metrics.connectedUsers.toLocaleString()}</div>
                        <div className="stat-label">Connected Users</div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-header">
                            <div className="stat-icon messages">💬</div>
                            <span className="stat-trend up">+12%</span>
                        </div>
                        <div className="stat-value">{metrics.messagesPerSecond}</div>
                        <div className="stat-label">Messages / Second</div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-header">
                            <div className="stat-icon kafka">📨</div>
                            <span className="stat-trend up">0 lag</span>
                        </div>
                        <div className="stat-value">{metrics.kafkaLag}</div>
                        <div className="stat-label">Kafka Consumer Lag</div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-header">
                            <div className="stat-icon redis">⚡</div>
                        </div>
                        <div className="stat-value">{metrics.redisMemory} MB</div>
                        <div className="stat-label">Redis Memory</div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-header">
                            <div className="stat-icon postgres">🐘</div>
                        </div>
                        <div className="stat-value">{metrics.postgresConnections}/100</div>
                        <div className="stat-label">PostgreSQL Connections</div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-header">
                            <div className="stat-icon cassandra">💾</div>
                        </div>
                        <div className="stat-value">{metrics.cassandraOps.toLocaleString()}</div>
                        <div className="stat-label">Cassandra Ops/sec</div>
                    </div>
                </section>

                {/* Charts */}
                <section className="charts-grid">
                    <div className="chart-card">
                        <h3>📊 Messages per Second</h3>
                        <ResponsiveContainer width="100%" height={200}>
                            <AreaChart data={chartData}>
                                <defs>
                                    <linearGradient id="colorMessages" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                                <YAxis stroke="#64748b" fontSize={11} />
                                <Tooltip
                                    contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }}
                                    labelStyle={{ color: '#f1f5f9' }}
                                />
                                <Area type="monotone" dataKey="messages" stroke="#22c55e" fill="url(#colorMessages)" strokeWidth={2} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="chart-card">
                        <h3>🔌 Active Connections</h3>
                        <ResponsiveContainer width="100%" height={200}>
                            <LineChart data={chartData}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                                <YAxis stroke="#64748b" fontSize={11} />
                                <Tooltip
                                    contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }}
                                    labelStyle={{ color: '#f1f5f9' }}
                                />
                                <Line type="monotone" dataKey="connections" stroke="#3b82f6" strokeWidth={2} dot={false} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="chart-card">
                        <h3>⏱️ System Latency (ms)</h3>
                        <ResponsiveContainer width="100%" height={200}>
                            <LineChart data={chartData}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                                <YAxis stroke="#64748b" fontSize={11} />
                                <Tooltip
                                    contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }}
                                    labelStyle={{ color: '#f1f5f9' }}
                                />
                                <Line type="monotone" dataKey="latency" stroke="#f59e0b" strokeWidth={2} dot={false} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="chart-card">
                        <h3>💻 CPU Usage (%)</h3>
                        <ResponsiveContainer width="100%" height={200}>
                            <AreaChart data={chartData}>
                                <defs>
                                    <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3} />
                                        <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                                <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} />
                                <Tooltip
                                    contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }}
                                    labelStyle={{ color: '#f1f5f9' }}
                                />
                                <Area type="monotone" dataKey="cpu" stroke="#06b6d4" fill="url(#colorCpu)" strokeWidth={2} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </section>

                {/* Services Status */}
                <section className="chart-card">
                    <h3>🏥 Service Health</h3>
                    <div className="services-grid">
                        {services.map((service) => (
                            <div key={service.name} className="service-item">
                                <div className={`service-indicator ${service.status}`} />
                                <div className="service-info">
                                    <div className="service-name">{service.name}</div>
                                    <div className="service-status">{service.details}</div>
                                </div>
                                <div className="service-latency">{service.latency}ms</div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* Activity Log */}
                <section className="activity-log">
                    <h3>📜 Real-time Activity</h3>
                    <div className="log-entries">
                        {logs.map((log, index) => (
                            <div key={index} className="log-entry">
                                <span className="log-time">{log.time}</span>
                                <span className={`log-type ${log.type}`}>{log.type}</span>
                                <span className="log-message">{log.message}</span>
                            </div>
                        ))}
                    </div>
                </section>
            </main>
        </div>
    );
}

export default App;
