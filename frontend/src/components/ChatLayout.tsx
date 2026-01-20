/**
 * ChatLayout Component
 * 
 * Main layout with sidebar and message view
 */

import { useStore } from '../store';
import Sidebar from './Sidebar';
import MessageView from './MessageView';
import './ChatLayout.css';

export default function ChatLayout() {
    const { activeChat } = useStore();

    return (
        <div className="chat-layout">
            <Sidebar />
            <main className="chat-main">
                {activeChat ? (
                    <MessageView />
                ) : (
                    <div className="no-chat-selected">
                        <div className="no-chat-content">
                            <img
                                src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 303 172'%3E%3Cpath fill='%2300a884' d='M229.565 160.229c32.647-25.149 50.478-55.724 50.478-91.044C280.043 30.406 217.894 0 140.022 0 62.15 0 0 30.406 0 69.185c0 38.78 62.15 69.186 140.022 69.186 20.678 0 40.082-2.567 57.184-7.074l75.757 40.932-43.398-111z'/%3E%3C/svg%3E"
                                alt="WhatsApp"
                                className="no-chat-icon"
                            />
                            <h2>WhatsApp Clone</h2>
                            <p>Send and receive messages without keeping your phone online.</p>
                            <p className="encrypted">🔒 Your personal messages are end-to-end encrypted</p>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}
