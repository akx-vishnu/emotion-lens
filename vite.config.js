import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// Preview with the same headers Vercel sends, so the security policy is tested locally.
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url)));
const headers = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));

export default defineConfig({
  worker: { format: 'es' },
  preview: { headers },
});
