/**
 * Процедуралық stylized кейіпкерлер (сыртқы модель қолданылмайды).
 * Барлығы бір стильде: жұмсақ пішіндер, студент жасындағы жастар,
 * заманауи шаш үлгісі және күнделікті киімдегі ұлттық элемент.
 */
export type HairStyle = 'short' | 'undercut' | 'curly' | 'ponytail' | 'bob' | 'braid';

export interface CharacterDef {
  id: string;
  gender: 'm' | 'f';
  label: { kk: string; ru: string; en: string };
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  top: string;
  accent: string;
  /** Ұлттық элемент: камзол/жилет, оюлы жаға, тақия, сырға. */
  ethno: 'vest' | 'collar' | 'takiya' | 'earrings';
  eyes: string;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'arman',
    gender: 'm',
    label: { kk: 'Арман', ru: 'Арман', en: 'Arman' },
    skin: '#e3b48f',
    hair: '#2a1d16',
    hairStyle: 'undercut',
    top: '#f3ead8',
    accent: '#1f5b45',
    ethno: 'vest',
    eyes: '#3b2416',
  },
  {
    id: 'dana',
    gender: 'f',
    label: { kk: 'Дана', ru: 'Дана', en: 'Dana' },
    skin: '#eac2a0',
    hair: '#3a2418',
    hairStyle: 'ponytail',
    top: '#1f5b45',
    accent: '#d8a63a',
    ethno: 'collar',
    eyes: '#2e1c12',
  },
  {
    id: 'nurlan',
    gender: 'm',
    label: { kk: 'Нұрлан', ru: 'Нурлан', en: 'Nurlan' },
    skin: '#d39f78',
    hair: '#17110d',
    hairStyle: 'curly',
    top: '#8a4b2a',
    accent: '#f1d79a',
    ethno: 'takiya',
    eyes: '#2a1a10',
  },
  {
    id: 'aruzhan',
    gender: 'f',
    label: { kk: 'Аружан', ru: 'Аружан', en: 'Aruzhan' },
    skin: '#e9bb98',
    hair: '#5a3522',
    hairStyle: 'bob',
    top: '#b8433a',
    accent: '#f3ead8',
    ethno: 'earrings',
    eyes: '#3a2414',
  },
  {
    id: 'timur',
    gender: 'm',
    label: { kk: 'Тимур', ru: 'Тимур', en: 'Timur' },
    skin: '#f0c9a8',
    hair: '#4a2c1a',
    hairStyle: 'short',
    top: '#2d4d7a',
    accent: '#d8a63a',
    ethno: 'collar',
    eyes: '#254a3a',
  },
  {
    id: 'aigerim',
    gender: 'f',
    label: { kk: 'Әйгерім', ru: 'Айгерим', en: 'Aigerim' },
    skin: '#dcae88',
    hair: '#1d1410',
    hairStyle: 'braid',
    top: '#f3ead8',
    accent: '#8a2f4a',
    ethno: 'vest',
    eyes: '#24160e',
  },
];

export const COACH: CharacterDef = {
  id: 'coach',
  gender: 'f',
  label: { kk: 'Айсұлу', ru: 'Айсулу', en: 'Aisulu' },
  skin: '#e6b892',
  hair: '#2b1a12',
  hairStyle: 'ponytail',
  top: '#d8a63a',
  accent: '#1f5b45',
  ethno: 'collar',
  eyes: '#2a1a10',
};

export const BOT_NAMES: Record<string, { name: string; avatar: string }> = {
  easy: { name: 'Бота-бот', avatar: 'aruzhan' },
  medium: { name: 'Ойшыл-бот', avatar: 'timur' },
  hard: { name: 'Шебер-бот', avatar: 'nurlan' },
};

export function getCharacter(id: string): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? (id === 'coach' ? COACH : CHARACTERS[0]);
}

/** Есімді тексеру: 2–24 таңба, тек бос орыннан тұрмауы керек. */
export function validateName(raw: string): string | null {
  const name = raw.replace(/\s+/g, ' ').trim();
  const len = Array.from(name).length;
  if (len < 2 || len > 24) return null;
  // Басқару таңбаларына тыйым
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return null;
  return name;
}
