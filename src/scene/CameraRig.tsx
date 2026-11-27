import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { useEffect, useRef } from 'react';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CAMERA_PRESETS, type CameraMode } from './layout';

interface Props {
  mode: CameraMode;
  /** Кіріспе анимациясы ойнап жатыр ма */
  intro: boolean;
  onIntroPhase: (phase: 'room' | 'characters' | 'names' | 'approach' | 'done') => void;
  reduced: boolean;
  /** Камераны бастапқы қалпына келтіру сұранысы (санауыш). */
  resetTick: number;
  flipTop: boolean;
}

type V3 = readonly [number, number, number];

/**
 * Кинематографиялық камера. GSAP арқылы позиция мен target интерполяцияланады.
 * Тінтуір дөңгелегі / екі саусақпен масштабтау және айналдыру OrbitControls арқылы.
 */
export function CameraRig({ mode, intro, onIntroPhase, reduced, resetTick, flipTop }: Props) {
  const { camera } = useThree();
  const controls = useRef<OrbitControlsImpl>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const phaseCb = useRef(onIntroPhase);
  phaseCb.current = onIntroPhase;

  const goTo = (pos: V3, target: V3, duration: number, ease = 'power2.inOut') => {
    const c = controls.current;
    tl.current?.kill();
    if (!c) return;
    if (duration <= 0) {
      camera.position.set(...pos);
      c.target.set(...target);
      c.update();
      return;
    }
    const t = gsap.timeline();
    t.to(camera.position, { x: pos[0], y: pos[1], z: pos[2], duration, ease }, 0);
    t.to(c.target, { x: target[0], y: target[1], z: target[2], duration, ease, onUpdate: () => c.update() }, 0);
    tl.current = t;
  };

  // Кіріспе: бөлме → кейіпкерлер → есімдер → үстелге жақындау → тақта
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    if (!intro) return;
    if (reduced) {
      goTo(CAMERA_PRESETS.top.pos, CAMERA_PRESETS.top.target, 0);
      phaseCb.current('done');
      return;
    }
    camera.position.set(...CAMERA_PRESETS.intro.pos);
    c.target.set(...CAMERA_PRESETS.intro.target);
    c.update();
    const t = gsap.timeline({ onComplete: () => phaseCb.current('done') });
    const step = (p: { pos: V3; target: V3 }, d: number, phase: Parameters<typeof onIntroPhase>[0], ease = 'power2.inOut') => {
      t.call(() => phaseCb.current(phase));
      t.to(camera.position, { x: p.pos[0], y: p.pos[1], z: p.pos[2], duration: d, ease }, '>');
      t.to(c.target, { x: p.target[0], y: p.target[1], z: p.target[2], duration: d, ease, onUpdate: () => c.update() }, '<');
    };
    step(CAMERA_PRESETS.overview, 1.1, 'room');
    step(CAMERA_PRESETS.characters, 1.1, 'characters');
    t.call(() => phaseCb.current('names'));
    t.to({}, { duration: 0.7 });
    step(CAMERA_PRESETS.approach, 0.9, 'approach');
    step(CAMERA_PRESETS.top, 0.9, 'approach', 'power3.out');
    tl.current = t;
    return () => {
      t.kill();
    };
  }, [intro]); // eslint-disable-line react-hooks/exhaustive-deps

  // Режим ауысқанда. Кіріспе өткізіліп жіберілсе — бірден тақтаға.
  const prevIntro = useRef(intro);
  useEffect(() => {
    const skipped = prevIntro.current && !intro;
    prevIntro.current = intro;
    if (intro) return;
    const preset =
      mode === 'top' ? (flipTop ? CAMERA_PRESETS.topFlip : CAMERA_PRESETS.top) : CAMERA_PRESETS[mode];
    goTo(preset.pos, preset.target, reduced || skipped ? 0 : 1.1);
  }, [mode, intro, resetTick, flipTop]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => void tl.current?.kill(), []);

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.1}
      minDistance={3}
      maxDistance={22}
      maxPolarAngle={Math.PI * 0.47}
      onStart={() => tl.current?.kill()}
      enabled={!intro}
    />
  );
}
