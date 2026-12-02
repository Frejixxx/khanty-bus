import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const rootDir = fs.realpathSync(fileURLToPath(new URL('.', import.meta.url)));
if (process.cwd().toLowerCase() !== rootDir.toLowerCase()) {
  process.chdir(rootDir);
}

export default defineConfig({
  root: rootDir,
  plugins: [react()],
  server: {
    port: 5173,
  },
});
