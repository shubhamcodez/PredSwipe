import { defineConfig, transformWithEsbuild } from 'vite';
import react from '@vitejs/plugin-react';

const treatJsFilesAsJsx = {
  name: 'treat-js-files-as-jsx',
  enforce: 'pre',
  async transform(code, id) {
    const cleanId = id.split('?')[0].replace(/\\/g, '/');
    if (!cleanId.includes('/src/') || !cleanId.endsWith('.js')) {
      return null;
    }
    return transformWithEsbuild(code, cleanId, {
      loader: 'jsx',
      jsx: 'automatic',
    });
  },
};

export default defineConfig({
  base: './',
  plugins: [
    treatJsFilesAsJsx,
    react(),
  ],
  optimizeDeps: {
    esbuildOptions: {
      loader: {
        '.js': 'jsx',
      },
    },
  },
  build: {
    outDir: 'build',
    emptyOutDir: true,
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
      '/.well-known': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
    },
  },
  define: {
    'process.env.PUBLIC_URL': JSON.stringify('.'),
    'process.env.REACT_APP_API_URL': JSON.stringify(process.env.REACT_APP_API_URL || ''),
  },
  test: {
    globals: true,
    environment: 'jsdom',
  },
});
