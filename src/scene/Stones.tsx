import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TOTAL_STONES, type GameEvent } from '../engine/rules';
import { HAND, KAZAN, type StoneModel } from '../game/stoneModel';
import { kazanSlot, pitCenter, pitSlot, STONE_R } from './layout';

interface Props {
  model: StoneModel;
  version: number;
  currentEvent: GameEvent | null;
  speed: number;
  instant: boolean;
}

/**
 * 162 құмалақ бір InstancedMesh арқылы салынады. Әр құмалақ өз орнына
 * доға бойымен ұшып барады — тарату реті нақты көрінеді.
 */
export function Stones({ model, version, currentEvent, speed, instant }: Props) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const anim = useMemo(
    () => ({
      start: new Float32Array(TOTAL_STONES * 3),
      cur: new Float32Array(TOTAL_STONES * 3),
      target: new Float32Array(TOTAL_STONES * 3),
      t0: new Float32Array(TOTAL_STONES).fill(-10),
      init: false,
      handAnchor: 0,
    }),
    [],
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const clock = useRef(0);

  if (currentEvent) {
    if (currentEvent.type === 'pickup') anim.handAnchor = currentEvent.from;
    else if (currentEvent.type === 'sow' || currentEvent.type === 'toTuzdyk') anim.handAnchor = currentEvent.to;
  }

  useLayoutEffect(() => {
    const ranks = model.ranks();
    const handCount = model.counts()[HAND];
    for (let i = 0; i < TOTAL_STONES; i++) {
      const loc = model.loc[i];
      let p: [number, number, number];
      if (loc < 18) p = pitSlot(loc, ranks[i]);
      else if (loc === KAZAN[0]) p = kazanSlot(0, ranks[i]);
      else if (loc === KAZAN[1]) p = kazanSlot(1, ranks[i]);
      else {
        // «қолдағы» құмалақтар келесі отаудың үстінде шоғырланады
        const [cx, cy, cz] = pitCenter(anim.handAnchor);
        const a = (ranks[i] / Math.max(1, handCount)) * Math.PI * 2;
        const rr = 0.05 + 0.012 * Math.min(handCount, 12);
        p = [cx + Math.cos(a) * rr, cy + 0.55 + (ranks[i] % 3) * 0.04, cz + Math.sin(a) * rr];
      }
      const j = i * 3;
      const changed =
        Math.abs(anim.target[j] - p[0]) + Math.abs(anim.target[j + 1] - p[1]) + Math.abs(anim.target[j + 2] - p[2]) > 1e-4;
      if (!anim.init || instant) {
        anim.cur.set(p, j);
        anim.start.set(p, j);
        anim.t0[i] = -10;
      } else if (changed) {
        anim.start[j] = anim.cur[j];
        anim.start[j + 1] = anim.cur[j + 1];
        anim.start[j + 2] = anim.cur[j + 2];
        anim.t0[i] = clock.current;
      }
      anim.target.set(p, j);
    }
    anim.init = true;
  }, [version, model, anim, instant]);

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = new THREE.Color();
    for (let i = 0; i < TOTAL_STONES; i++) {
      const v = Math.sin(i * 91.7) * 0.5 + 0.5;
      c.setHSL(0.09 + v * 0.03, 0.25 + v * 0.15, 0.78 + v * 0.1);
      m.setColorAt(i, c);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);

  useFrame((_, dt) => {
    clock.current += dt;
    const m = mesh.current;
    if (!m) return;
    const dur = 0.24 / Math.max(0.25, speed);
    for (let i = 0; i < TOTAL_STONES; i++) {
      const j = i * 3;
      const u = Math.min(1, (clock.current - anim.t0[i]) / dur);
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const sx = anim.start[j], sy = anim.start[j + 1], sz = anim.start[j + 2];
      const tx = anim.target[j], ty = anim.target[j + 1], tz = anim.target[j + 2];
      const dist = Math.hypot(tx - sx, tz - sz);
      const arc = u < 1 ? Math.min(0.7, 0.15 + dist * 0.25) * 4 * u * (1 - u) : 0;
      const x = sx + (tx - sx) * e;
      const y = sy + (ty - sy) * e + arc;
      const z = sz + (tz - sz) * e;
      anim.cur[j] = x;
      anim.cur[j + 1] = y;
      anim.cur[j + 2] = z;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, i * 1.3, 0);
      dummy.scale.set(1, 0.72, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, TOTAL_STONES]} castShadow receiveShadow frustumCulled={false}>
      <sphereGeometry args={[STONE_R, 12, 10]} />
      <meshStandardMaterial roughness={0.45} metalness={0.02} />
    </instancedMesh>
  );
}
