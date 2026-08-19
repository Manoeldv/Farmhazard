import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    allowedHosts: true,
    port: 5173,
    strictPort: true
  }
});
