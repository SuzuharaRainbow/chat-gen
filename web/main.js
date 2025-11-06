const personaDisplay = document.querySelector('#personaDisplay');
const personaTitle = document.querySelector('#personaTitle');
const personaDescription = document.querySelector('#personaDescription');
const personaTagsContainer = document.querySelector('#personaTags');
const personaSeedInput = document.querySelector('#personaSeed');
const personaButton = document.querySelector('#refreshPersona');
const messagesEl = document.querySelector('#messages');
const chatForm = document.querySelector('#chatForm');
const chatInput = document.querySelector('#chatInput');
const sendButton = document.querySelector('#sendButton');

const appendMessage = (role, content) => {
  const bubble = document.createElement('div');
  bubble.className = `message ${role}`;
  bubble.textContent = content;
  messagesEl.append(bubble);
  messagesEl.scrollTop = messagesEl.scrollHeight;
};

const renderPersona = (prompt) => {
  const cleaned = (prompt ?? '').trim();
  personaDisplay.textContent = cleaned || '尚未生成提示。';

  if (!cleaned) {
    personaTitle.textContent = '等待描述';
    personaDescription.textContent = '点击「刷新提示」生成角色形象描述，指导下方主对话。';
    personaTagsContainer.innerHTML = '';
    return;
  }

  const segments = cleaned
    .replace(/\s+/g, ' ')
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);

  const [hero, ...rest] = segments;
  personaTitle.textContent = hero ?? '角色设定';
  personaDescription.textContent = cleaned;
  personaTagsContainer.innerHTML = '';

  rest.slice(0, 12).forEach((tag) => {
    const pill = document.createElement('span');
    pill.className = 'persona-tag';
    pill.textContent = tag;
    personaTagsContainer.append(pill);
  });
};

const apiFetch = async (path, options = {}) => {
  console.log(`[${new Date().toISOString()}] request -> ${path}`);
  const response = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const payload = await response.json();
      if (payload?.error) message = payload.error;
    } catch (error) {
      // ignore parse failure
    }
    console.error(`API error for ${path}:`, message);
    throw new Error(message);
  }
  return response.json();
};

let history = [];

personaButton.addEventListener('click', async () => {
  const seed = personaSeedInput.value.trim();
  personaButton.disabled = true;
  personaButton.textContent = '刷新中…';
  console.log('Refreshing persona prompt', { seed });
  try {
    const data = await apiFetch('/api/persona', {
      method: 'POST',
      body: JSON.stringify({ seed }),
    });
    renderPersona(data.prompt ?? '');
    console.log('Persona prompt updated');
  } catch (error) {
    renderPersona('刷新失败，请检查 API Key 或网络。');
    console.error('Persona refresh failed', error);
  } finally {
    personaButton.disabled = false;
    personaButton.textContent = '刷新提示';
  }
});

chatForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const message = chatInput.value.trim();
  if (!message) return;

  appendMessage('user', message);
  chatInput.value = '';
  sendButton.disabled = true;
  console.log('Sending chat message');

  try {
    const data = await apiFetch('/api/chat', {
      method: 'POST',
      body: JSON.stringify({
        message,
        history,
        personaPrompt: personaDisplay.textContent,
      }),
    });
    const reply = data.message ?? '[无回复]';
    appendMessage('assistant', reply);
    history = [...history, { role: 'user', content: message }, { role: 'assistant', content: reply }];
    console.log('Chat response received');
  } catch (error) {
    appendMessage('system', `对话失败：${error.message}`);
    console.error('Chat request failed', error);
  } finally {
    sendButton.disabled = false;
    history = history.slice(-20);
  }
});

renderPersona('');
