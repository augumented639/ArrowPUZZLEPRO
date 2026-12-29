import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

const ROOT_DIR = import.meta.dirname;
const VIRTUAL_ID = 'virtual:arrow-escape-static';
const RESOLVED_VIRTUAL_ID = '\0' + VIRTUAL_ID;

const STATIC_ENTRIES = [
  'index.html',
  'privacy.html',
  'how-to-play.html',
  'favicon.ico',
  'robots.txt',
  'sitemap.xml',
  'css',
  'js',
  'assets',
];

export default defineConfig(() => {
  return {
    base: './',
    publicDir: false as const,
    plugins: [
      {
        name: 'static-arrow-escape-build',
        apply: 'build' as const,
        resolveId(id: string) {
          if (id === VIRTUAL_ID) return RESOLVED_VIRTUAL_ID;
          return null;
        },
        load(id: string) {
          if (id === RESOLVED_VIRTUAL_ID) return 'export {};';
          return null;
        },
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(ROOT_DIR, 'dist');
          fs.mkdirSync(distDir, { recursive: true });

          for (const item of fs.readdirSync(distDir)) {
            fs.rmSync(path.join(distDir, item), { recursive: true, force: true });
          }

          for (const entry of STATIC_ENTRIES) {
            const src = path.join(ROOT_DIR, entry);
            const dest = path.join(distDir, entry);
            if (fs.existsSync(src)) {
              fs.cpSync(src, dest, { recursive: true, force: true });
            }
          }
        },
      },
    ],
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      rollupOptions: {
        input: VIRTUAL_ID,
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
