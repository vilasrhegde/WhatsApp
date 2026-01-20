/**
 * Login Component
 * 
 * Phone number authentication UI
 */

import { useState } from 'react';
import { useStore } from '../store';
import './Login.css';

// WhatsApp Logo SVG
const WhatsAppLogo = () => (
    <svg viewBox="0 0 39 39" width="80" height="80">
        <path fill="#00E676" d="M10.7 32.8l.6.3c2.5 1.5 5.3 2.2 8.1 2.2 8.8 0 16-7.2 16-16 0-4.2-1.7-8.3-4.7-11.3s-7-4.7-11.3-4.7c-8.8 0-16 7.2-15.9 16.1 0 3 .9 5.9 2.4 8.4l.4.6-1.6 5.9 6-1.5z"></path>
        <path fill="#FFFFFF" d="M32.4 6.4C29 2.9 24.3 1 19.5 1 9.3 1 1.1 9.3 1.2 19.4c0 3.2.9 6.3 2.4 9.1L1 38l9.7-2.5c2.7 1.5 5.7 2.2 8.7 2.2 10.1 0 18.3-8.3 18.3-18.4 0-4.9-1.9-9.5-5.3-12.9zM19.5 34.6c-2.7 0-5.4-.7-7.7-2.1l-.6-.3-5.8 1.5L7 28l-.4-.6c-4.4-7.1-2.3-16.5 4.9-20.9s16.5-2.3 20.9 4.9 2.3 16.5-4.9 20.9c-2.3 1.5-5.3 2.3-8 2.3zm8.8-11.1l-1.1-.5s-1.6-.7-2.6-1.2c-.1 0-.2-.1-.3-.1-.3 0-.5.1-.7.2 0 0-.1.1-1.5 1.7-.1.2-.3.3-.5.3h-.1c-.1 0-.3-.1-.4-.2l-.5-.2c-1.1-.5-2.1-1.1-2.9-1.9-.2-.2-.5-.4-.7-.6-.7-.7-1.4-1.5-1.9-2.4l-.1-.2c-.1-.1-.1-.2-.2-.4 0-.2 0-.4.1-.5 0 0 .4-.5.7-.8.2-.2.3-.5.5-.7.2-.3.3-.7.2-1-.1-.5-1.3-3.2-1.6-3.8-.2-.3-.4-.4-.7-.5h-1.1c-.2 0-.4.1-.6.1l-.1.1c-.2.1-.4.3-.6.4-.2.2-.3.4-.5.6-.7.9-1.1 2-1.1 3.1 0 .8.2 1.6.5 2.3l.1.3c.9 1.9 2.1 3.6 3.7 5.1l.4.4c.3.3.6.5.8.8 2.1 1.8 4.5 3.1 7.2 3.8.3.1.7.1 1 .2h1c.5 0 1.1-.2 1.5-.4.3-.2.5-.2.7-.4l.2-.2c.2-.2.4-.3.6-.5s.3-.4.5-.6c.2-.4.3-.9.4-1.4v-.7s-.1-.1-.3-.2z"></path>
    </svg>
);

export default function Login() {
    const [phoneNumber, setPhoneNumber] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [step, setStep] = useState<'phone' | 'name'>('phone');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    const { setUser } = useStore();

    const handlePhoneSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (phoneNumber.length < 10) {
            setError('Please enter a valid phone number');
            return;
        }
        setError('');
        setStep('name');
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        if (displayName.length < 2) {
            setError('Name must be at least 2 characters');
            return;
        }

        setIsLoading(true);
        setError('');

        // Simulate registration (in production, this would call the API)
        try {
            // Mock successful registration
            await new Promise(resolve => setTimeout(resolve, 1000));

            const mockUser = {
                id: crypto.randomUUID(),
                phoneNumber,
                displayName,
            };

            const mockToken = 'mock_jwt_token_' + Date.now();
            setUser(mockUser, mockToken);
        } catch (err) {
            setError('Registration failed. Please try again.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="login-container">
            <div className="login-card">
                <div className="login-header">
                    <WhatsAppLogo />
                    <h1>WhatsApp Clone</h1>
                    <p>Send and receive messages securely</p>
                </div>

                {step === 'phone' ? (
                    <form onSubmit={handlePhoneSubmit} className="login-form">
                        <div className="input-group">
                            <label>Enter your phone number</label>
                            <div className="phone-input">
                                <span className="country-code">+1</span>
                                <input
                                    type="tel"
                                    placeholder="(555) 123-4567"
                                    value={phoneNumber}
                                    onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                                    maxLength={10}
                                    autoFocus
                                />
                            </div>
                            {error && <span className="error">{error}</span>}
                        </div>
                        <button type="submit" className="btn-primary">
                            Continue
                        </button>
                    </form>
                ) : (
                    <form onSubmit={handleRegister} className="login-form">
                        <div className="input-group">
                            <label>Enter your name</label>
                            <input
                                type="text"
                                placeholder="Your name"
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                maxLength={50}
                                autoFocus
                            />
                            {error && <span className="error">{error}</span>}
                        </div>
                        <button type="submit" className="btn-primary" disabled={isLoading}>
                            {isLoading ? (
                                <>
                                    <span className="spinner-small"></span>
                                    Creating account...
                                </>
                            ) : (
                                'Start Messaging'
                            )}
                        </button>
                        <button
                            type="button"
                            className="btn-back"
                            onClick={() => setStep('phone')}
                        >
                            ← Back
                        </button>
                    </form>
                )}

                <div className="login-footer">
                    <p>Your messages are end-to-end encrypted</p>
                </div>
            </div>
        </div>
    );
}
