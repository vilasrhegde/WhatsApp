/**
 * Login Screen
 */

import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { useStore } from '../store';

export default function LoginScreen() {
    const [step, setStep] = useState<'phone' | 'name'>('phone');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const { setUser, serverUrl } = useStore();

    const handlePhoneSubmit = () => {
        if (phoneNumber.length < 10) {
            Alert.alert('Error', 'Please enter a valid phone number');
            return;
        }
        setStep('name');
    };

    const handleRegister = async () => {
        if (displayName.length < 2) {
            Alert.alert('Error', 'Name must be at least 2 characters');
            return;
        }

        setIsLoading(true);

        try {
            // Simulate registration (would call API in production)
            await new Promise(resolve => setTimeout(resolve, 1000));

            const mockUser = {
                id: Math.random().toString(36).substr(2, 9),
                phoneNumber,
                displayName,
            };

            const mockToken = 'mock_jwt_' + Date.now();
            setUser(mockUser, mockToken);
        } catch (error) {
            Alert.alert('Error', 'Registration failed');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.logoContainer}>
                <Text style={styles.logoEmoji}>💬</Text>
                <Text style={styles.title}>WhatsApp Clone</Text>
                <Text style={styles.subtitle}>Send messages securely</Text>
            </View>

            <View style={styles.card}>
                {step === 'phone' ? (
                    <>
                        <Text style={styles.label}>Enter your phone number</Text>
                        <View style={styles.phoneInput}>
                            <View style={styles.countryCode}>
                                <Text style={styles.countryCodeText}>+1</Text>
                            </View>
                            <TextInput
                                style={styles.input}
                                value={phoneNumber}
                                onChangeText={text => setPhoneNumber(text.replace(/\D/g, ''))}
                                placeholder="(555) 123-4567"
                                placeholderTextColor="#667781"
                                keyboardType="phone-pad"
                                maxLength={10}
                            />
                        </View>
                        <TouchableOpacity style={styles.button} onPress={handlePhoneSubmit}>
                            <Text style={styles.buttonText}>Continue</Text>
                        </TouchableOpacity>
                    </>
                ) : (
                    <>
                        <Text style={styles.label}>Enter your name</Text>
                        <TextInput
                            style={[styles.input, styles.fullInput]}
                            value={displayName}
                            onChangeText={setDisplayName}
                            placeholder="Your name"
                            placeholderTextColor="#667781"
                            maxLength={50}
                        />
                        <TouchableOpacity
                            style={styles.button}
                            onPress={handleRegister}
                            disabled={isLoading}
                        >
                            {isLoading ? (
                                <ActivityIndicator color="#fff" />
                            ) : (
                                <Text style={styles.buttonText}>Start Messaging</Text>
                            )}
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.backButton}
                            onPress={() => setStep('phone')}
                        >
                            <Text style={styles.backButtonText}>← Back</Text>
                        </TouchableOpacity>
                    </>
                )}
            </View>

            <Text style={styles.encrypted}>🔒 End-to-end encrypted</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111b21',
        padding: 20,
        justifyContent: 'center',
    },
    logoContainer: {
        alignItems: 'center',
        marginBottom: 32,
    },
    logoEmoji: {
        fontSize: 64,
        marginBottom: 16,
    },
    title: {
        fontSize: 28,
        fontWeight: '600',
        color: '#e9edef',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 14,
        color: '#8696a0',
    },
    card: {
        backgroundColor: '#202c33',
        borderRadius: 12,
        padding: 24,
    },
    label: {
        fontSize: 14,
        color: '#8696a0',
        marginBottom: 12,
    },
    phoneInput: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 16,
    },
    countryCode: {
        backgroundColor: '#2a3942',
        borderRadius: 8,
        padding: 14,
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#3b4a54',
    },
    countryCodeText: {
        color: '#8696a0',
        fontSize: 16,
        fontWeight: '500',
    },
    input: {
        flex: 1,
        backgroundColor: '#2a3942',
        borderRadius: 8,
        padding: 14,
        fontSize: 16,
        color: '#e9edef',
        borderWidth: 1,
        borderColor: '#3b4a54',
    },
    fullInput: {
        marginBottom: 16,
    },
    button: {
        backgroundColor: '#00a884',
        borderRadius: 8,
        padding: 16,
        alignItems: 'center',
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    backButton: {
        padding: 12,
        alignItems: 'center',
        marginTop: 8,
    },
    backButtonText: {
        color: '#8696a0',
        fontSize: 14,
    },
    encrypted: {
        textAlign: 'center',
        color: '#667781',
        fontSize: 12,
        marginTop: 24,
    },
});
