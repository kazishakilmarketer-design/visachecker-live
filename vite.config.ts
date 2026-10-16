import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  plugins: [react()],
  // ⚠️ এখানে আগে GEMINI_API_KEY ক্লায়েন্ট বান্ডলে বসানো হত — ফলে key যে কেউ
  // ব্রাউজার থেকে নামিয়ে নিতে পারত। এখন সব AI কল সার্ভারে হয়, key ব্রাউজারে যায় না।
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
