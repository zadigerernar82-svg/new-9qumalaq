// src/engine/rules.ts → supabase/functions/_shared/rules.ts
// Клиент пен сервер бір ереже модулін қолданады.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const src = resolve(root, 'src/engine/rules.ts');
const dst = resolve(root, 'supabase/functions/_shared/rules.ts');
mkdirSync(dirname(dst), { recursive: true });
copyFileSync(src, dst);
console.log('engine synced →', dst);
