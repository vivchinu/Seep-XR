import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run dev`     -> http://localhost:5173 (work on the game)
// `npm run preview` -> http://localhost:5174 (built game; a Quest over USB with port forwarding)
// `npm run quest`   -> https://<your-pc-ip>:5174 (builds first; WebXR needs HTTPS when it is not localhost)
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'quest' ? [basicSsl()] : [],
  server: { port: 5173, strictPort: true },
  preview: { port: 5174, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
}));
