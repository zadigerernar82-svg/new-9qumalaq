import { describe, expect, it } from 'vitest';
import { validateState } from '../engine/rules';
import { evaluateTap, LESSONS, type TapStep } from './lessons';

describe('оқу сабақтары engine арқылы тексеріледі', () => {
  it('8 сабақ бар', () => {
    expect(LESSONS).toHaveLength(8);
  });

  for (const lesson of LESSONS) {
    lesson.steps.forEach((step, i) => {
      if (step.kind !== 'tap') return;
      it(`${lesson.id} #${i + 1}: күтілетін әрекет дұрыс нәтиже береді`, () => {
        const s = step.position();
        expect(validateState(s)).toEqual([]);
        if (step.accept === 'own') {
          expect(evaluateTap(step, s, 0).ok).toBe(true);
          expect(evaluateTap(step, s, 12).ok).toBe(false);
          return;
        }
        if (step.accept === 'legal') {
          const legal = s.pits.slice(0, 9).findIndex((n) => n > 0);
          const fb = evaluateTap(step, s, legal);
          expect(fb.ok).toBe(true);
          const empty = s.pits.slice(0, 9).findIndex((n) => n === 0);
          if (empty >= 0) expect(evaluateTap(step, s, empty).ok).toBe(false);
          return;
        }
        const fb = evaluateTap(step as TapStep, s, step.accept);
        expect(fb.ok).toBe(true);
        if (fb.ok && fb.outcome) {
          expect(step.verify ? step.verify(fb.outcome) : true).toBe(true);
          expect(step.success(fb.outcome).kk.length).toBeGreaterThan(0);
        }
        // қарсылас отауы әрқашан қабылданбайды
        expect(evaluateTap(step as TapStep, s, 13).ok).toBe(false);
      });
    });
  }

  it('промпттағы мысал: бастапқы тақтада 7-отау → 10 ұтылады', () => {
    const lesson = LESSONS.find((l) => l.id === 'capture')!;
    const step = lesson.steps[0] as TapStep;
    const fb = evaluateTap(step, step.position(), 6);
    expect(fb.ok && fb.outcome?.record.captured).toBe(10);
  });

  it('қате басқанда себебі түсіндіріледі', () => {
    const step = LESSONS.find((l) => l.id === 'capture')!.steps[0] as TapStep;
    const fb = evaluateTap(step, step.position(), 2);
    expect(fb.ok).toBe(false);
    if (!fb.ok) expect(fb.reason.ru).toContain('лунки 3');
  });
});
