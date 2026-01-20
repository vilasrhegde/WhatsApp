/**
 * MessageView Component
 * 
 * Chat messages display and input
 */

import { useState, useRef, useEffect } from 'react';
import { useStore, Message } from '../store';
import { useWebSocket } from '../hooks/useWebSocket';
import './MessageView.css';

// Demo messages
const DEMO_MESSAGES: Record<string, Message[]> = {
    'chat-1': [
        { id: '1', chatId: 'chat-1', senderId: 'user-alice', content: 'Hey there! 👋', timestamp: new Date(Date.now() - 1000 * 60 * 60), status: 'read', type: 'text' },
        { id: '2', chatId: 'chat-1', senderId: 'me', content: 'Hi Alice! How are you?', timestamp: new Date(Date.now() - 1000 * 60 * 55), status: 'read', type: 'text' },
        { id: '3', chatId: 'chat-1', senderId: 'user-alice', content: "I'm doing great! Just finished the project we were working on.", timestamp: new Date(Date.now() - 1000 * 60 * 50), status: 'read', type: 'text' },
        { id: '4', chatId: 'chat-1', senderId: 'me', content: 'That\'s awesome! 🎉 Can\'t wait to see it.', timestamp: new Date(Date.now() - 1000 * 60 * 45), status: 'read', type: 'text' },
        { id: '5', chatId: 'chat-1', senderId: 'user-alice', content: 'Hey! How are you doing?', timestamp: new Date(Date.now() - 1000 * 60 * 5), status: 'read', type: 'text' },
    ],
    'chat-2': [
        { id: '1', chatId: 'chat-2', senderId: 'user-bob', content: 'Are you free tomorrow?', timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2), status: 'read', type: 'text' },
        { id: '2', chatId: 'chat-2', senderId: 'me', content: 'Let me check my schedule', timestamp: new Date(Date.now() - 1000 * 60 * 60), status: 'delivered', type: 'text' },
        { id: '3', chatId: 'chat-2', senderId: 'user-bob', content: 'Can we meet tomorrow?', timestamp: new Date(Date.now() - 1000 * 60 * 30), status: 'delivered', type: 'text' },
    ],
};

export default function MessageView() {
    const [inputText, setInputText] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    const { activeChat, messages, user, setMessages, addMessage, typingUsers } = useStore();
    const { sendMessage, startTyping, stopTyping, markAsRead } = useWebSocket();

    // Load demo messages
    useEffect(() => {
        if (activeChat && !messages[activeChat.id]) {
            const demoMsgs = DEMO_MESSAGES[activeChat.id] || [];
            setMessages(activeChat.id, demoMsgs);
        }
    }, [activeChat?.id]);

    // Scroll to bottom on new messages
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages[activeChat?.id || '']]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setInputText(e.target.value);

        // Typing indicator
        if (!isTyping && activeChat) {
            setIsTyping(true);
            startTyping(activeChat.id);
        }

        // Clear previous timeout
        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
        }

        // Stop typing after 2 seconds of no input
        typingTimeoutRef.current = setTimeout(() => {
            setIsTyping(false);
            if (activeChat) {
                stopTyping(activeChat.id);
            }
        }, 2000);
    };

    const handleSend = () => {
        if (!inputText.trim() || !activeChat || !user) return;

        const newMessage: Message = {
            id: Date.now().toString(),
            chatId: activeChat.id,
            senderId: 'me',
            content: inputText,
            timestamp: new Date(),
            status: 'sending',
            type: 'text',
        };

        addMessage(activeChat.id, newMessage);
        sendMessage(
            activeChat.participants[0] || activeChat.id,
            activeChat.type,
            inputText
        );

        setInputText('');
        setIsTyping(false);
        if (activeChat) {
            stopTyping(activeChat.id);
        }
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    if (!activeChat) return null;

    const chatMessages = messages[activeChat.id] || [];
    const typingInChat = typingUsers[activeChat.id] || [];

    const formatTime = (date: Date) => {
        return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    };

    const getStatusIcon = (status: Message['status']) => {
        switch (status) {
            case 'sending': return '○';
            case 'sent': return '✓';
            case 'delivered': return '✓✓';
            case 'read': return '✓✓';
            default: return '';
        }
    };

    return (
        <div className="message-view">
            {/* Header */}
            <header className="message-header">
                <div className="chat-avatar">
                    {activeChat.avatarUrl ? (
                        <img src={activeChat.avatarUrl} alt={activeChat.name} />
                    ) : (
                        <div className="avatar-placeholder">
                            {activeChat.name.charAt(0).toUpperCase()}
                        </div>
                    )}
                </div>
                <div className="chat-details">
                    <h3>{activeChat.name}</h3>
                    <span className="status">
                        {typingInChat.length > 0 ? (
                            <span className="typing">typing...</span>
                        ) : activeChat.isOnline ? (
                            'online'
                        ) : (
                            'last seen recently'
                        )}
                    </span>
                </div>
                <div className="header-actions">
                    <button className="icon-btn" title="Search">
                        <svg viewBox="0 0 24 24" width="24" height="24">
                            <path fill="currentColor" d="M15.9 14.3H15l-.3-.3c1-1.1 1.6-2.7 1.6-4.3 0-3.7-3-6.7-6.7-6.7S3 6 3 9.7s3 6.7 6.7 6.7c1.6 0 3.2-.6 4.3-1.6l.3.3v.8l5.1 5.1 1.5-1.5-5-5.2zm-6.2 0c-2.6 0-4.6-2.1-4.6-4.6s2.1-4.6 4.6-4.6 4.6 2.1 4.6 4.6-2 4.6-4.6 4.6z" />
                        </svg>
                    </button>
                    <button className="icon-btn" title="Menu">
                        <svg viewBox="0 0 24 24" width="24" height="24">
                            <path fill="currentColor" d="M12 7a2 2 0 1 0-.001-4.001A2 2 0 0 0 12 7zm0 2a2 2 0 1 0-.001 4.001A2 2 0 0 0 12 9zm0 6a2 2 0 1 0-.001 4.001A2 2 0 0 0 12 15z" />
                        </svg>
                    </button>
                </div>
            </header>

            {/* Messages */}
            <div className="messages-container">
                <div className="messages-list">
                    {chatMessages.map((message) => (
                        <div
                            key={message.id}
                            className={`message ${message.senderId === 'me' ? 'outgoing' : 'incoming'}`}
                        >
                            <div className="message-bubble">
                                <span className="message-text">{message.content}</span>
                                <span className="message-meta">
                                    <span className="message-time">{formatTime(message.timestamp)}</span>
                                    {message.senderId === 'me' && (
                                        <span className={`message-status ${message.status}`}>
                                            {getStatusIcon(message.status)}
                                        </span>
                                    )}
                                </span>
                            </div>
                        </div>
                    ))}
                    <div ref={messagesEndRef} />
                </div>
            </div>

            {/* Input */}
            <footer className="message-input">
                <button className="icon-btn" title="Emoji">
                    <svg viewBox="0 0 24 24" width="24" height="24">
                        <path fill="currentColor" d="M9.153 11.603c.795 0 1.439-.879 1.439-1.962s-.644-1.962-1.439-1.962-1.439.879-1.439 1.962.644 1.962 1.439 1.962zm-3.204 1.362c-.026-.307-.131 5.218 6.063 5.551 6.066-.25 6.066-5.551 6.066-5.551-6.078 1.416-12.129 0-12.129 0zm11.363 1.108s-.669 1.959-5.051 1.959c-3.505 0-5.388-1.164-5.607-1.959 0 0 5.912 1.055 10.658 0zM11.804 1.011C5.609 1.011.978 6.033.978 12.228s4.826 10.761 11.021 10.761S23.02 18.423 23.02 12.228c.001-6.195-5.021-11.217-11.216-11.217zM12 21.354c-5.273 0-9.381-3.886-9.381-9.159s3.942-9.548 9.215-9.548 9.548 4.275 9.548 9.548c-.001 5.272-4.109 9.159-9.382 9.159zm3.108-9.751c.795 0 1.439-.879 1.439-1.962s-.644-1.962-1.439-1.962-1.439.879-1.439 1.962.644 1.962 1.439 1.962z" />
                    </svg>
                </button>
                <button className="icon-btn" title="Attach">
                    <svg viewBox="0 0 24 24" width="24" height="24">
                        <path fill="currentColor" d="M1.816 15.556v.002c0 1.502.584 2.912 1.646 3.972s2.472 1.647 3.974 1.647a5.58 5.58 0 0 0 3.972-1.645l9.547-9.548c.769-.768 1.147-1.767 1.058-2.817-.079-.968-.548-1.927-1.319-2.698-1.594-1.592-4.068-1.711-5.517-.262l-7.916 7.915c-.881.881-.792 2.25.214 3.261.959.958 2.423 1.053 3.263.215l5.511-5.512c.28-.28.267-.722.053-.936l-.244-.244c-.191-.191-.567-.349-.957.04l-5.506 5.506c-.18.18-.635.127-.976-.214-.098-.097-.576-.613-.213-.973l7.915-7.917c.818-.817 2.267-.699 3.23.262.5.501.802 1.1.849 1.685.051.573-.156 1.111-.589 1.543l-9.547 9.549a3.97 3.97 0 0 1-2.829 1.171 3.975 3.975 0 0 1-2.83-1.171 3.973 3.973 0 0 1-1.172-2.828c0-1.071.415-2.076 1.172-2.83l7.209-7.211c.157-.157.264-.579.028-.814L11.5 4.36a.572.572 0 0 0-.834.018l-7.205 7.207a5.577 5.577 0 0 0-1.645 3.971z" />
                    </svg>
                </button>
                <div className="input-wrapper">
                    <input
                        type="text"
                        placeholder="Type a message"
                        value={inputText}
                        onChange={handleInputChange}
                        onKeyPress={handleKeyPress}
                    />
                </div>
                <button
                    className={`icon-btn send-btn ${inputText.trim() ? 'active' : ''}`}
                    onClick={handleSend}
                    title="Send"
                >
                    <svg viewBox="0 0 24 24" width="24" height="24">
                        <path fill="currentColor" d="M1.101 21.757L23.8 12.028 1.101 2.3l.011 7.912 13.623 1.816-13.623 1.817-.011 7.912z" />
                    </svg>
                </button>
            </footer>
        </div>
    );
}
