import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// Vite 开发服务器仅监听本机的 127.0.0.1:5173。
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    // 端口占用时直接报错，避免开发地址悄悄变化。
    strictPort: true,
    proxy: {
      // 聊天走 Python；精确匹配并放在通用 /api 之前。
      '^/api/chat(?:\\?|$)': `http://127.0.0.1:${loadEnv(mode, '.', 'GAMEWIKI_').GAMEWIKI_AGENT_PORT || '8000'}`,
      // 保留 /api 路径并转发给 Axum；这项配置不会随生产构建发布。
      '/api': `http://127.0.0.1:${loadEnv(mode, '.', 'GAMEWIKI_').GAMEWIKI_API_PORT || '3000'}`,
    },
  },
}));
