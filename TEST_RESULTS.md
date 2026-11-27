# Тест нәтижелері (2026-11-27, Windows 11, Node 26.13.1)

## Vitest — `npm run test`
```
✓ src/engine/rules.test.ts      28 tests  (400 кездейсоқ партия: әр қадамда 162 + validateState + replay)
✓ src/bot/search.test.ts         6 tests  (үш деңгей заңды; қиын 6/6-дан ≥5, орташа ≥4 оңайды жеңеді)
✓ src/tutorial/lessons.test.ts  15 tests  (8 сабақтың барлық тапсырмалары engine арқылы)
✓ src/game/stoneModel.test.ts    2 tests
✓ src/game/characters.test.ts    4 tests  (есім: бос/бос орын/2–24/қазақ әріптері)
✓ src/engine/sync.test.ts        2 tests  (клиент = сервер ереже модулі)
↓ tests/online/online.test.ts    2 skipped (SUPABASE_TEST_URL жоқ — ОРЫНДАЛМАДЫ)
Tests: 57 passed | 2 skipped
```

## Playwright — `PW_CHANNEL=msedge npm run test:e2e` (production build, Edge headless)
| # | Тест | Нәтиже |
|---|---|---|
| 1 | [phone] телефон өлшемі: мәзір мен тақта сыяды | ✅ |
| 2 | есім енгізбей ойын басталмайды | ✅ |
| 3 | персонаж таңдау | ✅ |
| 4 | бір құрылғыда: отау басу және кезектесу (2D) | ✅ (алғашқы толық жүгіртуде тест өзі қате еді — `aria-disabled` отауды басу; тест түзетіліп, бөлек қайта жүгіртілді) |
| 5 | 3D: камера тақтаға фокус, режимдер, пернетақта жүрісі | ✅ |
| 6–8 | бот easy / medium / hard + undo | ✅ |
| 9 | оқу: сабақ прогресі сақталады | ✅ |
| 10 | 2D fallback | ✅ |
| 11 | онлайн: backend жоқ екені ашық айтылады | ✅ |
| 12 | [desktop] телефон тесті | ✅ |

## Орындалмаған тесттер
- **Онлайн интеграциялық тесттер** (`tests/online`) — нақты Supabase жобасы мен кілттер жоқ, сондықтан іске қосылмады.
  Екі бөлек клиент, бөгде адам, бір мезеттегі жүріс, қайталама move ID, реванш, қайта қосылу сценарийлері жазылған, бірақ **тексерілмеген**.
- Edge Function (`supabase/functions/game`) Deno-да жергілікті іске қосылып тексерілмеді.
