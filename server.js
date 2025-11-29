const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const axios = require('axios');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Serve frontend files
app.use(express.static(path.join(__dirname, 'public')));
 
// Store user state: { socketId: { room, lang } }
const users = {};

io.on('connection', (socket) => {
    console.log('New connection:', socket.id);

    // 1. Join Room
    socket.on('join_room', ({ room, lang }) => {
        socket.join(room);
        users[socket.id] = { room, lang };
        
        // Notify others
        socket.to(room).emit('system_message', 'A new user has joined the conversation.');
    });

    // 2. Handle Voice Message
    socket.on('voice_message', async (text) => {
        const user = users[socket.id];
        if (!user) return;

        const { room, lang: sourceLangFull } = user;
        const sourceLang = sourceLangFull.split('-')[0]; // 'en' from 'en-US'

        // Get everyone else in the room
        const sockets = await io.in(room).fetchSockets();

        sockets.forEach(async (client) => {
            if (client.id === socket.id) return; // Don't send to self

            const targetUser = users[client.id];
            if (!targetUser) return;

            const targetLangFull = targetUser.lang;
            const targetLang = targetLangFull.split('-')[0];

            try {
                // 3. Translate using Free API
                // Note: MyMemory API has a daily limit for free use.
                const apiUrl =`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${sourceLang}|${targetLang}`;
                const response = await axios.get(apiUrl);
                
                let translatedText = response.data.responseData.translatedText;
                
                // Fallback if API fails or limit reached
                if (!translatedText || response.data.responseStatus !== 200) {
                     console.warn("Translation API limit/error, sending original.");
                     translatedText = text; 
                }

                // 4. Send to Receiver
                io.to(client.id).emit('audio_output', {
                    original: text,
                    translated: translatedText,
                    lang: targetLangFull // 'es-ES' for accurate accent
                });

            } catch (err) {
                console.error("Translation Error:", err.message);
            }
        });
    });

    socket.on('disconnect', () => {
        delete users[socket.id];
    });
});

const PORT = process.env.PORT|| 3000;
server.listen(PORT, () => console.log(`Server running at http://localhost:${PORT}`));