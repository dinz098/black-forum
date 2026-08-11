// ================================================================
//  SERVER BLACK FORUM - Real-time Chat dengan Socket.IO
// ================================================================

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

// ================================================================
//  INIT
// ================================================================
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// ================================================================
//  STATIC FILE (biar index.html bisa diakses)
// ================================================================
app.use(express.static(__dirname));

// ================================================================
//  STATE SERVER
// ================================================================
const users = new Map(); // socketId -> { username, socketId }
const messageHistory = []; // simpan 100 pesan terakhir
const MAX_HISTORY = 100;

// ================================================================
//  SOCKET.IO EVENTS
// ================================================================
io.on('connection', (socket) => {
    console.log(`🔗 New connection: ${socket.id}`);

    // ---------- SET USERNAME ----------
    let currentUsername = null;

    socket.on('set-username', (username) => {
        // Cek apakah username sudah dipakai
        let isTaken = false;
        for (const [id, data] of users) {
            if (data.username === username && id !== socket.id) {
                isTaken = true;
                break;
            }
        }

        if (isTaken) {
            socket.emit('username-error', 'Username sudah dipakai!');
            return;
        }

        // Hapus username lama jika ada
        if (currentUsername) {
            users.delete(socket.id);
            // Broadcast user left
            socket.broadcast.emit('user-left', currentUsername);
        }

        // Simpan username baru
        currentUsername = username;
        users.set(socket.id, {
            username: username,
            socketId: socket.id
        });

        console.log(`👤 ${username} (${socket.id}) connected`);

        // Kirim history ke user yang baru join
        socket.emit('chat-history', messageHistory);

        // Broadcast ke semua orang bahwa user join
        socket.broadcast.emit('user-joined', username);

        // Kirim daftar online users ke semua
        broadcastOnlineUsers();
    });

    // ---------- CHAT MESSAGE ----------
    socket.on('chat-message', (data) => {
        if (!currentUsername) {
            socket.emit('error', 'Set username dulu!');
            return;
        }

        // Validasi
        const msg = data.message?.trim();
        if (!msg) return;

        const payload = {
            username: currentUsername,
            message: msg,
            time: data.time || new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            timestamp: Date.now()
        };

        // Simpan ke history
        messageHistory.push(payload);
        if (messageHistory.length > MAX_HISTORY) {
            messageHistory.shift();
        }

        // Broadcast ke SEMUA user (termasuk pengirim)
        io.emit('chat-message', payload);
    });

    // ---------- TYPING ----------
    socket.on('typing', (username) => {
        socket.broadcast.emit('user-typing', username || currentUsername || 'Seseorang');
    });

    // ---------- DISCONNECT ----------
    socket.on('disconnect', () => {
        if (currentUsername) {
            console.log(`👋 ${currentUsername} (${socket.id}) disconnected`);
            users.delete(socket.id);
            socket.broadcast.emit('user-left', currentUsername);
            broadcastOnlineUsers();
        } else {
            console.log(`🔌 ${socket.id} disconnected (no username)`);
        }
    });
});

// ================================================================
//  HELPERS
// ================================================================
function broadcastOnlineUsers() {
    const userList = Array.from(users.values()).map(u => u.username);
    io.emit('online-users', userList);
}

// ================================================================
//  START SERVER
// ================================================================
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════╗
║   🔥 BLACK FORUM SERVER 🔥           ║
║   Running on: http://localhost:${PORT}  ║
║   Press Ctrl+C to stop               ║
╚═══════════════════════════════════════╝
    `);
});