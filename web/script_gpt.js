document.addEventListener('DOMContentLoaded', () => {
    const messagesContainer = document.getElementById('messages-container');
    const userInput = document.getElementById('user-input');
    const sendBtn = document.getElementById('send-btn');
    const chatHistory = document.getElementById('chat-history');
    const newChatBtn = document.getElementById('new-chat-btn');
    const emptyState = document.getElementById('empty-state');

    let currentSessionId = null;
    let isProcessing = false;
    let isRawMode = false;
    let currentChatMessages = []; // Stores all messages as original objects

    // --- Utilities ---
    function highlightJSON(json) {
        if (typeof json !== 'string') {
            json = JSON.stringify(json, null, 2);
        }
        return json.replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g, function (match) {
            let cls = 'json-number';
            if (/^"/.test(match)) {
                if (/:$/.test(match)) {
                    cls = 'json-key';
                } else {
                    cls = 'json-string';
                }
            } else if (/true|false/.test(match)) {
                cls = 'json-boolean';
            } else if (/null/.test(match)) {
                cls = 'json-null';
            }
            return '<span class="' + cls + '">' + match + '</span>';
        });
    }

    async function copyToClipboard(text, btn) {
        try {
            await navigator.clipboard.writeText(text);
            const originalHtml = btn.innerHTML;
            btn.innerHTML = `<svg stroke="currentColor" fill="none" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" height="14" width="14" xmlns="http://www.w3.org/2000/svg"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
            btn.classList.add('copied');
            setTimeout(() => {
                btn.innerHTML = originalHtml;
                btn.classList.remove('copied');
            }, 2000);
        } catch (err) {
            console.error('Failed to copy: ', err);
        }
    }

    // --- Session Management ---
    function getSessions() {
        return JSON.parse(localStorage.getItem('chat_sessions') || '[]');
    }

    function saveSession(id, title) {
        let sessions = getSessions();
        const existing = sessions.find(s => s.id === id);
        if (!existing) {
            sessions.unshift({ id, title, timestamp: Date.now() });
            localStorage.setItem('chat_sessions', JSON.stringify(sessions));
            renderHistory();
        }
    }

    function renderHistory() {
        const sessions = getSessions();
        chatHistory.innerHTML = '';
        sessions.forEach(session => {
            const item = document.createElement('div');
            item.classList.add('history-item');
            if (session.id === currentSessionId) item.classList.add('active');
            
            const titleWrapper = document.createElement('div');
            titleWrapper.classList.add('title-wrapper');
            titleWrapper.innerHTML = `
                <svg stroke="currentColor" fill="none" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" height="14" width="14" xmlns="http://www.w3.org/2000/svg"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                <span>${session.title}</span>
            `;
            titleWrapper.onclick = () => loadSession(session.id);

            const deleteBtn = document.createElement('div');
            deleteBtn.classList.add('delete-session-btn');
            deleteBtn.innerHTML = `<svg stroke="currentColor" fill="none" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" height="14" width="14" xmlns="http://www.w3.org/2000/svg"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>`;
            deleteBtn.onclick = (e) => {
                e.stopPropagation();
                let sessions = getSessions();
                sessions = sessions.filter(s => s.id !== session.id);
                localStorage.setItem('chat_sessions', JSON.stringify(sessions));
                fetch(`/sessions/${session.id}`, { method: 'DELETE' }).catch(() => {});
                if (session.id === currentSessionId) startNewChat(); else renderHistory();
            };

            item.appendChild(titleWrapper);
            item.appendChild(deleteBtn);
            chatHistory.appendChild(item);
        });
    }

    async function loadSession(id) {
        if (id === currentSessionId && messagesContainer.innerHTML !== '') return;
        currentSessionId = id;
        localStorage.setItem('last_active_session_id', id);
        renderHistory();
        messagesContainer.innerHTML = '';
        emptyState.style.display = 'none';
        currentChatMessages = [];
        
        try {
            const response = await fetch(`/api/history/${id}`);
            if (response.ok) {
                const data = await response.json();
                currentChatMessages = data.history;
                renderAllMessages();
            } else {
                startNewChat();
            }
        } catch (error) {
            console.error('Error loading history:', error);
        }
    }

    function renderAllMessages() {
        messagesContainer.innerHTML = '';
        if (currentChatMessages.length === 0) {
            emptyState.style.display = 'flex';
            return;
        }
        emptyState.style.display = 'none';

        currentChatMessages.forEach((msg, index) => {
            const isHistoryFormat = msg.data !== undefined;
            const mType = isHistoryFormat 
                ? (msg.type === 'human' ? 'user' : 'bot')
                : (msg.is_user ? 'user' : 'bot');
            
            // Standardize content extraction
            const mContent = isHistoryFormat ? msg.data.content : (msg.content || msg.response);
            const mAgent = isHistoryFormat 
                ? (msg.data.additional_kwargs?.agent_name || "AI Assistant")
                : (msg.agent_name || "AI Assistant");
            
            const isError = msg.is_error || false;

            const { actualContent, row, textWrapper } = createMessageElement(mType, mAgent, isError);

            // Raw Data for Metadata display/copy
            let rawMetadata = {};
            if (isHistoryFormat) {
                rawMetadata = msg.data.additional_kwargs || {};
            } else {
                rawMetadata = msg.metadata || msg.trace_data || {};
            }

            if (isRawMode) {
                const pre = document.createElement('pre');
                pre.classList.add('raw-json-container');
                const displayData = isHistoryFormat ? { content: mContent, ...rawMetadata } : { ...msg };
                pre.innerHTML = highlightJSON(displayData);
                actualContent.appendChild(pre);
            } else {
                // Regular Mode: Handle Components based on type
                const componentType = isHistoryFormat ? msg.data.additional_kwargs?.type : msg.type;
                
                if (componentType === 'solution_recommendation') {
                    try {
                        const payload = typeof mContent === 'string' ? JSON.parse(mContent) : mContent;
                        renderSolutionRecommendation(payload, actualContent, textWrapper);
                    } catch (e) {
                        updateMessageContent(actualContent, mContent);
                    }
                } else {
                    updateMessageContent(actualContent, mContent);
                }

                // Quick Replies
                const qr = isHistoryFormat ? msg.data.additional_kwargs?.quick_replies : msg.quick_replies;
                if (qr && index === currentChatMessages.length - 1) {
                    const formattedQR = Array.isArray(qr) && typeof qr[0] === 'string' ? qr.map(t => ({ text: t })) : qr;
                    renderQuickReplies(formattedQR, textWrapper);
                }
            }

            // Message Actions (Copy buttons)
            const actionsDiv = document.createElement('div');
            actionsDiv.classList.add('message-actions');

            const copyBtn = document.createElement('button');
            copyBtn.classList.add('action-btn');
            copyBtn.title = "Copy content";
            copyBtn.innerHTML = `<svg stroke="currentColor" fill="none" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" height="14" width="14" xmlns="http://www.w3.org/2000/svg"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
            copyBtn.onclick = () => copyToClipboard(mContent, copyBtn);
            
            const copyJsonBtn = document.createElement('button');
            copyJsonBtn.classList.add('action-btn');
            copyJsonBtn.title = "Copy Metadata";
            copyJsonBtn.innerHTML = `<svg stroke="currentColor" fill="none" stroke-width="2" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" height="14" width="14" xmlns="http://www.w3.org/2000/svg"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path></svg>`;
            copyJsonBtn.onclick = () => copyToClipboard(JSON.stringify(rawMetadata, null, 2), copyJsonBtn);

            actionsDiv.appendChild(copyBtn);
            actionsDiv.appendChild(copyJsonBtn);
            textWrapper.appendChild(actionsDiv);
        });
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }

    async function handleStream(response, onToken, onFinal, onStatus, onError) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop();

                for (const line of lines) {
                    const trimmed = line.trim();
                    if (trimmed.startsWith('data: ')) {
                        try {
                            const data = JSON.parse(trimmed.slice(6));
                            if (data.type === 'token') onToken(data.token);
                            else if (data.type === 'final') onFinal(data.data || data);
                            else if (data.type === 'status') onStatus(data.content);
                            else if (data.type === 'error') onError(data.message || data.data?.response || "Error");
                        } catch (e) { console.error('SSE Parse Error:', e); }
                    }
                }
            }
        } catch (error) {
            onError("Connection interrupted");
        }
    }

    async function startNewChat() {
        currentSessionId = null;
        messagesContainer.innerHTML = '';
        emptyState.style.display = 'flex';
        renderHistory();
        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ session_id: "new", message: "__initial_greeting__" })
            });
            await handleStream(response, () => {}, (data) => {
                currentSessionId = data.session_id;
                localStorage.setItem('last_active_session_id', data.session_id);
                currentChatMessages = [{ ...data, is_user: false }];
                renderAllMessages();
                saveSession(currentSessionId, "New Conversation");
            }, () => {}, (err) => {
                currentChatMessages.push({ content: err, is_user: false, is_error: true });
                renderAllMessages();
            });
        } catch (error) {
            console.error('Start Chat Error:', error);
        }
    }

    function createMessageElement(sender, agentName = 'AI Assistant', isError = false) {
        emptyState.style.display = 'none';
        const row = document.createElement('div');
        row.classList.add('message-row', sender === 'user' ? 'user-msg' : 'bot-msg');
        if (isError) row.classList.add('error-msg');
        
        const content = document.createElement('div');
        content.classList.add('message-content');
        
        const avatarDiv = document.createElement('div');
        avatarDiv.classList.add('avatar');
        if (sender === 'user') {
            avatarDiv.classList.add('user-avatar');
            avatarDiv.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>`;
        } else {
            avatarDiv.classList.add('bot-avatar');
            avatarDiv.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20" style="color: white;"><path d="M12 2c5.52 0 10 4.48 10 10s-4.48 10-10 10S2 17.52 2 12 6.48 2 12 2zm0 2c-4.42 0-8 3.58-8 8s3.58 8 8 8 8-3.58 8-8-3.58-8-8-8zm4 4v2h-8V8h8zm0 4v2h-8v-2h8z"/></svg>`;
        }
        
        const textWrapper = document.createElement('div');
        textWrapper.classList.add('text-wrapper');
        
        let statusIndicator = null;
        if (sender === 'bot') {
            statusIndicator = document.createElement('div');
            statusIndicator.classList.add('status-indicator');
            statusIndicator.style.display = 'none';
            textWrapper.appendChild(statusIndicator);
        }

        const actualContent = document.createElement('div');
        actualContent.classList.add('actual-content');
        textWrapper.appendChild(actualContent);
        
        content.appendChild(avatarDiv);
        content.appendChild(textWrapper);
        row.appendChild(content);
        messagesContainer.appendChild(row);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
        return { row, textWrapper, actualContent, statusIndicator };
    }

    function updateMessageContent(actualContent, text) {
        if (!text) return;
        actualContent.innerHTML = marked.parse(text);
    }

    function renderSolutionRecommendation(data, actualContent, textWrapper) {
        const { intro_message, payload } = data;
        if (!payload) return;
        actualContent.innerHTML = marked.parse(intro_message || '');

        const container = document.createElement('div');
        container.classList.add('recommendation-container');
        const { primary, alternatives } = payload;

        const primaryHtml = `
            <div class="primary-card">
                ${primary.badge ? `<div class="primary-badge">${primary.badge}</div>` : ''}
                <div class="primary-title">${primary.title}</div>
                <div class="primary-desc">${primary.description || ''}</div>
                ${primary.specs ? `<div class="primary-specs">${primary.specs.map(s => `<div class="spec-item">${s}</div>`).join('')}</div>` : ''}
                <div class="primary-actions">
                    <a href="${primary.detail_url || '#'}" target="_blank" class="btn-quote">View Solution</a>
                </div>
            </div>
        `;

        let alternativesHtml = '';
        if (alternatives && alternatives.length > 0) {
            alternativesHtml = `
                <div class="alternatives-label">OTHER OPTIONS</div>
                <div class="alternatives-grid">
                    ${alternatives.map(alt => `
                        <div class="alt-card">
                            <div class="alt-title">${alt.title}</div>
                            <div class="alt-desc">${alt.description || ''}</div>
                            <a href="${alt.detail_url || '#'}" target="_blank" class="alt-link">Details →</a>
                        </div>
                    `).join('')}
                </div>
            `;
        }
        container.innerHTML = primaryHtml + alternativesHtml;
        textWrapper.appendChild(container);
    }

    function renderQuickReplies(replies, textWrapper) {
        const container = document.createElement('div');
        container.classList.add('quick-replies');
        replies.forEach(reply => {
            const btn = document.createElement('button');
            btn.classList.add('quick-reply-btn');
            btn.textContent = reply.text;
            btn.onclick = () => { userInput.value = reply.text; sendMessage(); container.remove(); };
            container.appendChild(btn);
        });
        textWrapper.appendChild(container);
    }

    async function sendMessage() {
        const text = userInput.value.trim();
        if (!text || isProcessing) return;
        isProcessing = true;
        userInput.value = '';
        userInput.style.height = 'auto';
        sendBtn.disabled = true;
        
        const userMsg = createMessageElement('user');
        updateMessageContent(userMsg.actualContent, text);
        currentChatMessages.push({ content: text, is_user: true });
        
        let botElements = null;
        let accumulatedText = '';

        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ session_id: currentSessionId || "new", message: text })
            });
            
            await handleStream(response, (token) => {
                if (!botElements) botElements = createMessageElement('bot');
                if (botElements.statusIndicator) botElements.statusIndicator.style.display = 'none';
                accumulatedText += token;
                
                let textToDisplay = accumulatedText;
                if (accumulatedText.trim().startsWith('{')) {
                    const match = accumulatedText.match(/"(?:content|response)"\s*:\s*"([^"]*(?:\\.[^"]*)*)"?/);
                    textToDisplay = match ? match[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') : "";
                }

                if (isRawMode) {
                    botElements.actualContent.innerHTML = `<pre class="raw-json-container">${highlightJSON({ content: textToDisplay + "▍" })}</pre>`;
                } else if (textToDisplay.trim() !== "") {
                    updateMessageContent(botElements.actualContent, textToDisplay);
                }
                messagesContainer.scrollTop = messagesContainer.scrollHeight;
            }, (data) => {
                currentSessionId = data.session_id || currentSessionId;
                currentChatMessages.push({ ...data, is_user: false });
                renderAllMessages();
            }, (statusText) => {
                if (!botElements) botElements = createMessageElement('bot');
                if (botElements.statusIndicator) {
                    botElements.statusIndicator.style.display = 'flex';
                    botElements.statusIndicator.innerHTML = `<span class="status-pulse"></span> ${statusText}`;
                }
                messagesContainer.scrollTop = messagesContainer.scrollHeight;
            }, (err) => {
                currentChatMessages.push({ content: err, is_user: false, is_error: true });
                renderAllMessages();
            });
        } catch (error) {
            console.error('Send Error:', error);
        } finally {
            isProcessing = false;
            sendBtn.disabled = false;
        }
    }

    userInput.addEventListener('input', () => {
        userInput.style.height = 'auto';
        userInput.style.height = userInput.scrollHeight + 'px';
        sendBtn.disabled = userInput.value.trim() === '';
    });
    userInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
    sendBtn.onclick = sendMessage;
    newChatBtn.onclick = startNewChat;

    // Settings & Modal
    const settingsIcon = document.getElementById('settings-icon');
    const settingsMenu = document.getElementById('settings-menu');
    const rawModeCheckbox = document.getElementById('raw-mode-checkbox');
    settingsIcon.onclick = (e) => { e.stopPropagation(); settingsMenu.classList.toggle('open'); };
    document.addEventListener('click', () => settingsMenu.classList.remove('open'));
    rawModeCheckbox.onchange = () => { isRawMode = rawModeCheckbox.checked; renderAllMessages(); };

    // Initial load
    const sessions = getSessions();
    const lastActiveId = localStorage.getItem('last_active_session_id');
    if (lastActiveId) loadSession(lastActiveId); else if (sessions.length > 0) loadSession(sessions[0].id); else startNewChat();
    renderHistory();
});
