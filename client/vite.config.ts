import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api/v1': {
        // Override with API_PROXY_TARGET to point the dev client at another API.
        target: process.env.API_PROXY_TARGET || 'http://localhost:3000',
        changeOrigin: true,
        secure: false,
      }
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        // Libraries change far less often than app code; separate chunks let
        // browsers keep them cached across deploys.
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react';
          if (/framer-motion|motion-dom|motion-utils/.test(id)) return 'motion';
          if (id.includes('gsap')) return 'gsap';
          if (/@tanstack|axios|zustand/.test(id)) return 'data';
        },
      },
    },
  }
});
