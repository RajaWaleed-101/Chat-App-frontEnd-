// Chat Application JavaScript
class ChatApp {
    constructor() {
        this.currentUser = null;
        this.currentRoom = null;
        this.messages = [];
        this.isTyping = false;
        this.typingUsers = new Set();
        this.lastMessageCount = 0;
        this.messageCheckInterval = null;

        this.initializeElements();
        this.setupEventListeners();
        this.checkExistingSession();
        this.startMessagePolling();
    }

    initializeElements() {
        // Screen elements
        this.loginScreen = document.getElementById('login-screen');
        this.chatScreen = document.getElementById('chat-screen');

        // Login form elements
        this.loginForm = document.getElementById('login-form');
        this.usernameInput = document.getElementById('username');
        this.roomIdInput = document.getElementById('room-id');
        this.joinBtn = document.getElementById('join-btn');
        this.generateRoomBtn = document.getElementById('generate-room-btn');

        // Chat elements
        this.roomTitle = document.getElementById('room-title');
        this.roomIdDisplay = document.getElementById('room-id-display');
        this.currentUserDisplay = document.getElementById('current-user');
        this.logoutBtn = document.getElementById('logout-btn');
        this.chatMessages = document.getElementById('chat-messages');
        this.messageForm = document.getElementById('message-form');
        this.messageInput = document.getElementById('message-input');
        this.sendBtn = document.getElementById('send-btn');
        this.clearChatBtn = document.getElementById('clear-chat-btn');
        this.typingIndicator = document.getElementById('typing-indicator');

        // Invite modal elements
        this.inviteBtn = document.getElementById('invite-btn');
        this.inviteModal = document.getElementById('invite-modal');
        this.closeInviteModal = document.getElementById('close-invite-modal');
        this.roomLinkInput = document.getElementById('room-link');
        this.roomIdShareInput = document.getElementById('room-id-share');
        this.copyLinkBtn = document.getElementById('copy-link-btn');
        this.copyIdBtn = document.getElementById('copy-id-btn');
        this.qrCodeCanvas = document.getElementById('qr-code');
        this.downloadQrBtn = document.getElementById('download-qr-btn');
        this.syncIndicator = document.getElementById('sync-indicator');
    }

    setupEventListeners() {
        // Login form events
        this.loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        this.generateRoomBtn.addEventListener('click', () => this.generateRoomId());

        // Chat events
        this.messageForm.addEventListener('submit', (e) => this.handleSendMessage(e));
        this.logoutBtn.addEventListener('click', () => this.handleLogout());
        this.clearChatBtn.addEventListener('click', () => this.clearChat());

        // Invite events
        this.inviteBtn.addEventListener('click', () => this.showInviteModal());
        this.closeInviteModal.addEventListener('click', () => this.hideInviteModal());
        this.copyLinkBtn.addEventListener('click', () => this.copyToClipboard(this.roomLinkInput.value));
        this.copyIdBtn.addEventListener('click', () => this.copyToClipboard(this.roomIdShareInput.value));
        this.downloadQrBtn.addEventListener('click', () => this.downloadQRCode());

        // Real-time updates
        window.addEventListener('storage', (e) => this.handleStorageChange(e));

        // Typing indicators
        this.messageInput.addEventListener('input', () => this.handleTyping());
        this.messageInput.addEventListener('blur', () => this.stopTyping());

        // Auto-scroll to bottom when new messages arrive
        this.chatMessages.addEventListener('DOMNodeInserted', () => this.scrollToBottom());
    }

    checkExistingSession() {
        // Check URL parameters first
        this.checkUrlParameters();

        const savedUser = localStorage.getItem('chat_current_user');
        const savedRoom = localStorage.getItem('chat_current_room');

        if (savedUser && savedRoom) {
            this.currentUser = JSON.parse(savedUser);
            this.currentRoom = savedRoom;
            this.showChatScreen();
            this.loadMessages();
        }
    }

    checkUrlParameters() {
        const urlParams = new URLSearchParams(window.location.search);
        const roomParam = urlParams.get('room');
        const usernameParam = urlParams.get('username');

        if (roomParam) {
            this.roomIdInput.value = roomParam;
        }

        if (usernameParam) {
            this.usernameInput.value = usernameParam;
        }
    }

    handleLogin(e) {
        e.preventDefault();

        const username = this.usernameInput.value.trim();
        const roomId = this.roomIdInput.value.trim();

        if (!username) {
            this.showError('Please enter a username');
            return;
        }

        if (!roomId) {
            this.showError('Please enter a room ID');
            return;
        }

        // Check if room exists or create new one
        const existingRoom = this.getRoomData(roomId);
        if (!existingRoom) {
            this.createRoom(roomId);
        }

        this.currentUser = {
            id: this.generateUserId(),
            username: username,
            joinedAt: new Date().toISOString()
        };

        this.currentRoom = roomId;

        // Save current session
        localStorage.setItem('chat_current_user', JSON.stringify(this.currentUser));
        localStorage.setItem('chat_current_room', this.currentRoom);

        this.showChatScreen();
        this.loadMessages();
    }

    handleLogout() {
        // Stop polling
        this.stopMessagePolling();

        // Clear current session
        localStorage.removeItem('chat_current_user');
        localStorage.removeItem('chat_current_room');

        // Clear form
        this.usernameInput.value = '';
        this.roomIdInput.value = '';

        // Show login screen
        this.showLoginScreen();
    }

    handleSendMessage(e) {
        e.preventDefault();

        const message = this.messageInput.value.trim();
        if (!message) return;

        const messageData = {
            id: this.generateMessageId(),
            userId: this.currentUser.id,
            username: this.currentUser.username,
            message: message,
            timestamp: new Date().toISOString(),
            roomId: this.currentRoom
        };

        // Add message to current instance immediately
        this.messages.push(messageData);
        this.lastMessageCount = this.messages.length;
        this.addMessageToUI(messageData);

        // Clear input immediately
        this.messageInput.value = '';

        // Save to localStorage and broadcast
        this.saveMessage(messageData);
        this.broadcastMessage(messageData);
    }

    handleTyping() {
        if (!this.isTyping) {
            this.isTyping = true;
            this.broadcastTyping(true);
        }

        // Clear existing timeout
        clearTimeout(this.typingTimeout);
        this.typingTimeout = setTimeout(() => {
            this.stopTyping();
        }, 3000);
    }

    stopTyping() {
        if (this.isTyping) {
            this.isTyping = false;
            this.broadcastTyping(false);
        }
    }

    handleStorageChange(e) {
        // Only respond if we're in a chat room and the change is for our room
        if (!this.currentRoom) return;

        if (e.key === `chat_room_${this.currentRoom}`) {
            // Reload messages when they change
            this.loadMessages();
        } else if (e.key === `chat_typing_${this.currentRoom}`) {
            // Update typing indicators
            this.updateTypingIndicator();
        }
    }

    showLoginScreen() {
        this.loginScreen.classList.remove('hidden');
        this.chatScreen.classList.add('hidden');
        this.hideSyncIndicator();
    }

    showChatScreen() {
        this.loginScreen.classList.add('hidden');
        this.chatScreen.classList.remove('hidden');
        this.hideSyncIndicator();

        // Update UI
        this.currentUserDisplay.textContent = this.currentUser.username;
        this.roomTitle.textContent = `Chat Room: ${this.currentRoom}`;
        this.roomIdDisplay.textContent = `ID: ${this.currentRoom}`;
    }

    generateRoomId() {
        const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
        this.roomIdInput.value = roomId;
    }

    generateUserId() {
        return Math.random().toString(36).substring(2, 15);
    }

    generateMessageId() {
        return Date.now().toString(36) + Math.random().toString(36).substring(2);
    }

    createRoom(roomId) {
        const roomData = {
            id: roomId,
            createdAt: new Date().toISOString(),
            messages: []
        };
        localStorage.setItem(`chat_room_${roomId}`, JSON.stringify(roomData));
    }

    getRoomData(roomId) {
        const roomData = localStorage.getItem(`chat_room_${roomId}`);
        return roomData ? JSON.parse(roomData) : null;
    }

    saveMessage(messageData) {
        const roomData = this.getRoomData(this.currentRoom) || { messages: [] };
        roomData.messages = roomData.messages || [];

        // Add new message
        roomData.messages.push(messageData);

        // Keep only last 100 messages to prevent localStorage from growing too large
        if (roomData.messages.length > 100) {
            roomData.messages = roomData.messages.slice(-100);
        }

        localStorage.setItem(`chat_room_${this.currentRoom}`, JSON.stringify(roomData));
    }

    startMessagePolling() {
        // Check for new messages every 1 second as a fallback
        this.messageCheckInterval = setInterval(() => {
            if (this.currentRoom) {
                this.checkForNewMessages();
            }
        }, 1000);
    }

    stopMessagePolling() {
        if (this.messageCheckInterval) {
            clearInterval(this.messageCheckInterval);
            this.messageCheckInterval = null;
        }
    }

    checkForNewMessages() {
        if (!this.currentRoom) return;

        const roomData = this.getRoomData(this.currentRoom);
        if (roomData && roomData.messages) {
            const currentMessageCount = roomData.messages.length;

            // If we have new messages, reload them
            if (currentMessageCount !== this.lastMessageCount) {
                this.lastMessageCount = currentMessageCount;
                this.loadMessages();
            }
        }
    }

    showSyncIndicator() {
        if (this.syncIndicator) {
            this.syncIndicator.style.display = 'flex';
        }
    }

    hideSyncIndicator() {
        if (this.syncIndicator) {
            this.syncIndicator.style.display = 'none';
        }
    }

    loadMessages() {
        this.showSyncIndicator();

        const roomData = this.getRoomData(this.currentRoom);
        if (roomData && roomData.messages) {
            this.messages = roomData.messages;
            this.lastMessageCount = this.messages.length;
            this.renderMessages();
        } else {
            this.messages = [];
            this.lastMessageCount = 0;
            this.chatMessages.innerHTML = '';
        }

        // Hide sync indicator after a short delay
        setTimeout(() => {
            this.hideSyncIndicator();
        }, 500);
    }

    renderMessages() {
        this.chatMessages.innerHTML = '';

        this.messages.forEach(message => {
            this.addMessageToUI(message);
        });

        this.scrollToBottom();
    }

    addMessageToUI(messageData) {
        const messageElement = document.createElement('div');
        messageElement.className = `message ${messageData.userId === this.currentUser.id ? 'own' : 'other'}`;

        const timestamp = new Date(messageData.timestamp).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit'
        });

        messageElement.innerHTML = `
            <div class="message-bubble">
                ${messageData.message}
            </div>
            <div class="message-info">
                <strong>${messageData.username}</strong> • ${timestamp}
            </div>
        `;

        this.chatMessages.appendChild(messageElement);
    }

    broadcastMessage(messageData) {
        // Trigger storage event for other tabs
        localStorage.setItem(`chat_room_${this.currentRoom}`, JSON.stringify({
            ...this.getRoomData(this.currentRoom),
            messages: this.messages
        }));
    }

    broadcastTyping(isTyping) {
        const typingData = {
            userId: this.currentUser.id,
            username: this.currentUser.username,
            isTyping: isTyping,
            timestamp: Date.now()
        };

        localStorage.setItem(`chat_typing_${this.currentRoom}`, JSON.stringify(typingData));

        // Also update current tab immediately
        this.updateTypingIndicator();
    }

    updateTypingIndicator() {
        const typingData = localStorage.getItem(`chat_typing_${this.currentRoom}`);
        if (!typingData) {
            this.typingIndicator.textContent = '';
            return;
        }

        const typing = JSON.parse(typingData);
        const timeSinceUpdate = Date.now() - typing.timestamp;

        // Only show typing if it's recent (within 3 seconds)
        if (timeSinceUpdate < 3000 && typing.isTyping && typing.userId !== this.currentUser.id) {
            this.typingIndicator.textContent = `${typing.username} is typing...`;
        } else {
            this.typingIndicator.textContent = '';
        }
    }

    clearChat() {
        if (confirm('Are you sure you want to clear all messages in this room? This cannot be undone.')) {
            // Clear messages from current instance
            this.messages = [];
            this.chatMessages.innerHTML = '';

            // Clear from localStorage
            const roomData = this.getRoomData(this.currentRoom);
            if (roomData) {
                roomData.messages = [];
                localStorage.setItem(`chat_room_${this.currentRoom}`, JSON.stringify(roomData));
            }

            // Broadcast to other tabs
            this.broadcastMessage({ type: 'clear' });
        }
    }

    showInviteModal() {
        // Generate room link
        const currentUrl = window.location.href;
        const roomLink = `${currentUrl}?room=${this.currentRoom}&username=friend`;
        this.roomLinkInput.value = roomLink;
        this.roomIdShareInput.value = this.currentRoom;

        // Generate QR code
        this.generateQRCode(roomLink);

        // Show modal
        this.inviteModal.classList.remove('hidden');
    }

    hideInviteModal() {
        this.inviteModal.classList.add('hidden');
    }

    generateQRCode(text) {
        // Clear previous QR code
        const ctx = this.qrCodeCanvas.getContext('2d');
        ctx.clearRect(0, 0, this.qrCodeCanvas.width, this.qrCodeCanvas.height);

        // Set canvas size
        this.qrCodeCanvas.width = 200;
        this.qrCodeCanvas.height = 200;

        // Generate QR code pattern manually (simple implementation)
        const size = 200;
        const pixelSize = 4;

        // Create a simple QR-like pattern (this is a basic implementation)
        // In a real app, you'd use a QR code library
        ctx.fillStyle = '#000';

        // Draw a simple pattern that represents the room link
        const pattern = this.generateQRPattern(text);

        for (let y = 0; y < size / pixelSize; y++) {
            for (let x = 0; x < size / pixelSize; x++) {
                if (pattern[y] && pattern[y][x]) {
                    ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
                }
            }
        }

        // Add corner markers
        this.drawQRMarkers(ctx, size, pixelSize);
    }

    generateQRPattern(text) {
        // Simple pattern generation based on text hash
        const hash = this.simpleHash(text);
        const pattern = [];

        for (let i = 0; i < 50; i++) {
            pattern[i] = [];
            for (let j = 0; j < 50; j++) {
                // Create a pseudo-random but deterministic pattern
                const value = (hash + i * 7 + j * 13) % 100;
                pattern[i][j] = value > 50;
            }
        }

        return pattern;
    }

    simpleHash(str) {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32-bit integer
        }
        return Math.abs(hash);
    }

    drawQRMarkers(ctx, size, pixelSize) {
        ctx.fillStyle = '#000';

        // Top-left corner
        ctx.fillRect(0, 0, 8 * pixelSize, 8 * pixelSize);
        ctx.fillRect(pixelSize, pixelSize, 6 * pixelSize, 6 * pixelSize);
        ctx.fillRect(2 * pixelSize, 2 * pixelSize, 4 * pixelSize, 4 * pixelSize);

        // Top-right corner
        ctx.fillRect((50 - 8) * pixelSize, 0, 8 * pixelSize, 8 * pixelSize);
        ctx.fillRect((50 - 7) * pixelSize, pixelSize, 6 * pixelSize, 6 * pixelSize);
        ctx.fillRect((50 - 6) * pixelSize, 2 * pixelSize, 4 * pixelSize, 4 * pixelSize);

        // Bottom-left corner
        ctx.fillRect(0, (50 - 8) * pixelSize, 8 * pixelSize, 8 * pixelSize);
        ctx.fillRect(pixelSize, (50 - 7) * pixelSize, 6 * pixelSize, 6 * pixelSize);
        ctx.fillRect(2 * pixelSize, (50 - 6) * pixelSize, 4 * pixelSize, 4 * pixelSize);
    }

    copyToClipboard(text) {
        if (navigator.clipboard) {
            navigator.clipboard.writeText(text).then(() => {
                this.showToast('Copied to clipboard!');
            });
        } else {
            // Fallback for older browsers
            const textArea = document.createElement('textarea');
            textArea.value = text;
            document.body.appendChild(textArea);
            textArea.select();
            document.execCommand('copy');
            document.body.removeChild(textArea);
            this.showToast('Copied to clipboard!');
        }
    }

    downloadQRCode() {
        const link = document.createElement('a');
        link.download = `chat-room-${this.currentRoom}-qr.png`;
        link.href = this.qrCodeCanvas.toDataURL();
        link.click();
    }

    showToast(message) {
        // Create toast element
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = message;
        toast.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: #333;
            color: white;
            padding: 12px 20px;
            border-radius: 8px;
            z-index: 2000;
            animation: toastSlideIn 0.3s ease-out;
        `;

        document.body.appendChild(toast);

        // Remove toast after 3 seconds
        setTimeout(() => {
            toast.style.animation = 'toastSlideOut 0.3s ease-out';
            setTimeout(() => {
                document.body.removeChild(toast);
            }, 300);
        }, 3000);
    }

    scrollToBottom() {
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }

    showError(message) {
        // Simple error display - you could enhance this with a toast notification
        alert(message);
    }
}

// Initialize the chat app when the page loads
document.addEventListener('DOMContentLoaded', () => {
    new ChatApp();
});
