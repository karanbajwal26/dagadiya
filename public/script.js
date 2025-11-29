const socket = io();

// UI Elements
const setupPanel = document.getElementById('setup-panel');
const chatPanel = document.getElementById('chat-panel');
const joinBtn = document.getElementById('join-btn');
const genRoomBtn = document.getElementById('gen-room-btn'); // New Button
const shareBtn = document.getElementById('share-btn');      // New Button
const micBtn = document.getElementById('mic-btn');
const logs = document.getElementById('logs');
const roomInput = document.getElementById('room-input');
const langSelect = document.getElementById('lang-select');

let recognition;
let isListening = false;

// --- FEATURE 1: Check URL for Room ID on Load ---
window.onload = () => {
    // Look for ?room=XYZ in the browser URL
    const params = new URLSearchParams(window.location.search);
    const roomFromUrl = params.get('room');

    if (roomFromUrl) {
        roomInput.value = roomFromUrl;
        // Visual cue that it was auto-filled
        roomInput.style.border = "2px solid #22c55e"; 
    }
}

// --- FEATURE 2: Generate Random Room ID ---
genRoomBtn.addEventListener('click', () => {
    // Create a random 6-character code (e.g., "A7X29B")
    const randomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    roomInput.value = randomId;
});

// --- FEATURE 3: Copy Invite Link ---
shareBtn.addEventListener('click', () => {
    const currentRoom = roomInput.value;
    
    // Construct the link: https://your-site.com/?room=ROOMID
    const shareUrl = `${window.location.origin}/?room=${currentRoom}`;
    
    navigator.clipboard.writeText(shareUrl).then(() => {
        alert("Link Copied! Send it to your friend: \n" + shareUrl);
    }).catch(err => {
        console.error('Failed to copy: ', err);
    });
});

// Join Room Logic
joinBtn.addEventListener('click', () => {
    if(!roomInput.value) return alert("Enter a room name!");
    
    setupPanel.classList.add('hidden');
    chatPanel.classList.remove('hidden');

    socket.emit('join_room', { 
        room: roomInput.value, 
        lang: langSelect.value 
    });

    setupRecognition(langSelect.value);
    unlockAudio();
});

// Setup Speech Recognition
function setupRecognition(lang) {
    if (!('webkitSpeechRecognition' in window)) {
        alert("Please use Google Chrome.");
        return;
    }

    recognition = new webkitSpeechRecognition();
    recognition.lang = lang;
    recognition.continuous = true; 
    recognition.interimResults = false; 

    recognition.onresult = (event) => {
        const lastResult = event.results[event.results.length - 1];
        if (lastResult.isFinal) {
            const text = lastResult[0].transcript.trim();
            addLog(`You: ${text}`, 'me');
            socket.emit('voice_message', text);
        }
    };

    recognition.onerror = (err) => console.error("Mic Error:", err);
    recognition.onend = () => { if (isListening) recognition.start(); };
}

// Mic Button Logic
micBtn.addEventListener('click', () => {
    if (!isListening) {
        recognition.start();
        isListening = true;
        micBtn.textContent = "Listening... (Tap to Stop)";
        micBtn.classList.add('listening');
    } else {
        recognition.stop();
        isListening = false;
        micBtn.textContent = "Start Speaking";
        micBtn.classList.remove('listening');
    }
});

// Audio Output
socket.on('audio_output', (data) => {
    const { original, translated, lang } = data;
    addLog(`${translated}`, 'them');
    speakText(translated, lang);
});

socket.on('system_message', (msg) => addLog(msg, 'system'));

function speakText(text, lang) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    window.speechSynthesis.speak(utterance);
}

function unlockAudio() {
    const utterance = new SpeechSynthesisUtterance("Connected");
    utterance.volume = 0.1;
    window.speechSynthesis.speak(utterance);
}

function addLog(text, type) {
    const div = document.createElement('div');
    div.className = `message ${type}`;
    div.textContent = text;
    logs.appendChild(div);
    logs.scrollTop = logs.scrollHeight;
}