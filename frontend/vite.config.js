import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true, // agar bisa dibuka dari HP lewat IP komputer
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:5003',
      '/uploads': 'http://127.0.0.1:5003',
    },
  },
});