/// <reference types="vitest" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Supabase мәндері: VITE_* немесе Vercel ↔ Supabase интеграциясы беретін атаулар.
  // ТЕК публикалық URL және anon key браузерге беріледі; service_role ешқашан.
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  const supabaseUrl = env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL || '';
  const supabaseAnon =
    env.VITE_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || '';

  return {
    plugins: [react()],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(supabaseAnon),
    },
    worker: { format: 'es' },
    build: {
      target: 'es2020',
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        output: {
          manualChunks: {
            three: ['three'],
            r3f: ['@react-three/fiber', '@react-three/drei'],
          },
        },
      },
    },
    test: {
      include: ['src/**/*.test.ts', 'tests/online/**/*.test.ts'],
      environment: 'node',
      testTimeout: 60000,
      // .env ішіндегі SUPABASE_TEST_* / VITE_SUPABASE_* онлайн интеграциялық тесттерге беріледі
      env: env as Record<string, string>,
    },
  };
});
