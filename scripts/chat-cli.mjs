#!/usr/bin/env node
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
dotenv.config({ path: resolve(__dirname, '..', '.env') });

const BFF_URL = process.env.BFF_URL ?? `http://localhost:${process.env.PORT ?? 3001}`;

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: true,
});

const chatHistory = [];

const ask = async () =>
  new Promise((resolve) => {
    rl.question('\n你：', (answer) => resolve(answer.trim()));
  });

const sendChat = async (message) => {
  const response = await fetch(`${BFF_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history: chatHistory }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error ?? `请求失败：${response.status}`);
  }
  return response.json();
};

const main = async () => {
  console.log('简易对话 CLI。输入内容与助手对话，输入 exit 退出。');
  while (true) {
    const message = await ask();
    if (!message) {
      continue;
    }
    if (['exit', 'quit', 'q'].includes(message.toLowerCase())) {
      break;
    }
    chatHistory.push({ role: 'user', content: message });
    try {
      const result = await sendChat(message);
      const reply = result?.message ?? '[无回复]';
      chatHistory.push({ role: 'assistant', content: reply });
      console.log(`助手：${reply}`);
    } catch (error) {
      console.error(`调用失败：${error.message}`);
    }
  }
  rl.close();
};

main().catch((error) => {
  console.error('对话 CLI 发生错误', error);
  rl.close();
  process.exit(1);
});
