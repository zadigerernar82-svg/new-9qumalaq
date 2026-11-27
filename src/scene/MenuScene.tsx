import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense, useMemo } from 'react';
import * as THREE from 'three';
import { createInitialState } from '../engine/rules';
import { getCharacter } from '../game/characters';
import { StoneModel } from '../game/stoneModel';
import type { BoardView } from '../game/types';
import { Board } from './Board';
import { Character } from './Character';
import { BOARD_TOP, SEAT_Z } from './layout';
import { Room } from './Room';
import { Stones } from './Stones';

/** Басты мәзірдің фондағы анимациялық ойын әлемі (баяу айналатын камера). */
export default function MenuScene({ quality }: { quality: 'low' | 'medium' | 'high' }) {
  const view = useMemo<BoardView>(() => {
    const s = createInitialState();
    return {
      state: s,
      model: StoneModel.fromCounts(s.pits, s.kazans),
      modelVersion: 0,
      currentEvent: null,
      animating: false,
      players: [
        { name: '', avatar: 'arman' },
        { name: '', avatar: 'dana' },
      ],
      legal: [],
      lastMove: null,
    };
  }, []);
  const look0 = useMemo(() => new THREE.Vector3(0, 1.1, -SEAT_Z), []);
  const look1 = useMemo(() => new THREE.Vector3(0, BOARD_TOP, 0), []);
  return (
    <Canvas shadows={quality !== 'low'} dpr={[1, quality === 'high' ? 1.75 : 1.25]} camera={{ fov: 42, position: [10, 6, 11] }}>
      <Suspense fallback={null}>
        <color attach="background" args={['#24170f']} />
        <fog attach="fog" args={['#24170f', 20, 38]} />
        <hemisphereLight args={['#fff1d6', '#4a2e1a', 0.8]} />
        <directionalLight position={[-12, 9, -2]} intensity={2.4} color="#ffd9a0" castShadow={quality !== 'low'} shadow-mapSize={[1024, 1024]} />
        <Room onTableClick={() => undefined} quality={quality} />
        <Board view={view} onPitClick={() => undefined} onBoardClick={() => undefined} boardFocused={false} t={() => ''} labels={false} />
        <Stones model={view.model} version={0} currentEvent={null} speed={1} instant />
        <Character seat={0} def={getCharacter('arman')} name="" mood="idle" reachTarget={null} lookTarget={look0} active={false} showLabel={false} />
        <Character seat={1} def={getCharacter('dana')} name="" mood="thinking" reachTarget={null} lookTarget={look1} active={false} showLabel={false} />
        <OrbitControls autoRotate autoRotateSpeed={0.5} enableZoom={false} enablePan={false} enableRotate={false} target={[0, 0.4, 0]} />
      </Suspense>
    </Canvas>
  );
}
