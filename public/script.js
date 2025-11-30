const socket = io();

// UI Elements
const setupPanel = document.getElementById('setup-panel');
const chatPanel = document.getElementById('chat-panel');
const joinBtn = document.getElementById('join-btn');
const genRoomBtn = document.getElementById('gen-room-btn');
const shareBtn = document.getElementById('share-btn');
const micBtn = document.getElementById('mic-btn');
const logs = document.getElementById('logs');
const roomInput = document.getElementById('room-input');
const langSelect = document.getElementById('lang-select');

let recognition;
let isListening = false;
let availableVoices = [];

// --- 1. LOAD VOICES (Critical Fix for "No Sound") ---
function loadVoices() {
    availableVoices = window.speechSynthesis.getVoices();
    console.log("Voices loaded:", availableVoices.length);
}
// Voices load asynchronously, so we wait for them
window.speechSynthesis.onvoiceschanged = loadVoices;
loadVoices(); // Try loading immediately too

// --- 2. CHECK URL ---
window.onload = () => {
    const params = new URLSearchParams(window.location.search);
    const roomFromUrl = params.get('room');
    if (roomFromUrl) {
        roomInput.value = roomFromUrl;
        roomInput.style.border = "2px solid #22c55e"; 
    }
}

// --- 3. UI BUTTONS ---
genRoomBtn.addEventListener('click', () => {
    roomInput.value = Math.random().toString(36).substring(2, 8).toUpperCase();
});

shareBtn.addEventListener('click', () => {
    const shareUrl = `${window.location.origin}/?room=${roomInput.value}`;
    navigator.clipboard.writeText(shareUrl).then(() => alert("Link Copied!"));
});

joinBtn.addEventListener('click', () => {
    if(!roomInput.value) return alert("Enter a room name!");
    setupPanel.classList.add('hidden');
    chatPanel.classList.remove('hidden');
    
    socket.emit('join_room', { room: roomInput.value, lang: langSelect.value });
    
    setupRecognition(langSelect.value);
    
    // Unlock Audio Context
    const utterance = new SpeechSynthesisUtterance("Welcome");
    utterance.volume = 0.1;
    window.speechSynthesis.speak(utterance);
});

// --- 4. SPEECH RECOGNITION (INPUT FIX) ---
function setupRecognition(lang) {
    if (!('webkitSpeechRecognition' in window)) return alert("Use Chrome Browser");

    recognition = new webkitSpeechRecognition();
    recognition.lang = lang;
    recognition.continuous = true; 
    recognition.interimResults = false; 

    recognition.onresult = (event) => {
        const lastResult = event.results[event.results.length - 1];
        if (lastResult.isFinal) {
            const text = lastResult[0].transcript.trim();
            addLog(`You: ${text}`, 'me'); // Show what you said
            socket.emit('voice_message', text);
        }
    };

    // Auto-restart if it crashes (Fix for "Input stops working")
    recognition.onend = () => { 
        if (isListening) recognition.start(); 
    };
}

micBtn.addEventListener('click', () => {
    if (!isListening) {
        recognition.start();
        isListening = true;
        micBtn.textContent = "Listening... (Speak Clearly)";
        micBtn.classList.add('listening');
    } else {
        recognition.stop();
        isListening = false;
        micBtn.textContent = "Start Speaking";
        micBtn.classList.remove('listening');
    }
});

// --- 5. AUDIO OUTPUT & SPEAKER BUTTON ---
socket.on('audio_output', (data) => {
    const { original, translated, lang } = data;
    
    // Add message with a Play Button
    addLogWithSpeaker(translated, lang, 'them');
    
    // Try to auto-play
    speakText(translated, lang);
});

socket.on('system_message', (msg) => {
    const div = document.createElement('div');
    div.className = 'message system';
    div.textContent = msg;
    logs.appendChild(div);
});

// --- 6. BETTER TTS FUNCTION ---
function speakText(text, lang) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    
    // Find a matching voice specifically for this language
    const voice = availableVoices.find(v => v.lang.startsWith(lang.split('-')[0]));
    if (voice) utterance.voice = voice;
    
    utterance.lang = lang;
    utterance.rate = 1; 
    window.speechSynthesis.speak(utterance);
}

// --- 7. LOG WITH SPEAKER BUTTON ---
function addLogWithSpeaker(text, lang, type) {
    const div = document.createElement('div');
    div.className = `message ${type}`;
    
    // Text container
    const textSpan = document.createElement('span');
    textSpan.textContent = text;
    div.appendChild(textSpan);

    // Speaker Button (Only for incoming messages)
    if (type === 'them') {
        const btn = document.createElement('button');
        btn.innerHTML = "🔊";
        btn.className = "play-btn";
        btn.onclick = () => speakText(text, lang); // Manual Trigger
        div.appendChild(btn);
    }

    logs.appendChild(div);
    logs.scrollTop = logs.scrollHeight;
}

function addLog(text, type) {
    const div = document.createElement('div');
    div.className = `message ${type}`;
    div.textContent = text;
    logs.appendChild(div);
    logs.scrollTop = logs.scrollHeight;
}