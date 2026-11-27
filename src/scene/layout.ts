/** 3D сахнаның геометриялық тұрақтылары. Үстел беті y = 0. */
export const BOARD = { w: 5.5, d: 2.7, h: 0.2 };
export const BOARD_TOP = BOARD.h;
export const PIT = { w: 0.48, d: 0.78, spacing: 0.57, rowZ: 0.86 };
export const KAZAN_GEOM = { w: 4.7, d: 0.36, z: 0.3 };
export const TABLE = { w: 6.6, d: 3.5, h: 2.1 };
export const FLOOR_Y = -TABLE.h;
export const SEAT_Z = 2.6;
export const STONE_R = 0.052;

/** Отаудың әлемдегі ортасы (global index 0..17). */
export function pitCenter(index: number): [number, number, number] {
  const local = index % 9;
  if (index < 9) return [(local - 4) * PIT.spacing, BOARD_TOP, PIT.rowZ];
  return [(4 - local) * PIT.spacing, BOARD_TOP, -PIT.rowZ];
}

export function kazanCenter(player: 0 | 1): [number, number, number] {
  return [0, BOARD_TOP, player === 0 ? KAZAN_GEOM.z : -KAZAN_GEOM.z];
}

// Детерминистік «кездейсоқ» ығысу — құмалақтар табиғи жатады
function jitter(n: number) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

/** Отау ішіндегі k-слоттың позициясы. */
export function pitSlot(index: number, k: number): [number, number, number] {
  const [cx, cy, cz] = pitCenter(index);
  const perLayer = 12;
  const layer = Math.floor(k / perLayer);
  const r = k % perLayer;
  const col = r % 3;
  const row = Math.floor(r / 3);
  const off = layer % 2 ? 0.05 : 0;
  const x = cx + (col - 1) * 0.125 + off + jitter(index * 31 + k) * 0.03;
  const z = cz + (row - 1.5) * 0.15 + off + jitter(index * 17 + k * 3) * 0.03;
  return [x, cy + STONE_R * 0.75 + layer * STONE_R * 1.25, z];
}

export function kazanSlot(player: 0 | 1, k: number): [number, number, number] {
  const [, cy, cz] = kazanCenter(player);
  const cols = 38;
  const rows = 3;
  const perLayer = cols * rows;
  const layer = Math.floor(k / perLayer);
  const r = k % perLayer;
  const col = Math.floor(r / rows);
  const row = r % rows;
  const off = layer % 2 ? 0.05 : 0;
  // 0-ойыншы қазаны сол жақтан, 1-ойыншынікі оң жақтан толады
  const dir = player === 0 ? 1 : -1;
  const x = dir * (-KAZAN_GEOM.w / 2 + 0.12 + col * 0.118 + off) + jitter(k * 7 + player) * 0.02;
  const z = cz + (row - 1) * 0.1 + jitter(k * 13 + player) * 0.02;
  return [x, cy + STONE_R * 0.75 + layer * STONE_R * 1.25, z];
}

export const CAMERA_PRESETS = {
  intro: { pos: [16, 11, 18] as const, target: [0, 0, 0] as const },
  overview: { pos: [8.5, 6.2, 10.5] as const, target: [0, 0.3, 0] as const },
  characters: { pos: [7.5, 2.4, 0.4] as const, target: [0, 0.9, 0] as const },
  approach: { pos: [2.5, 4.5, 5.5] as const, target: [0, 0.2, 0] as const },
  top: { pos: [0, 7.4, 2.4] as const, target: [0, 0, 0.15] as const },
  topFlip: { pos: [0, 7.4, -2.4] as const, target: [0, 0, -0.15] as const },
  p1: { pos: [0, 3.6, 5.6] as const, target: [0, 0, -0.2] as const },
  p2: { pos: [0, 3.6, -5.6] as const, target: [0, 0, 0.2] as const },
};

export type CameraMode = 'overview' | 'top' | 'p1' | 'p2';
