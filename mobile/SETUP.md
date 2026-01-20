# 📱 Run WhatsApp Clone on Your Phone

## Prerequisites

1. **Install Expo Go** on your Android phone from Play Store
2. **Your laptop and phone must be on the same WiFi network**

---

## Step 1: Find Your Laptop's IP Address

Open PowerShell and run:
```powershell
ipconfig
```

Look for **IPv4 Address** under your WiFi adapter (e.g., `192.168.1.100`)

---

## Step 2: Start the Mobile App

```powershell
# Open a new terminal
cd d:\WhatsApp-Clone\mobile

# Install dependencies
npm install

# Start Expo
npx expo start
```

This will show a **QR code** in the terminal.

---

## Step 3: Connect Your Phone

1. Open **Expo Go** app on your Android phone
2. Tap **"Scan QR Code"**
3. Scan the QR code from the terminal
4. The app will load on your phone!

---

## Step 4: Configure Server (In the App)

When the app opens:
1. **Enter your laptop's IP address** (e.g., `192.168.1.100`)
2. **Enter port** `3000`
3. Tap **Connect**

---

## Step 5: Start Backend (If Docker is available)

```powershell
# Terminal 1: Start infrastructure
cd d:\WhatsApp-Clone
docker-compose up -d

# Terminal 2: Start backend server
npm run dev
```

---

## Troubleshooting

### "Network request failed"
- Make sure both devices are on the **same WiFi network**
- Check if Windows Firewall is blocking port 3000
- Try disabling firewall temporarily for testing

### "Could not connect to server"
- Verify the IP address with `ipconfig`
- Make sure the backend is running on port 3000
- Try accessing `http://YOUR_IP:3000` from phone browser

### Expo not loading
- Try switching to **Tunnel** mode in Expo CLI
- Press `s` to switch connection method

---

## Firebase Push Notifications Setup (Optional)

1. Create a project at [Firebase Console](https://console.firebase.google.com/)
2. Add an Android app with package name: `com.whatsappclone.app`
3. Download `google-services.json` and place in `mobile/` folder
4. Add your FCM Server Key to `.env`:
   ```
   FCM_SERVER_KEY=your_server_key_here
   ```

---

## Quick Commands

```powershell
# Start everything (3 terminals)

# Terminal 1: Backend infrastructure
cd d:\WhatsApp-Clone && docker-compose up -d && npm run dev

# Terminal 2: Web frontend  
cd d:\WhatsApp-Clone\frontend && npm run dev

# Terminal 3: Mobile app
cd d:\WhatsApp-Clone\mobile && npx expo start
```

---

**Enjoy your real-time WhatsApp Clone on your phone! 🎉**
