
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/',
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/storage': 'http://127.0.0.1:8000',
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        configure: (proxy) => {
          let loggedOffline = false;
          proxy.removeAllListeners('error');
          proxy.on('error', (err, _req, res) => {
            if (!loggedOffline) {
              loggedOffline = true;
              console.warn(
                `[vite] Local Laravel API unreachable at http://127.0.0.1:8000 (${err.code || err.message}). Falling back to frontend offline demo data. Start backend with: php backend/artisan serve --host=127.0.0.1 --port=8000`
              );
            }
            if (res && !res.headersSent && !res.writableEnded) {
              res.writeHead(503, { 'Content-Type': 'application/json' });
              res.end(
                JSON.stringify({
                  status: 'offline',
                  proxy_error: true,
                  message: 'Local backend API on 127.0.0.1:8000 is offline.',
                })
              );
            }
          });
        },
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('three') || id.includes('@react-three')) {
              return 'vendor-three';
            }
            if (id.includes('gsap') || id.includes('lenis')) {
              return 'vendor-animation';
            }
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) {
              return 'vendor-react';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            return 'vendor';
          }
        },
      },
    },
  },
});
