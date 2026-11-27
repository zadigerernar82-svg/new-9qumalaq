import { RoundedBox } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import { FLOOR_Y, TABLE } from './layout';
import { carpetTexture, plankTexture, tapestryTexture, woodTexture } from './textures';

/** Жайлы заманауи қазақы бөлме: кілем, терезе, сөре, домбыра, өсімдік, тұскиіз. */
export function Room({ onTableClick, quality }: { onTableClick: () => void; quality: 'low' | 'medium' | 'high' }) {
  const planks = useMemo(() => plankTexture(), []);
  const carpet = useMemo(() => carpetTexture(), []);
  const tapestry = useMemo(() => tapestryTexture(), []);
  const tableWood = useMemo(() => woodTexture('#8a5530', '#5a341a', 'table'), []);
  const W = 26;
  const D = 22;
  const H = 11;
  return (
    <group>
      {/* еден */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial map={planks} roughness={0.8} />
      </mesh>
      {/* кілем */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y + 0.01, 0]} receiveShadow>
        <planeGeometry args={[12, 8]} />
        <meshStandardMaterial map={carpet} roughness={0.95} />
      </mesh>
      {/* қабырғалар */}
      <mesh position={[0, FLOOR_Y + H / 2, -D / 2]} receiveShadow>
        <planeGeometry args={[W, H]} />
        <meshStandardMaterial color="#e9dcc3" roughness={0.95} />
      </mesh>
      <mesh position={[-W / 2, FLOOR_Y + H / 2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[D, H]} />
        <meshStandardMaterial color="#e3d3b6" roughness={0.95} />
      </mesh>
      <mesh position={[W / 2, FLOOR_Y + H / 2, 0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[D, H]} />
        <meshStandardMaterial color="#e3d3b6" roughness={0.95} />
      </mesh>
      {/* қабырға астындағы ағаш панель */}
      <mesh position={[0, FLOOR_Y + 0.6, -D / 2 + 0.02]}>
        <planeGeometry args={[W, 1.2]} />
        <meshStandardMaterial color="#7a4a2a" roughness={0.7} />
      </mesh>

      {/* терезе (сол қабырғада) — жылы күн сәулесі */}
      <group position={[-W / 2 + 0.05, FLOOR_Y + 5, -2]} rotation={[0, Math.PI / 2, 0]}>
        <mesh>
          <planeGeometry args={[6, 4.2]} />
          <meshBasicMaterial color="#ffe2a8" toneMapped={false} />
        </mesh>
        {[-1.5, 0, 1.5].map((x) => (
          <mesh key={x} position={[x * 1.33, 0, 0.03]}>
            <boxGeometry args={[0.12, 4.3, 0.08]} />
            <meshStandardMaterial color="#5e3a20" />
          </mesh>
        ))}
        <mesh position={[0, 0, 0.03]}>
          <boxGeometry args={[6.1, 0.12, 0.08]} />
          <meshStandardMaterial color="#5e3a20" />
        </mesh>
        <mesh position={[0, -2.2, 0.2]}>
          <boxGeometry args={[6.4, 0.15, 0.5]} />
          <meshStandardMaterial color="#5e3a20" />
        </mesh>
        {/* перде */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 3.4, 0.2, 0.15]}>
            <boxGeometry args={[0.9, 5, 0.12]} />
            <meshStandardMaterial color="#1f5b45" roughness={0.9} />
          </mesh>
        ))}
      </group>

      {/* тұскиіз (артқы қабырғада) */}
      <mesh position={[-3.5, FLOOR_Y + 5.2, -D / 2 + 0.05]}>
        <planeGeometry args={[3.2, 4.8]} />
        <meshStandardMaterial map={tapestry} roughness={0.95} />
      </mesh>

      {/* сөре + домбыра + кітаптар */}
      <group position={[4.5, FLOOR_Y, -D / 2 + 0.6]}>
        <RoundedBox args={[4, 0.12, 0.9]} radius={0.03} position={[0, 2.4, 0]} castShadow>
          <meshStandardMaterial color="#7a4a2a" />
        </RoundedBox>
        <RoundedBox args={[4, 0.12, 0.9]} radius={0.03} position={[0, 4.2, 0]} castShadow>
          <meshStandardMaterial color="#7a4a2a" />
        </RoundedBox>
        {['#1f5b45', '#b8433a', '#d8a63a', '#2d4d7a', '#f3ead8', '#8a4b2a'].map((c, i) => (
          <mesh key={c} position={[-1.6 + i * 0.28, 4.75, 0]} rotation={[0, 0, i === 5 ? 0.25 : 0]} castShadow>
            <boxGeometry args={[0.22, 0.95 - (i % 3) * 0.12, 0.65]} />
            <meshStandardMaterial color={c} roughness={0.8} />
          </mesh>
        ))}
        {/* кесе мен шәйнек */}
        <mesh position={[1.2, 2.66, 0]} castShadow>
          <sphereGeometry args={[0.3, 16, 12]} />
          <meshStandardMaterial color="#f3ead8" roughness={0.3} />
        </mesh>
        <mesh position={[0.6, 2.56, 0.1]} castShadow>
          <cylinderGeometry args={[0.13, 0.09, 0.2, 16]} />
          <meshStandardMaterial color="#1f5b45" roughness={0.3} />
        </mesh>
      </group>
      {/* домбыра қабырғада */}
      <group position={[1, FLOOR_Y + 5.3, -D / 2 + 0.12]} rotation={[0, 0, -0.5]}>
        <mesh scale={[1, 1.35, 0.35]} castShadow>
          <sphereGeometry args={[0.55, 20, 16]} />
          <meshStandardMaterial color="#a8642f" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.9, 0]} castShadow>
          <boxGeometry args={[0.16, 2.8, 0.1]} />
          <meshStandardMaterial color="#6e3e1c" />
        </mesh>
        <mesh position={[0, 0.1, 0.2]}>
          <circleGeometry args={[0.12, 16]} />
          <meshStandardMaterial color="#3b2110" />
        </mesh>
      </group>
      {/* өсімдік */}
      <group position={[-9.5, FLOOR_Y, -8]}>
        <mesh position={[0, 0.6, 0]} castShadow>
          <cylinderGeometry args={[0.6, 0.45, 1.2, 20]} />
          <meshStandardMaterial color="#c8553d" roughness={0.6} />
        </mesh>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={i} position={[Math.sin(i * 2.1) * 0.5, 1.8 + (i % 3) * 0.5, Math.cos(i * 2.1) * 0.5]} castShadow>
            <sphereGeometry args={[0.55, 12, 10]} />
            <meshStandardMaterial color={i % 2 ? '#3d7a4a' : '#2f6b3d'} roughness={0.8} />
          </mesh>
        ))}
      </group>
      {/* тұрғын шам */}
      <group position={[9, FLOOR_Y, -7.5]}>
        <mesh position={[0, 2.5, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 5, 8]} />
          <meshStandardMaterial color="#3b2110" />
        </mesh>
        <mesh position={[0, 5.2, 0]}>
          <cylinderGeometry args={[0.5, 0.8, 0.8, 20, 1, true]} />
          <meshStandardMaterial color="#f3dcae" emissive="#ffcc80" emissiveIntensity={0.6} side={THREE.DoubleSide} />
        </mesh>
        <pointLight position={[0, 5, 0]} intensity={quality === 'low' ? 0 : 12} distance={14} color="#ffc27a" />
      </group>
      {/* көрпеше/сырмақ отырғыштар */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 8, FLOOR_Y + 0.25, 4]} castShadow receiveShadow>
          <boxGeometry args={[2.2, 0.5, 1.2]} />
          <meshStandardMaterial color={s > 0 ? '#b8433a' : '#1f5b45'} roughness={0.9} />
        </mesh>
      ))}

      {/* үстел */}
      <group
        onClick={(e) => {
          e.stopPropagation();
          onTableClick();
        }}
      >
        <RoundedBox args={[TABLE.w, 0.16, TABLE.d]} radius={0.06} smoothness={3} position={[0, -0.08, 0]} castShadow receiveShadow>
          <meshStandardMaterial map={tableWood} roughness={0.5} />
        </RoundedBox>
        {[-1, 1].map((sx) =>
          [-1, 1].map((sz) => (
            <mesh key={`${sx}${sz}`} position={[sx * (TABLE.w / 2 - 0.35), (FLOOR_Y - 0.16) / 2, sz * (TABLE.d / 2 - 0.35)]} castShadow>
              <cylinderGeometry args={[0.13, 0.09, -FLOOR_Y - 0.16, 12]} />
              <meshStandardMaterial color="#5a341a" />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}
