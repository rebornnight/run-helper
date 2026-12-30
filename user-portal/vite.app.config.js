import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import web from './vite.config.js';

const version = readFileSync(new URL('./src-tauri/Cargo.toml', import.meta.url), 'utf8')
  .match(/^version = "([^"]+)"/m)[1];

export default defineConfig({
  root: 'client',
  base: './',
  publicDir: false,
  plugins: [...web.plugins, {
    name: 'client-guide',
    generateBundle() {
      const guide = new URL('./public/guide/', import.meta.url);
      for (const name of readdirSync(guide).filter(name => /^step[1-5]-\d\d\.webp$/.test(name))) {
        this.emitFile({ type: 'asset', fileName: 'guide/' + name, source: readFileSync(new URL(name, guide)) });
      }
    },
  }],
  define: { __CLIENT_VERSION__: JSON.stringify(version) },
  build: { ...web.build, outDir: '../dist-app', emptyOutDir: true, target: 'es2020' },
  server: { port: 5173, strictPort: true, host: '127.0.0.1', fs: { allow: ['..'] } },
});
