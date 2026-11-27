# Лицензиялар және ресурстар тізімі

## 3D модельдер мен текстуралар

Бұл жобада **ешқандай сыртқы GLB/GLTF моделі немесе сурет файлы қолданылмайды**.
Барлық 3D нысандар кодпен процедуралық түрде жасалған (авторы — осы жоба):

| Ресурс | Файл | Қалай жасалған |
|---|---|---|
| 6 кейіпкер + жаттықтырушы | `src/scene/Character.tsx`, `src/game/characters.ts` | Three.js примитивтері (сфера, капсула, тор), иерархиялық буындар, аналитикалық 2-буынды IK |
| Бөлме, үстел, орындық, домбыра, сөре, өсімдік | `src/scene/Room.tsx` | Three.js примитивтері |
| Тоғызқұмалақ тақтасы, 162 құмалақ | `src/scene/Board.tsx`, `src/scene/Stones.tsx` | RoundedBox + InstancedMesh |
| Ағаш, еден, кілем, тұскиіз, ою жолағы | `src/scene/textures.ts` | Canvas 2D арқылы процедуралық (қошқар мүйіз мотиві) |
| 2D аватарлар, логотип иконкасы | `src/ui/common.tsx`, `public/icon.svg` | Қолмен жазылған SVG |
| Дыбыстар | `src/game/sound.ts` | WebAudio синтезі (файл жоқ) |

## Шрифт
- **Nunito** — Google Fonts, SIL Open Font License 1.1. Желі жоқ болса, жүйелік шрифт қолданылады.

## npm тәуелділіктер (негізгілері)
| Пакет | Лицензия |
|---|---|
| react, react-dom | MIT |
| three | MIT |
| @react-three/fiber, @react-three/drei | MIT |
| gsap | GSAP Standard "No Charge" License (тегін, коммерциялық қолдануға да рұқсат) |
| @supabase/supabase-js | MIT |
| vite, @vitejs/plugin-react, vitest | MIT |
| @playwright/test | Apache-2.0 |
| typescript | Apache-2.0 |

Толық транзитивті тізімді `npx license-checker --summary` арқылы алуға болады.
