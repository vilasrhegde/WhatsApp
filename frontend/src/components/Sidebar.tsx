/**
 * Sidebar Component
 * 
 * Chat list with search and user header
 */

import { useState } from 'react';
import { useStore, Chat } from '../store';
import './Sidebar.css';

// Demo chats for testing
const DEMO_CHATS: Chat[] = [
    {
        id: 'chat-1',
        type: 'individual',
        name: 'Alice Johnson',
        avatarUrl: 'https://i.pravatar.cc/150?u=alice',
        lastMessage: {
            id: 'msg-1',
            chatId: 'chat-1',
            senderId: 'user-alice',
            content: 'Hey! How are you doing?',
            timestamp: new Date(Date.now() - 1000 * 60 * 5),
            status: 'read',
            type: 'text',
        },
        unreadCount: 0,
        isOnline: true,
        participants: ['user-alice'],
    },
    {
        id: 'chat-2',
        type: 'individual',
        name: 'Bob Smith',
        avatarUrl: 'https://i.pravatar.cc/150?u=bob',
        lastMessage: {
            id: 'msg-2',
            chatId: 'chat-2',
            senderId: 'user-bob',
            content: 'Can we meet tomorrow?',
            timestamp: new Date(Date.now() - 1000 * 60 * 30),
            status: 'delivered',
            type: 'text',
        },
        unreadCount: 2,
        isOnline: false,
        participants: ['user-bob'],
    },
    {
        id: 'chat-3',
        type: 'group',
        name: 'Project Team 🚀',
        avatarUrl: 'https://i.pravatar.cc/150?u=team',
        lastMessage: {
            id: 'msg-3',
            chatId: 'chat-3',
            senderId: 'user-charlie',
            content: 'Great progress everyone!',
            timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2),
            status: 'read',
            type: 'text',
        },
        unreadCount: 0,
        participants: ['user-alice', 'user-bob', 'user-charlie'],
    },
    {
        id: 'chat-4',
        type: 'individual',
        name: 'David Lee',
        avatarUrl: 'https://i.pravatar.cc/150?u=david',
        isTyping: true,
        unreadCount: 1,
        isOnline: true,
        participants: ['user-david'],
    },
];

export default function Sidebar() {
    const [searchQuery, setSearchQuery] = useState('');
    const { user, activeChat, setActiveChat, setChats, chats, logout } = useStore();

    // Initialize demo chats
    if (chats.length === 0) {
        setChats(DEMO_CHATS);
    }

    const filteredChats = chats.filter(chat =>
        chat.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const formatTime = (date: Date) => {
        const now = new Date();
        const diff = now.getTime() - date.getTime();
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));

        if (days === 0) {
            return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
        } else if (days === 1) {
            return 'Yesterday';
        } else if (days < 7) {
            return date.toLocaleDateString('en-US', { weekday: 'short' });
        } else {
            return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        }
    };

    return (
        <aside className="sidebar">
            {/* Header */}
            <header className="sidebar-header">
                <div className="user-info">
                    <div className="avatar">
                        {user?.displayName?.charAt(0).toUpperCase()}
                    </div>
                    <span className="user-name">{user?.displayName}</span>
                </div>
                <div className="header-actions">
                    <button className="icon-btn" title="New chat">
                        <svg viewBox="0 0 24 24" width="24" height="24">
                            <path fill="currentColor" d="M19.005 3.175H4.674C3.642 3.175 3 3.789 3 4.821V21.02l3.544-3.514h12.461c1.033 0 2.064-1.06 2.064-2.093V4.821c-.001-1.032-1.032-1.646-2.064-1.646zm-4.989 9.869H7.041V11.1h6.975v1.944zm3-4H7.041V7.1h9.975v1.944z" />
                        </svg>
                    </button>
                    <button className="icon-btn" title="Menu" onClick={logout}>
                        <svg viewBox="0 0 24 24" width="24" height="24">
                            <path fill="currentColor" d="M12 7a2 2 0 1 0-.001-4.001A2 2 0 0 0 12 7zm0 2a2 2 0 1 0-.001 4.001A2 2 0 0 0 12 9zm0 6a2 2 0 1 0-.001 4.001A2 2 0 0 0 12 15z" />
                        </svg>
                    </button>
                </div>
            </header>

            {/* Search */}
            <div className="search-container">
                <div className="search-box">
                    <svg viewBox="0 0 24 24" width="20" height="20" className="search-icon">
                        <path fill="currentColor" d="M15.009 13.805h-.636l-.22-.219a5.184 5.184 0 0 0 1.256-3.386 5.207 5.207 0 1 0-5.207 5.208 5.183 5.183 0 0 0 3.385-1.255l.221.22v.635l4.004 3.999 1.194-1.195-3.997-4.007zm-4.808 0a3.605 3.605 0 1 1 0-7.21 3.605 3.605 0 0 1 0 7.21z" />
                    </svg>
                    <input
                        type="text"
                        placeholder="Search or start new chat"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
            </div>

            {/* Chat List */}
            <div className="chat-list">
                {filteredChats.map((chat) => (
                    <div
                        key={chat.id}
                        className={`chat-item ${activeChat?.id === chat.id ? 'active' : ''}`}
                        onClick={() => setActiveChat(chat)}
                    >
                        <div className="chat-avatar">
                            {chat.avatarUrl ? (
                                <img src={chat.avatarUrl} alt={chat.name} />
                            ) : (
                                <div className="avatar-placeholder">
                                    {chat.name.charAt(0).toUpperCase()}
                                </div>
                            )}
                            {chat.isOnline && <span className="online-dot" />}
                        </div>

                        <div className="chat-info">
                            <div className="chat-header">
                                <span className="chat-name">{chat.name}</span>
                                {chat.lastMessage && (
                                    <span className="chat-time">
                                        {formatTime(chat.lastMessage.timestamp)}
                                    </span>
                                )}
                            </div>
                            <div className="chat-preview">
                                {chat.isTyping ? (
                                    <span className="typing-text">typing...</span>
                                ) : chat.lastMessage ? (
                                    <>
                                        {chat.lastMessage.status === 'read' && (
                                            <span className="check-marks read">✓✓</span>
                                        )}
                                        {chat.lastMessage.status === 'delivered' && (
                                            <span className="check-marks">✓✓</span>
                                        )}
                                        {chat.lastMessage.status === 'sent' && (
                                            <span className="check-marks">✓</span>
                                        )}
                                        <span className="preview-text">{chat.lastMessage.content}</span>
                                    </>
                                ) : (
                                    <span className="preview-text empty">No messages yet</span>
                                )}
                                {chat.unreadCount > 0 && (
                                    <span className="unread-badge">{chat.unreadCount}</span>
                                )}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </aside>
    );
}
