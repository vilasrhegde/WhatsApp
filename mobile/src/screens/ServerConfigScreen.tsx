/**
 * Server Configuration Screen
 * Allows user to enter their local network IP
 */

import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    Alert,
} from 'react-native';
import { useStore } from '../store';

export default function ServerConfigScreen() {
    const [ip, setIp] = useState('192.168.1.');
    const [port, setPort] = useState('3000');
    const { setServerUrl } = useStore();

    const handleConnect = () => {
        if (!ip || !port) {
            Alert.alert('Error', 'Please enter both IP and port');
            return;
        }

        const url = `ws://${ip}:${port}`;
        setServerUrl(url);
    };

    return (
        <View style={styles.container}>
            <View style={styles.card}>
                <Text style={styles.title}>🔌 Connect to Server</Text>
                <Text style={styles.subtitle}>
                    Enter your laptop's local IP address
                </Text>

                <Text style={styles.hint}>
                    Find it with: ipconfig (Windows) or ifconfig (Mac/Linux)
                </Text>

                <View style={styles.inputGroup}>
                    <Text style={styles.label}>Server IP</Text>
                    <TextInput
                        style={styles.input}
                        value={ip}
                        onChangeText={setIp}
                        placeholder="192.168.1.100"
                        placeholderTextColor="#667781"
                        keyboardType="numeric"
                        autoCapitalize="none"
                    />
                </View>

                <View style={styles.inputGroup}>
                    <Text style={styles.label}>Port</Text>
                    <TextInput
                        style={styles.input}
                        value={port}
                        onChangeText={setPort}
                        placeholder="3000"
                        placeholderTextColor="#667781"
                        keyboardType="numeric"
                    />
                </View>

                <TouchableOpacity style={styles.button} onPress={handleConnect}>
                    <Text style={styles.buttonText}>Connect</Text>
                </TouchableOpacity>
            </View>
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
    card: {
        backgroundColor: '#202c33',
        borderRadius: 12,
        padding: 24,
    },
    title: {
        fontSize: 24,
        fontWeight: '700',
        color: '#e9edef',
        marginBottom: 8,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 14,
        color: '#8696a0',
        textAlign: 'center',
        marginBottom: 16,
    },
    hint: {
        fontSize: 12,
        color: '#667781',
        textAlign: 'center',
        marginBottom: 24,
        fontStyle: 'italic',
    },
    inputGroup: {
        marginBottom: 16,
    },
    label: {
        fontSize: 14,
        color: '#8696a0',
        marginBottom: 8,
    },
    input: {
        backgroundColor: '#2a3942',
        borderRadius: 8,
        padding: 14,
        fontSize: 16,
        color: '#e9edef',
        borderWidth: 1,
        borderColor: '#3b4a54',
    },
    button: {
        backgroundColor: '#00a884',
        borderRadius: 8,
        padding: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
});
