/**
 * Онлайн режимнің әдепкі (ашық) Supabase баптаулары.
 *
 * Бұл мәндер ҚҰПИЯ ЕМЕС: anon кілт браузерде жұмыс істеуге арналған, деректерді
 * RLS саясаттары мен серверлік `game` функциясы қорғайды. Олар кодқа енгізілген,
 * сондықтан Vercel-де орта айнымалылары берілмесе де онлайн режим жұмыс істейді.
 * Орта айнымалылары (VITE_SUPABASE_URL / SUPABASE_URL, VITE_SUPABASE_ANON_KEY /
 * SUPABASE_ANON_KEY) берілсе — солар басым.
 *
 * ⚠️ service_role кілтін ЕШҚАШАН мұнда жазбаңыз.
 */
export const DEFAULT_SUPABASE_URL = 'https://zpmriuzzjwpawuuaikkj.supabase.co';
export const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpwbXJpdXp6andwYXd1dWFpa2tqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3NzE0OTEsImV4cCI6MjExMTM0NzQ5MX0.o5tetQHI_NgG7JnDbMGrL2gvTmflh14s7RCzZv17xfk';