import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameEvent, GameState } from '../engine/rules';
import { useSettings } from '../state/settings';
import { playSfx } from './sound';
import { StoneModel } from './stoneModel';

const BASE_MS: Record<GameEvent['type'], number> = {
  pickup: 320,
  sow: 170,
  toTuzdyk: 260,
  capture: 520,
  tuzdyk: 700,
  atsyrau: 800,
  gameOver: 200,
};

/**
 * Engine оқиғаларын уақыт бойынша ойнатады. Логика күйі (GameState) бірден
 * жаңарады, ал көрініс (StoneModel) оқиғалар бойынша біртіндеп өзгереді.
 */
export function usePlayback(initial: GameState) {
  const { settings } = useSettings();
  const modelRef = useRef<StoneModel>(StoneModel.fromCounts(initial.pits, initial.kazans));
  const [version, setVersion] = useState(0);
  const [animating, setAnimating] = useState(false);
  const [current, setCurrent] = useState<GameEvent | null>(null);
  const queue = useRef<GameEvent[]>([]);
  const target = useRef<GameState>(initial);
  const timer = useRef<number | null>(null);
  const speedRef = useRef(1);
  const instantRef = useRef(false);
  speedRef.current = settings.animSpeed;
  instantRef.current = settings.reducedMotion;

  const finish = useCallback(() => {
    modelRef.current.syncTo(target.current.pits, target.current.kazans);
    setCurrent(null);
    setAnimating(false);
    setVersion((v) => v + 1);
  }, []);

  const step = useCallback(() => {
    timer.current = null;
    const e = queue.current.shift();
    if (!e) {
      finish();
      return;
    }
    modelRef.current.apply(e);
    setCurrent(e);
    setVersion((v) => v + 1);
    if (e.type === 'sow') playSfx('stone');
    else if (e.type === 'pickup') playSfx('pickup');
    else if (e.type === 'capture' || e.type === 'toTuzdyk' || e.type === 'atsyrau') playSfx('kazan');
    else if (e.type === 'tuzdyk') playSfx('tuzdyk');
    else if (e.type === 'gameOver') playSfx('win');
    timer.current = window.setTimeout(step, BASE_MS[e.type] / speedRef.current);
  }, [finish]);

  const play = useCallback(
    (events: GameEvent[], finalState: GameState) => {
      target.current = finalState;
      if (instantRef.current) {
        for (const e of events) modelRef.current.apply(e);
        if (events.some((e) => e.type === 'gameOver')) playSfx('win');
        else playSfx('stone');
        finish();
        return;
      }
      queue.current.push(...events);
      setAnimating(true);
      if (timer.current === null) step();
    },
    [finish, step],
  );

  /** Анимациясыз жаңа күйге секіру (undo, қайта бастау, онлайн синхрондау). */
  const reset = useCallback((state: GameState) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    queue.current = [];
    target.current = state;
    modelRef.current.syncTo(state.pits, state.kazans);
    setCurrent(null);
    setAnimating(false);
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  return { model: modelRef.current, version, animating, current, play, reset };
}
