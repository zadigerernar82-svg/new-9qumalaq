import { Html, QuadraticBezierLine, RoundedBox } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PIT_NAMES_KK } from '../engine/rules';
import type { BoardView } from '../game/types';
import { BOARD, BOARD_TOP, KAZAN_GEOM, PIT, pitCenter } from './layout';
import { ornamentStrip, woodTexture } from './textures';

interface Props {
  view: BoardView;
  onPitClick: (index: number) => void;
  onBoardClick: () => void;
  boardFocused: boolean;
  t: (k: 'game.kazan' | 'game.tuzdyk') => string;
  /** HTML белгілері (сандар). Фондық мәзір сахнасында өшіріледі. */
  labels?: boolean;
}

function PitMesh({
  index,
  legal,
  highlight,
  hint,
  tuzdykOwner,
  onClick,
}: {
  index: number;
  legal: boolean;
  highlight: boolean;
  hint: boolean;
  tuzdykOwner: number;
  onClick: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const [x, , z] = pitCenter(index);
  useFrame(({ clock }) => {
    if (!mat.current) return;
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 4);
    let e = 0;
    let col = '#ffd27a';
    if (hint) {
      e = 0.5 + pulse * 0.6;
      col = '#ffcc33';
    } else if (highlight) {
      e = 0.35 + pulse * 0.55;
      col = '#7dffc4';
    } else if (legal) {
      e = 0.22;
      col = '#ffd27a';
    }
    mat.current.emissive.set(col);
    mat.current.emissiveIntensity = e;
  });
  return (
    <group position={[x, BOARD_TOP, z]}>
      <mesh
        position={[0, 0.002, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        onClick={onClick}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = legal ? 'pointer' : 'default';
        }}
        onPointerOut={() => (document.body.style.cursor = 'default')}
        name={`pit-${index}`}
      >
        <planeGeometry args={[PIT.w, PIT.d]} />
        <meshStandardMaterial ref={mat} color="#4a2a14" roughness={0.9} />
      </mesh>
      {/* жиек */}
      <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.235, 0.255, 40, 1]} />
        <meshStandardMaterial color="#c9973f" metalness={0.6} roughness={0.35} transparent opacity={0} />
      </mesh>
      {tuzdykOwner >= 0 && (
        <group>
          <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.2, 0.025, 12, 40]} />
            <meshStandardMaterial color="#ffc94a" emissive="#ffb000" emissiveIntensity={0.6} metalness={0.8} roughness={0.25} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, (s * Math.PI) / 4]}>
              <boxGeometry args={[0.32, 0.03, 0.02]} />
              <meshStandardMaterial color="#ffc94a" emissive="#ffb000" emissiveIntensity={0.6} metalness={0.8} roughness={0.25} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

export function Board({ view, onPitClick, onBoardClick, boardFocused, t, labels = true }: Props) {
  const wood = useMemo(() => woodTexture('#a8703f', '#6a3f1e', 'board'), []);
  const strip = useMemo(() => ornamentStrip(), []);
  const counts = useMemo(() => view.model.counts(), [view.model, view.modelVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const legal = new Set(view.legal);
  const hl = new Set(view.highlight ?? []);
  const last = view.lastMove;
  const lastFrom = last ? last.player * 9 + last.pit : -1;

  const click = (i: number) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!boardFocused) onBoardClick();
    else onPitClick(i);
  };

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        if (!boardFocused) onBoardClick();
      }}
    >
      <RoundedBox args={[BOARD.w, BOARD.h, BOARD.d]} radius={0.06} smoothness={4} position={[0, BOARD.h / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial map={wood} roughness={0.55} />
      </RoundedBox>
      {/* оюлы жиектер */}
      {[1, -1].map((s) => (
        <mesh key={s} position={[0, BOARD.h / 2, s * (BOARD.d / 2 + 0.001)]} rotation={[0, s > 0 ? 0 : Math.PI, 0]}>
          <planeGeometry args={[BOARD.w - 0.15, 0.12]} />
          <meshStandardMaterial map={strip} roughness={0.6} />
        </mesh>
      ))}
      {/* қазандар */}
      {[0, 1].map((p) => (
        <group key={p} position={[0, BOARD_TOP + 0.002, p === 0 ? KAZAN_GEOM.z : -KAZAN_GEOM.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[KAZAN_GEOM.w, KAZAN_GEOM.d]} />
            <meshStandardMaterial
              color={view.highlightKazans?.includes(p) ? '#2f7a5c' : '#3b2110'}
              emissive={view.highlightKazans?.includes(p) ? '#4dffb0' : '#000'}
              emissiveIntensity={view.highlightKazans?.includes(p) ? 0.25 : 0}
              roughness={0.9}
            />
          </mesh>
          {labels && <Html
            position={[p === 0 ? KAZAN_GEOM.w / 2 + 0.28 : -KAZAN_GEOM.w / 2 - 0.28, 0.05, 0]}
            center
            distanceFactor={7}
            style={{ pointerEvents: 'none' }}
            zIndexRange={[20, 0]}
          >
            <div className={`kazan-label p${p}`} data-testid={`kazan3d-${p}`}>
              <small>{t('game.kazan')}</small>
              <b>{counts[18 + p]}</b>
            </div>
          </Html>}
        </group>
      ))}
      {Array.from({ length: 18 }, (_, i) => {
        const tuzOwner = view.state.tuzdyk[0] === i ? 0 : view.state.tuzdyk[1] === i ? 1 : -1;
        const [x, , z] = pitCenter(i);
        const labelZ = i < 9 ? z + PIT.d / 2 + 0.17 : z - PIT.d / 2 - 0.17;
        return (
          <group key={i}>
            <PitMesh
              index={i}
              legal={legal.has(i)}
              highlight={hl.has(i)}
              hint={view.hint === i}
              tuzdykOwner={tuzOwner}
              onClick={click(i)}
            />
            {labels && <Html position={[x, BOARD_TOP + 0.02, labelZ]} center distanceFactor={7} style={{ pointerEvents: 'none' }} zIndexRange={[20, 0]}>
              <div
                className={`pit-label${legal.has(i) ? ' legal' : ''}${tuzOwner >= 0 ? ' tuz' : ''}${i === lastFrom ? ' from' : ''}`}
                title={PIT_NAMES_KK[i % 9]}
              >
                <b>{tuzOwner >= 0 ? '✦' : counts[i]}</b>
                <small>{(i % 9) + 1}</small>
              </div>
            </Html>}
          </group>
        );
      })}
      {last && view.lastMove && !view.animating && (
        <LastMoveArrow from={lastFrom} to={last.lastIndex} />
      )}
    </group>
  );
}

function LastMoveArrow({ from, to }: { from: number; to: number }) {
  const a = pitCenter(from);
  const b = pitCenter(to);
  const mid: [number, number, number] = [(a[0] + b[0]) / 2, BOARD_TOP + 0.9, (a[2] + b[2]) / 2];
  const dir = new THREE.Vector3(b[0] - mid[0], 0, b[2] - mid[2]).normalize();
  return (
    <group>
      <QuadraticBezierLine
        start={[a[0], BOARD_TOP + 0.25, a[2]]}
        end={[b[0], BOARD_TOP + 0.25, b[2]]}
        mid={mid}
        color="#ffd36b"
        lineWidth={2.5}
        dashed
        dashSize={0.12}
        gapSize={0.06}
        transparent
        opacity={0.85}
      />
      <mesh position={[b[0], BOARD_TOP + 0.3, b[2]]} rotation={[Math.PI, Math.atan2(dir.x, dir.z), 0]}>
        <coneGeometry args={[0.07, 0.16, 12]} />
        <meshStandardMaterial color="#ffd36b" emissive="#ffb000" emissiveIntensity={0.5} />
      </mesh>
    </group>
  );
}
