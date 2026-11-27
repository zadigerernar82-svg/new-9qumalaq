import { Canvas } from '@react-three/fiber';
import { Suspense, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { getCharacter } from '../game/characters';
import type { BoardView } from '../game/types';
import { Board } from './Board';
import { CameraRig } from './CameraRig';
import { Character, type Mood } from './Character';
import { BOARD_TOP, pitCenter, SEAT_Z, type CameraMode } from './layout';
import { Room } from './Room';
import { Stones } from './Stones';

export interface Scene3DProps {
  view: BoardView;
  cameraMode: CameraMode;
  setCameraMode: (m: CameraMode) => void;
  intro: boolean;
  onIntroDone: () => void;
  resetTick: number;
  onPitClick: (index: number) => void;
  quality: 'low' | 'medium' | 'high';
  reduced: boolean;
  speed: number;
  flipTop: boolean;
  t: (k: 'game.kazan' | 'game.tuzdyk') => string;
}

function SceneContent(props: Scene3DProps) {
  const { view, cameraMode, setCameraMode, intro, onIntroDone, quality, reduced, speed } = props;
  const [phase, setPhase] = useState<'room' | 'characters' | 'names' | 'approach' | 'done'>('room');
  const boardFocused = !intro && cameraMode !== 'overview';
  const focus = () => {
    if (!intro && cameraMode === 'overview') setCameraMode('top');
  };

  // Кейіпкерлердің көңіл-күйі нақты ойын оқиғаларынан шығады
  const ev = view.currentEvent;
  const mover = view.animating && view.lastMove ? view.lastMove.player : null;
  const handAnchor = useRef<number>(0);
  if (ev?.type === 'pickup') handAnchor.current = ev.from;
  else if (ev?.type === 'sow' || ev?.type === 'toTuzdyk') handAnchor.current = ev.to;
  const reachTarget = useMemo(() => {
    const [x, , z] = pitCenter(handAnchor.current);
    return new THREE.Vector3(x, BOARD_TOP + 0.3, z);
  }, [handAnchor.current]); // eslint-disable-line react-hooks/exhaustive-deps

  const result = view.state.result;
  const moodOf = (seat: 0 | 1): Mood => {
    if (result && !view.animating) {
      if (result.winner === null) return 'idle';
      return result.winner === seat ? 'happy' : 'sad';
    }
    if (mover === seat && ev && (ev.type === 'pickup' || ev.type === 'sow' || ev.type === 'toTuzdyk')) return 'reach';
    if (view.thinkingSeat === seat) return 'thinking';
    return 'idle';
  };

  const headOf = (seat: 0 | 1) => new THREE.Vector3(0, 1.1, seat === 0 ? SEAT_Z : -SEAT_Z);
  const lookOf = (seat: 0 | 1) => {
    const other: 0 | 1 = seat === 0 ? 1 : 0;
    if (view.animating) return reachTarget;
    if (result) return headOf(other);
    if (view.state.currentPlayer === seat) return new THREE.Vector3(0, BOARD_TOP, seat === 0 ? 0.6 : -0.6);
    return Math.floor(performance.now() / 4000) % 2 ? headOf(other) : new THREE.Vector3(0, BOARD_TOP, 0);
  };

  const shadows = quality !== 'low';
  return (
    <>
      <color attach="background" args={['#2a1c12']} />
      <fog attach="fog" args={['#2a1c12', 22, 40]} />
      <hemisphereLight args={['#fff1d6', '#4a2e1a', 0.75]} />
      <ambientLight intensity={0.25} />
      <directionalLight
        position={[-12, 9, -2]}
        intensity={2.4}
        color="#ffd9a0"
        castShadow={shadows}
        shadow-mapSize={quality === 'high' ? [2048, 2048] : [1024, 1024]}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0005}
      />
      <spotLight position={[0, 9, 0]} angle={0.5} penumbra={0.8} intensity={30} color="#fff0d8" castShadow={quality === 'high'} />
      <Room onTableClick={focus} quality={quality} />
      <Board view={view} onPitClick={props.onPitClick} onBoardClick={focus} boardFocused={boardFocused} t={props.t} />
      <Stones model={view.model} version={view.modelVersion} currentEvent={view.currentEvent} speed={speed} instant={reduced} />
      {([0, 1] as const).map((seat) => (
        <Character
          key={seat}
          seat={seat}
          def={getCharacter(view.players[seat].avatar)}
          name={view.players[seat].name}
          mood={moodOf(seat)}
          reachTarget={mover === seat ? reachTarget : null}
          lookTarget={lookOf(seat)}
          active={!result && view.state.currentPlayer === seat}
          showLabel={
            intro
              ? phase === 'names' || phase === 'approach'
              : // тақта режимінде камераға жақын кейіпкердің есімі тақтаны жаппасын (есім HUD-та бар)
                cameraMode === 'overview' || seat !== (cameraMode === 'p2' || (cameraMode === 'top' && props.flipTop) ? 1 : 0)
          }
          bigLabel={intro && phase === 'names'}
          speed={speed}
        />
      ))}
      <CameraRig
        mode={cameraMode}
        intro={intro}
        reduced={reduced}
        resetTick={props.resetTick}
        flipTop={props.flipTop}
        onIntroPhase={(p) => {
          setPhase(p);
          if (p === 'done') onIntroDone();
        }}
      />
    </>
  );
}

export default function Scene3D(props: Scene3DProps) {
  const dpr: [number, number] = props.quality === 'high' ? [1, 2] : props.quality === 'medium' ? [1, 1.5] : [0.75, 1];
  return (
    <Canvas
      shadows={props.quality !== 'low'}
      dpr={dpr}
      camera={{ fov: 45, position: [16, 11, 18], near: 0.1, far: 80 }}
      gl={{ antialias: props.quality !== 'low', powerPreference: 'high-performance' }}
      data-testid="scene3d"
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
    >
      <Suspense fallback={null}>
        <SceneContent {...props} />
      </Suspense>
    </Canvas>
  );
}
