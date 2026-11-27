import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('клиент пен сервер бір ереже модулін қолданады', () => {
  it('supabase/functions/_shared/rules.ts === src/engine/rules.ts', () => {
    const root = resolve(__dirname, '../..');
    const a = readFileSync(resolve(root, 'src/engine/rules.ts'), 'utf8');
    const b = readFileSync(resolve(root, 'supabase/functions/_shared/rules.ts'), 'utf8');
    expect(b).toBe(a); // айырма болса: npm run sync:engine
  });

  it('ереже модулінде import жоқ (Deno мен браузерде бірдей жұмыс істейді)', () => {
    const a = readFileSync(resolve(__dirname, 'rules.ts'), 'utf8');
    expect(/^\s*import\s/m.test(a)).toBe(false);
  });
});
