import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    // three.js and React change rarely, so ship them as separately cached chunks.
    rollupOptions: { output: { manualChunks: { three: ['three'], react: ['react', 'react-dom'] } } },
    chunkSizeWarningLimit: 700,
  },
});
