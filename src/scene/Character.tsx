import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { CharacterDef } from '../game/characters';
import { FLOOR_Y, SEAT_Z, TABLE } from './layout';

export type Mood = 'idle' | 'thinking' | 'reach' | 'happy' | 'sad';

interface Props {
  def: CharacterDef;
  seat: 0 | 1;
  name: string;
  mood: Mood;
  /** Оң қол созылатын әлемдік нүкте (тарату кезінде). */
  reachTarget: THREE.Vector3 | null;
  lookTarget: THREE.Vector3;
  active: boolean;
  showLabel: boolean;
  bigLabel?: boolean;
  speed?: number;
  /** Позицияны қолмен беру (мысалы, жаттықтырушы). */
  position?: [number, number, number];
  rotationY?: number;
}

const L1 = 0.8; // иық → шынтақ
const L2 = 0.78; // шынтақ → білек
const SHOULDER_Y = 1.05;
const HIP_Y = -0.72;
const Y = new THREE.Vector3(0, 1, 0);

/** Екі буынды аналитикалық IK: иық, мақсат және полюс бойынша шынтақ нүктесі. */
function solveIK(shoulder: THREE.Vector3, target: THREE.Vector3, pole: THREE.Vector3, outElbow: THREE.Vector3, outHand: THREE.Vector3) {
  const dir = new THREE.Vector3().subVectors(target, shoulder);
  let d = dir.length();
  const maxD = L1 + L2 - 0.002;
  d = THREE.MathUtils.clamp(d, 0.25, maxD);
  dir.normalize();
  outHand.copy(shoulder).addScaledVector(dir, d);
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const perp = pole.clone().addScaledVector(dir, -pole.dot(dir));
  if (perp.lengthSq() < 1e-6) perp.set(0, -1, 0);
  perp.normalize();
  outElbow.copy(shoulder).addScaledVector(dir, a).addScaledVector(perp, h);
}

function placeLimb(mesh: THREE.Object3D | null, a: THREE.Vector3, b: THREE.Vector3) {
  if (!mesh) return;
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  const v = new THREE.Vector3().subVectors(b, a);
  const len = v.length();
  mesh.quaternion.setFromUnitVectors(Y, v.normalize());
  mesh.scale.set(1, Math.max(0.01, len / 0.6), 1);
}

function Hair({ def }: { def: CharacterDef }) {
  const m = <meshStandardMaterial color={def.hair} roughness={0.7} />;
  const cap = (
    <mesh position={[0, 0.08, -0.03]} scale={[1.07, 1.02, 1.08]} castShadow>
      <sphereGeometry args={[0.42, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
      {m}
    </mesh>
  );
  switch (def.hairStyle) {
    case 'short':
      return (
        <group>
          {cap}
          <mesh position={[0, 0.3, 0.2]} rotation={[0.5, 0, 0]} scale={[1, 0.45, 0.6]}>
            <sphereGeometry args={[0.3, 20, 14]} />
            {m}
          </mesh>
        </group>
      );
    case 'undercut':
      return (
        <group>
          <mesh position={[0, 0.06, -0.04]} scale={[1.03, 0.95, 1.04]}>
            <sphereGeometry args={[0.42, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshStandardMaterial color={def.hair} roughness={0.9} transparent opacity={0.85} />
          </mesh>
          <mesh position={[0.02, 0.36, 0.06]} rotation={[0.25, 0, -0.15]} scale={[1.1, 0.5, 1.15]} castShadow>
            <sphereGeometry args={[0.36, 24, 16]} />
            {m}
          </mesh>
          <mesh position={[0.1, 0.4, 0.3]} rotation={[0.9, 0, -0.4]} scale={[0.9, 0.35, 0.5]}>
            <sphereGeometry args={[0.22, 16, 12]} />
            {m}
          </mesh>
        </group>
      );
    case 'curly':
      return (
        <group>
          {cap}
          {Array.from({ length: 16 }, (_, i) => {
            const a = (i / 16) * Math.PI * 2;
            const r = i % 2 ? 0.3 : 0.2;
            return (
              <mesh key={i} position={[Math.cos(a) * r, 0.36 + (i % 3) * 0.03, Math.sin(a) * r - 0.02]} castShadow>
                <sphereGeometry args={[0.13, 12, 10]} />
                {m}
              </mesh>
            );
          })}
        </group>
      );
    case 'ponytail':
      return (
        <group>
          {cap}
          <mesh position={[0, 0.3, 0.22]} rotation={[0.6, 0, 0]} scale={[1.05, 0.35, 0.55]}>
            <sphereGeometry args={[0.3, 20, 14]} />
            {m}
          </mesh>
          <mesh position={[0, 0.12, -0.46]} rotation={[0.5, 0, 0]}>
            <torusGeometry args={[0.06, 0.025, 8, 16]} />
            <meshStandardMaterial color={def.accent} />
          </mesh>
          <mesh position={[0, -0.18, -0.55]} rotation={[0.25, 0, 0]} castShadow>
            <capsuleGeometry args={[0.1, 0.55, 8, 12]} />
            {m}
          </mesh>
        </group>
      );
    case 'bob':
      return (
        <group>
          {cap}
          <mesh position={[0, -0.05, -0.04]} scale={[1.12, 0.9, 1.08]} castShadow>
            <sphereGeometry args={[0.42, 32, 24, Math.PI * 0.1, Math.PI * 1.8, Math.PI * 0.3, Math.PI * 0.35]} />
            <meshStandardMaterial color={def.hair} roughness={0.7} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.3, 0.24]} rotation={[0.7, 0, 0]} scale={[1.15, 0.3, 0.5]}>
            <sphereGeometry args={[0.3, 20, 14]} />
            {m}
          </mesh>
        </group>
      );
    case 'braid':
      return (
        <group>
          {cap}
          <mesh position={[0, 0.3, 0.22]} rotation={[0.6, 0, 0.2]} scale={[1.05, 0.33, 0.55]}>
            <sphereGeometry args={[0.3, 20, 14]} />
            {m}
          </mesh>
          {Array.from({ length: 6 }, (_, i) => (
            <mesh key={i} position={[0.0, -0.05 - i * 0.14, -0.45 + i * 0.02]} castShadow>
              <sphereGeometry args={[0.085 - i * 0.004, 12, 10]} />
              {m}
            </mesh>
          ))}
          <mesh position={[0, -0.9, -0.36]}>
            <sphereGeometry args={[0.05, 10, 8]} />
            <meshStandardMaterial color={def.accent} />
          </mesh>
        </group>
      );
  }
}

export function Character({
  def,
  seat,
  name,
  mood,
  reachTarget,
  lookTarget,
  active,
  showLabel,
  bigLabel,
  speed = 1,
  position,
  rotationY,
}: Props) {
  const root = useRef<THREE.Group>(null);
  const torso = useRef<THREE.Group>(null);
  const chest = useRef<THREE.Mesh>(null);
  const head = useRef<THREE.Group>(null);
  const lidL = useRef<THREE.Mesh>(null);
  const lidR = useRef<THREE.Mesh>(null);
  const browL = useRef<THREE.Mesh>(null);
  const browR = useRef<THREE.Mesh>(null);
  const mouth = useRef<THREE.Group>(null);
  const mouthOpen = useRef<THREE.Mesh>(null);
  const limbs = {
    rUpper: useRef<THREE.Mesh>(null),
    rFore: useRef<THREE.Mesh>(null),
    rHand: useRef<THREE.Mesh>(null),
    lUpper: useRef<THREE.Mesh>(null),
    lFore: useRef<THREE.Mesh>(null),
    lHand: useRef<THREE.Mesh>(null),
  };

  const sim = useMemo(
    () => ({
      lean: 0.12,
      yaw: 0,
      pitch: 0,
      rHand: new THREE.Vector3(),
      lHand: new THREE.Vector3(),
      init: false,
      nextBlink: 1 + Math.random() * 3,
      blink: 0,
      bounce: 0,
    }),
    [],
  );

  const pos: [number, number, number] = position ?? [0, 0, seat === 0 ? SEAT_Z : -SEAT_Z];
  const rotY = rotationY ?? (seat === 0 ? Math.PI : 0);

  useFrame(({ clock }, dtRaw) => {
    const dt = Math.min(0.05, dtRaw);
    const t = clock.elapsedTime;
    const r = root.current;
    const tor = torso.current;
    if (!r || !tor) return;
    const k = 1 - Math.exp(-dt * 8 * speed);

    // --- тыныс алу және денені еңкейту
    const leanTarget = { idle: 0.12, thinking: 0.2, reach: 0.4, happy: -0.06, sad: 0.26 }[mood];
    sim.lean += (leanTarget - sim.lean) * k;
    const breath = Math.sin(t * 1.7) * 0.012;
    sim.bounce = mood === 'happy' ? Math.abs(Math.sin(t * 6)) * 0.08 : sim.bounce * (1 - k);
    tor.rotation.x = sim.lean;
    tor.rotation.z = mood === 'happy' ? Math.sin(t * 3) * 0.06 : mood === 'thinking' ? 0.05 : 0;
    tor.position.y = HIP_Y + sim.bounce;
    if (chest.current) chest.current.scale.set(1 + breath, 1 + breath * 1.5, 1 + breath);

    // --- қол мақсаттары (әлемдік → торс жергілікті кеңістігі)
    r.updateMatrixWorld();
    const toTorso = (w: THREE.Vector3) => tor.worldToLocal(w.clone());
    const fromRoot = (x: number, y: number, z: number) => r.localToWorld(new THREE.Vector3(x, y, z));
    const tableEdgeLocalZ = SEAT_Z - TABLE.d / 2;

    let rT: THREE.Vector3;
    let lT: THREE.Vector3;
    switch (mood) {
      case 'reach':
        rT = reachTarget ? reachTarget.clone() : fromRoot(-0.3, 0.25, tableEdgeLocalZ + 0.6);
        lT = fromRoot(0.42, 0.07, tableEdgeLocalZ + 0.25);
        break;
      case 'thinking':
        rT = fromRoot(-0.12, 0.98, 0.42 + Math.sin(t * 0.8) * 0.02);
        lT = fromRoot(0.42, 0.07, tableEdgeLocalZ + 0.25);
        break;
      case 'happy':
        rT = fromRoot(-0.7, 1.95 + Math.sin(t * 6) * 0.08, 0.2);
        lT = fromRoot(0.7, 1.95 + Math.cos(t * 6) * 0.08, 0.2);
        break;
      case 'sad':
        rT = fromRoot(-0.22, 0.07, tableEdgeLocalZ + 0.15);
        lT = fromRoot(0.22, 0.07, tableEdgeLocalZ + 0.15);
        break;
      default:
        rT = fromRoot(-0.4 + Math.sin(t * 0.6) * 0.02, 0.07, tableEdgeLocalZ + 0.28);
        lT = fromRoot(0.4, 0.07, tableEdgeLocalZ + 0.28 + Math.cos(t * 0.5) * 0.02);
    }
    // қол үстел мен тақтадан өтіп кетпесін
    for (const v of [rT, lT]) {
      if (Math.abs(v.x) < TABLE.w / 2 && Math.abs(v.z) < TABLE.d / 2 && v.y < 0.07) v.y = 0.07;
    }
    if (!sim.init) {
      sim.rHand.copy(rT);
      sim.lHand.copy(lT);
      sim.init = true;
    }
    const hk = 1 - Math.exp(-dt * (mood === 'reach' ? 14 : 7) * speed);
    sim.rHand.lerp(rT, hk);
    sim.lHand.lerp(lT, hk);

    const elbow = new THREE.Vector3();
    const hand = new THREE.Vector3();
    for (const side of [-1, 1] as const) {
      const shoulder = new THREE.Vector3(side * 0.5, SHOULDER_Y, 0.02);
      const target = toTorso(side < 0 ? sim.rHand : sim.lHand);
      const pole = new THREE.Vector3(side * 1, -1, -0.7);
      solveIK(shoulder, target, pole, elbow, hand);
      const set = side < 0 ? [limbs.rUpper, limbs.rFore, limbs.rHand] : [limbs.lUpper, limbs.lFore, limbs.lHand];
      placeLimb(set[0].current, shoulder, elbow);
      placeLimb(set[1].current, elbow, hand);
      set[2].current?.position.copy(hand);
    }

    // --- бас: мақсатқа қарау
    const h = head.current;
    if (h) {
      const local = toTorso(lookTarget);
      const dx = local.x - h.position.x;
      const dy = local.y - h.position.y;
      const dz = local.z - h.position.z;
      let yaw = THREE.MathUtils.clamp(Math.atan2(dx, dz), -0.85, 0.85);
      let pitch = THREE.MathUtils.clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.45, 0.6);
      if (mood === 'sad') pitch += 0.3;
      if (mood === 'thinking') {
        yaw += Math.sin(t * 0.7) * 0.15;
        pitch -= 0.08;
      }
      if (mood === 'happy') pitch -= 0.2;
      sim.yaw += (yaw - sim.yaw) * k * 0.7;
      sim.pitch += (pitch - sim.pitch) * k * 0.7;
      h.rotation.set(sim.pitch - sim.lean * 0.6, sim.yaw, mood === 'thinking' ? 0.12 : 0, 'YXZ');
    }

    // --- көз жыпылықтату
    if (t > sim.nextBlink) {
      sim.blink = 1;
      sim.nextBlink = t + 2.2 + Math.random() * 3.2;
    }
    sim.blink = Math.max(0, sim.blink - dt * 7);
    const closed = mood === 'happy' ? 0.55 : 0;
    const lid = Math.max(closed, sim.blink > 0.5 ? 1 : sim.blink * 2);
    for (const l of [lidL.current, lidR.current]) if (l) l.scale.y = 0.05 + lid * 0.95;

    // --- қас пен ауыз (мимика)
    const browUp = { idle: 0, thinking: 0.04, reach: 0.02, happy: 0.05, sad: 0.0 }[mood];
    if (browL.current) {
      browL.current.position.y = 0.19 + browUp + (mood === 'thinking' ? 0.03 : 0);
      browL.current.rotation.z = mood === 'sad' ? -0.35 : mood === 'thinking' ? 0.2 : 0.05;
    }
    if (browR.current) {
      browR.current.position.y = 0.19 + browUp;
      browR.current.rotation.z = mood === 'sad' ? 0.35 : -0.05;
    }
    if (mouth.current) {
      const smile = mood === 'sad' ? -1 : 1;
      mouth.current.rotation.z = smile > 0 ? Math.PI : 0;
      mouth.current.position.y = smile > 0 ? -0.15 : -0.2;
      const s = mood === 'thinking' ? 0.55 : mood === 'reach' ? 0.85 : 1;
      mouth.current.scale.set(s, s, 1);
      mouth.current.visible = mood !== 'happy';
    }
    if (mouthOpen.current) mouthOpen.current.visible = mood === 'happy';
  });

  const skin = <meshStandardMaterial color={def.skin} roughness={0.6} />;
  const topMat = <meshStandardMaterial color={def.top} roughness={0.75} />;
  const pants = '#2b2f3a';

  return (
    <group ref={root} position={pos} rotation={[0, rotY, 0]}>
      {/* орындық */}
      <group position={[0, 0, -0.25]}>
        <mesh position={[0, -0.86, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.3, 0.14, 1.1]} />
          <meshStandardMaterial color="#6d4426" roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.6, -0.48]}>
          <boxGeometry args={[1.3, 0.4, 0.06]} />
          <meshStandardMaterial color="#1f5b45" roughness={0.8} />
        </mesh>
        {[-0.55, 0.55].map((x) =>
          [-0.45, 0.45].map((z) => (
            <mesh key={`${x}${z}`} position={[x, (FLOOR_Y - 0.86) / 2, z]} castShadow>
              <cylinderGeometry args={[0.05, 0.045, -FLOOR_Y - 0.86, 8]} />
              <meshStandardMaterial color="#5a3820" />
            </mesh>
          )),
        )}
        <mesh position={[0, 0.2, -0.5]} castShadow>
          <boxGeometry args={[1.25, 1.6, 0.08]} />
          <meshStandardMaterial color="#6d4426" roughness={0.6} />
        </mesh>
      </group>

      {/* аяқтар (отырған қалып) */}
      {[-0.22, 0.22].map((x) => (
        <group key={x}>
          <mesh position={[x, -0.72, 0.28]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <capsuleGeometry args={[0.16, 0.55, 6, 10]} />
            <meshStandardMaterial color={pants} roughness={0.8} />
          </mesh>
          <mesh position={[x, (FLOOR_Y - 0.72) / 2 - 0.05, 0.62]} castShadow>
            <capsuleGeometry args={[0.13, -FLOOR_Y - 0.95, 6, 10]} />
            <meshStandardMaterial color={pants} roughness={0.8} />
          </mesh>
          <mesh position={[x, FLOOR_Y + 0.07, 0.72]} castShadow>
            <boxGeometry args={[0.24, 0.14, 0.42]} />
            <meshStandardMaterial color="#f2efe8" roughness={0.5} />
          </mesh>
        </group>
      ))}

      <group ref={torso} position={[0, HIP_Y, 0]}>
        <mesh ref={chest} position={[0, 0.6, 0]} castShadow>
          <capsuleGeometry args={[0.42, 0.55, 8, 20]} />
          {topMat}
        </mesh>
        {/* ұлттық элемент */}
        {def.ethno === 'vest' && (
          <group position={[0, 0.62, 0]}>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.2, 0, 0.05]} rotation={[0, s * 0.35, 0]} scale={[0.62, 1, 1.02]}>
                <capsuleGeometry args={[0.43, 0.5, 6, 16]} />
                <meshStandardMaterial color={def.accent} roughness={0.7} />
              </mesh>
            ))}
            {[-1, 1].map((s) => (
              <mesh key={`t${s}`} position={[s * 0.1, 0.05, 0.44]} rotation={[0, 0, s * 0.08]}>
                <boxGeometry args={[0.035, 0.85, 0.02]} />
                <meshStandardMaterial color="#e2b04a" metalness={0.6} roughness={0.3} />
              </mesh>
            ))}
          </group>
        )}
        {(def.ethno === 'collar' || def.ethno === 'earrings') && (
          <mesh position={[0, 1.2, 0.02]} rotation={[Math.PI / 2 - 0.15, 0, 0]}>
            <torusGeometry args={[0.24, 0.05, 10, 28]} />
            <meshStandardMaterial color={def.accent} metalness={0.3} roughness={0.5} />
          </mesh>
        )}
        {/* мойын */}
        <mesh position={[0, 1.33, 0.02]}>
          <cylinderGeometry args={[0.12, 0.14, 0.22, 12]} />
          {skin}
        </mesh>
        {/* қолдар (IK) */}
        {[limbs.rUpper, limbs.lUpper].map((ref, i) => (
          <mesh key={`u${i}`} ref={ref} castShadow>
            <capsuleGeometry args={[0.12, 0.6, 6, 12]} />
            {topMat}
          </mesh>
        ))}
        {[limbs.rFore, limbs.lFore].map((ref, i) => (
          <mesh key={`f${i}`} ref={ref} castShadow>
            <capsuleGeometry args={[0.095, 0.6, 6, 12]} />
            {skin}
          </mesh>
        ))}
        {[limbs.rHand, limbs.lHand].map((ref, i) => (
          <mesh key={`h${i}`} ref={ref} castShadow scale={[1, 0.8, 1.2]}>
            <sphereGeometry args={[0.115, 14, 12]} />
            {skin}
          </mesh>
        ))}

        {/* бас */}
        <group ref={head} position={[0, 1.78, 0.02]}>
          <mesh castShadow scale={[1, 1.04, 0.96]}>
            <sphereGeometry args={[0.42, 32, 24]} />
            {skin}
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={`ear${s}`} position={[s * 0.41, -0.02, -0.02]} scale={[0.6, 1, 0.8]}>
              <sphereGeometry args={[0.09, 12, 10]} />
              {skin}
            </mesh>
          ))}
          {def.ethno === 'earrings' &&
            [-1, 1].map((s) => (
              <mesh key={`er${s}`} position={[s * 0.43, -0.14, 0]}>
                <sphereGeometry args={[0.035, 10, 8]} />
                <meshStandardMaterial color="#ffcc4d" metalness={0.9} roughness={0.2} />
              </mesh>
            ))}
          {/* көздер */}
          {[-1, 1].map((s) => (
            <group key={`eye${s}`} position={[s * 0.15, 0.04, 0.35]}>
              <mesh scale={[1, 1.15, 0.55]}>
                <sphereGeometry args={[0.085, 16, 12]} />
                <meshStandardMaterial color="#ffffff" roughness={0.3} />
              </mesh>
              <mesh position={[0, -0.005, 0.04]} scale={[1, 1.1, 0.5]}>
                <sphereGeometry args={[0.052, 14, 10]} />
                <meshStandardMaterial color={def.eyes} roughness={0.2} />
              </mesh>
              <mesh position={[0.015, 0.02, 0.07]}>
                <sphereGeometry args={[0.014, 8, 6]} />
                <meshBasicMaterial color="#ffffff" />
              </mesh>
              <mesh ref={s < 0 ? lidL : lidR} position={[0, 0.05, 0.012]} scale={[1, 0.05, 0.62]}>
                <sphereGeometry args={[0.093, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
                {skin}
              </mesh>
            </group>
          ))}
          <mesh ref={browL} position={[-0.15, 0.19, 0.38]}>
            <boxGeometry args={[0.13, 0.028, 0.03]} />
            <meshStandardMaterial color={def.hair} />
          </mesh>
          <mesh ref={browR} position={[0.15, 0.19, 0.38]}>
            <boxGeometry args={[0.13, 0.028, 0.03]} />
            <meshStandardMaterial color={def.hair} />
          </mesh>
          {/* мұрын */}
          <mesh position={[0, -0.04, 0.41]} scale={[1, 1.1, 0.9]}>
            <sphereGeometry args={[0.042, 12, 10]} />
            <meshStandardMaterial color={def.skin} roughness={0.5} />
          </mesh>
          {/* ұрт қызғылттығы */}
          {[-1, 1].map((s) => (
            <mesh key={`ch${s}`} position={[s * 0.24, -0.09, 0.32]} rotation={[0, s * 0.6, 0]}>
              <circleGeometry args={[0.055, 16]} />
              <meshBasicMaterial color="#ff8c7a" transparent opacity={0.35} />
            </mesh>
          ))}
          <group ref={mouth} position={[0, -0.15, 0.385]}>
            <mesh>
              <torusGeometry args={[0.075, 0.014, 8, 20, Math.PI]} />
              <meshStandardMaterial color="#8a3a32" />
            </mesh>
          </group>
          <mesh ref={mouthOpen} position={[0, -0.17, 0.375]} scale={[1, 0.75, 0.4]} visible={false}>
            <sphereGeometry args={[0.075, 14, 10]} />
            <meshStandardMaterial color="#6e2a24" />
          </mesh>
          <Hair def={def} />
          {def.ethno === 'takiya' && (
            <group position={[0, 0.34, -0.02]} rotation={[-0.15, 0, 0]}>
              <mesh>
                <cylinderGeometry args={[0.3, 0.36, 0.16, 24]} />
                <meshStandardMaterial color={def.accent} roughness={0.6} />
              </mesh>
              <mesh position={[0, 0.0, 0]}>
                <cylinderGeometry args={[0.365, 0.365, 0.04, 24]} />
                <meshStandardMaterial color="#1f5b45" />
              </mesh>
            </group>
          )}
        </group>
      </group>

      {showLabel && (
        <Html position={[0, 1.95, 0]} center distanceFactor={bigLabel ? 9 : 12} zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
          <div className={`char-label${active ? ' active' : ''}${bigLabel ? ' big' : ''}`}>{name}</div>
        </Html>
      )}
    </group>
  );
}
