import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const { WEB_PORT } = loadEnv(mode, '../../../', 'WEB_PORT');
  const app = `http://127.0.0.1:${WEB_PORT || 3100}`;
  return {
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    plugins: [tailwindcss(), tanstackStart(), react()],
    server: { proxy: { '/api/': app, '/health/': app } },
  };
});
