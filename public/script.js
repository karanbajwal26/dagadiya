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
// FIX #1: Global variable to prevent browser from deleting audio while speaking
let currentUtterance = null; 

// --- FIX #2: AGGRESSIVE VOICE LOADING ---
function loadVoices() {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
        availableVoices = voices;
        console.log("✅ Voices loaded:", voices.length);
    } else {
        // If empty, try again in 100ms
        setTimeout(loadVoices, 100);
    }
}
// Try loading immediately, and on change
loadVoices();
window.speechSynthesis.onvoiceschanged = loadVoices;

// --- FIX #3: CLEAR STUCK AUDIO ON LOAD ---
window.onload = () => {
    window.speechSynthesis.cancel(); // Stop any stuck audio from previous session
    
    // Check URL
    const params = new URLSearchParams(window.location.search);
    const roomFromUrl = params.get('room');
    if (roomFromUrl) {
        roomInput.value = roomFromUrl;
        roomInput.style.border = "2px solid #22c55e"; 
    }
}

// UI LOGIC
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
    speakText("Connected", "en-US");
});

// SPEECH RECOGNITION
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
            addLog(`You: ${text}`, 'me'); 
            socket.emit('voice_message', text);
        }
    };

    recognition.onend = () => { 
        if (isListening) recognition.start(); 
    };
}

micBtn.addEventListener('click', () => {
    if (!isListening) {
        recognition.start();
        isListening = true;
        micBtn.textContent = "Listening...";
        micBtn.classList.add('listening');
    } else {
        recognition.stop();
        isListening = false;
        micBtn.textContent = "Start Speaking";
        micBtn.classList.remove('listening');
    }
});

// AUDIO OUTPUT
socket.on('audio_output', (data) => {
    const { original, translated, lang } = data;
    addLogWithSpeaker(translated, lang, 'them');
    speakText(translated, lang);
});

socket.on('system_message', (msg) => {
    const div = document.createElement('div');
    div.className = 'message system';
    div.textContent = msg;
    logs.appendChild(div);
});

// --- FIX #4: ROBUST SPEAK FUNCTION ---
function speakText(text, lang) {
    // 1. Cancel previous
    window.speechSynthesis.cancel();

    // 2. Create Utterance
    currentUtterance = new SpeechSynthesisUtterance(text);
    
    // 3. Find Voice (With Fallback)
    if (availableVoices.length === 0) loadVoices(); // Try loading again if empty
    
    const targetLang = lang.split('-')[0]; // 'es' from 'es-ES'
    const voice = availableVoices.find(v => v.lang.startsWith(targetLang));
    
    if (voice) {
        currentUtterance.voice = voice;
    } else {
        console.warn("No specific voice found, using default");
    }
    
    currentUtterance.lang = lang;
    currentUtterance.rate = 1; 

    // 4. Speak
    window.speechSynthesis.speak(currentUtterance);
    
    // 5. Keep alive log
    currentUtterance.onend = () => { console.log("Finished speaking"); };
}

function addLogWithSpeaker(text, lang, type) {
    const div = document.createElement('div');
    div.className = `message ${type}`;
    
    const textSpan = document.createElement('span');
    textSpan.textContent = text;
    div.appendChild(textSpan);

    if (type === 'them') {
        const btn = document.createElement('button');
        btn.innerHTML = "🔊";
        btn.className = "play-btn";
        btn.onclick = () => speakText(text, lang); 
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