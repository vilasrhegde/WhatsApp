/**
 * Main App Component
 */

import { useEffect } from 'react';
import { useStore } from './store';
import { useWebSocket } from './hooks/useWebSocket';
import Login from './components/Login';
import ChatLayout from './components/ChatLayout';
import './styles/App.css';

function App() {
    const { isAuthenticated, isConnected, isConnecting } = useStore();

    // Initialize WebSocket
    useWebSocket();

    if (!isAuthenticated) {
        return <Login />;
    }

    return (
        <div className="app">
            {/* Connection Status Bar */}
            {isConnecting && (
                <div className="connection-bar connecting">
                    <span className="spinner"></span>
                    Connecting...
                </div>
            )}
            {!isConnected && !isConnecting && (
                <div className="connection-bar disconnected">
                    ⚠ Disconnected - Trying to reconnect...
                </div>
            )}

            <ChatLayout />
        </div>
    );
}

export default App;
