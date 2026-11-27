import { useCallback, useEffect, useMemo, useState } from 'react';
import { createInitialState, getLegalMoves, type GameState } from '../engine/rules';
import { COACH } from '../game/characters';
import { playSfx } from '../game/sound';
import type { BoardView } from '../game/types';
import { usePlayback } from '../game/usePlayback';
import type { CameraMode } from '../scene/layout';
import { useSettings } from '../state/settings';
import { unlock, type AchievementId } from '../state/stats';
import { readJSON, writeJSON } from '../state/storage';
import { evaluateTap, LESSONS, tr, type L10n, type Lang } from '../tutorial/lessons';
import { BoardStage } from './BoardStage';
import { Avatar, Confetti, Modal, TopBar } from './common';

interface Progress {
  done: string[];
}

const VOICE_LANG: Record<Lang, string> = { kk: 'kk', ru: 'ru', en: 'en' };

function findVoice(lang: Lang): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  return window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(VOICE_LANG[lang])) ?? null;
}

interface Props {
  onExit: () => void;
  onPlayBot: () => void;
  onAchievements: (ids: AchievementId[]) => void;
}

export function TutorialScreen({ onExit, onPlayBot, onAchievements }: Props) {
  const { t, settings } = useSettings();
  const lang = settings.lang;
  const [progress, setProgress] = useState<Progress>(() => readJSON('tq.tutorial', { done: [] }));
  const firstUndone = Math.max(0, LESSONS.findIndex((l) => !progress.done.includes(l.id)));
  const [lessonIdx, setLessonIdx] = useState(firstUndone === -1 ? 0 : firstUndone);
  const [stepIdx, setStepIdx] = useState(0);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err' | 'why'; text: L10n } | null>(null);
  const [solved, setSolved] = useState(false);
  const [finished, setFinished] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('top');
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(() => findVoice(lang));
  const [speaking, setSpeaking] = useState(false);

  const lesson = LESSONS[lessonIdx];
  const step = lesson.steps[stepIdx];
  const position = useCallback((): GameState => {
    if (step.kind === 'tap' || (step.kind === 'info' && step.position)) return step.position!();
    return createInitialState();
  }, [step]);

  const [state, setState] = useState<GameState>(position);
  const pb = usePlayback(state);
  const { reset, play } = pb;

  useEffect(() => {
    const s = position();
    setState(s);
    reset(s);
    setFeedback(null);
    setSolved(step.kind === 'info');
    if (step.kind === 'tap' || step.kind === 'info') setCameraMode(step.focus?.camera === 'overview' ? 'overview' : 'top');
  }, [lessonIdx, stepIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  // Дауыс (құрылғыда бар болса); жоқ болса мәтін толық жұмыс істейді
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const upd = () => setVoice(findVoice(lang));
    upd();
    window.speechSynthesis.addEventListener?.('voiceschanged', upd);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', upd);
  }, [lang]);

  const speak = useCallback(
    (text: string) => {
      if (!voice) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = 0.95;
      u.onstart = () => setSpeaking(true);
      u.onend = () => setSpeaking(false);
      window.speechSynthesis.speak(u);
    },
    [voice],
  );

  const mainText = tr(step.text, lang);
  useEffect(() => {
    if (settings.voice && voice) speak(mainText);
  }, [mainText]); // eslint-disable-line react-hooks/exhaustive-deps

  const onPit = (g: number) => {
    if (step.kind !== 'tap' || solved || pb.animating) return;
    const fb = evaluateTap(step, state, g);
    if (!fb.ok) {
      playSfx('error');
      setFeedback({ kind: 'err', text: fb.reason });
      return;
    }
    if (fb.outcome) {
      setState(fb.outcome.state);
      play(fb.outcome.events, fb.outcome.state);
    } else playSfx('stone');
    setSolved(true);
    setFeedback({ kind: 'ok', text: step.success(fb.outcome) });
  };

  const markDone = (id: string) => {
    if (progress.done.includes(id)) return progress;
    const p = { done: [...progress.done, id] };
    setProgress(p);
    writeJSON('tq.tutorial', p);
    return p;
  };

  const next = () => {
    if (stepIdx + 1 < lesson.steps.length) {
      setStepIdx(stepIdx + 1);
      return;
    }
    const p = markDone(lesson.id);
    if (lessonIdx + 1 < LESSONS.length) {
      setLessonIdx(lessonIdx + 1);
      setStepIdx(0);
    }
    if (LESSONS.every((l) => p.done.includes(l.id))) {
      setFinished(true);
      if (unlock('tutorial')) onAchievements(['tutorial']);
    }
  };
  const back = () => {
    if (stepIdx > 0) setStepIdx(stepIdx - 1);
    else if (lessonIdx > 0) {
      setLessonIdx(lessonIdx - 1);
      setStepIdx(0);
    }
  };
  const retry = () => {
    const s = position();
    setState(s);
    reset(s);
    setFeedback(null);
    setSolved(step.kind === 'info');
  };

  const view: BoardView = useMemo(() => {
    const focus = step.kind === 'tap' || step.kind === 'info' ? step.focus : undefined;
    const legal =
      step.kind === 'tap' && !solved
        ? step.accept === 'own'
          ? [0, 1, 2, 3, 4, 5, 6, 7, 8]
          : getLegalMoves(state).map((m) => m + state.currentPlayer * 9)
        : [];
    return {
      state,
      model: pb.model,
      modelVersion: pb.version,
      currentEvent: pb.current,
      animating: pb.animating,
      players: [
        { name: t('online.you'), avatar: 'arman' },
        { name: COACH.label[lang], avatar: 'coach' },
      ],
      legal,
      highlight: focus?.pits,
      highlightKazans: focus?.kazans,
      lastMove: state.history[state.history.length - 1] ?? null,
    };
  }, [state, pb.model, pb.version, pb.current, pb.animating, step, solved, lang, t]);

  const totalSteps = LESSONS.length;
  const pct = Math.round((progress.done.length / totalSteps) * 100);

  return (
    <div className="screen tutorial">
      <TopBar title={t('learn.title')} onBack={onExit} />
      <div className="tut-layout">
        <aside className="tut-lessons">
          <div className="progress" aria-label={t('learn.progress')}>
            <div className="bar" style={{ width: `${pct}%` }} />
            <span data-testid="tut-progress">
              {progress.done.length}/{totalSteps}
            </span>
          </div>
          <ol>
            {LESSONS.map((l, i) => (
              <li key={l.id}>
                <button
                  className={`lesson-btn${i === lessonIdx ? ' on' : ''}${progress.done.includes(l.id) ? ' done' : ''}`}
                  onClick={() => {
                    setLessonIdx(i);
                    setStepIdx(0);
                  }}
                  data-testid={`lesson-${l.id}`}
                >
                  {progress.done.includes(l.id) ? '✓' : i + 1}. {tr(l.title, lang)}
                </button>
              </li>
            ))}
          </ol>
        </aside>
        <main className="tut-stage">
          {step.kind !== 'botGame' ? (
            <BoardStage
              view={view}
              onPitClick={onPit}
              intro={false}
              onIntroDone={() => undefined}
              cameraMode={cameraMode}
              setCameraMode={setCameraMode}
              resetTick={0}
              flipTop={false}
            />
          ) : (
            <div className="tut-botgame">
              <Avatar id="coach" size={120} />
            </div>
          )}
        </main>
        <section className="coach-panel" aria-live="polite">
          <div className="coach-head">
            <div className={`coach-avatar${speaking ? ' talking' : ''}`}>
              <Avatar id="coach" size={72} talking={speaking} />
            </div>
            <div>
              <b>{t('learn.coach')}</b>
              <div className="muted small">
                {tr(lesson.title, lang)} · {stepIdx + 1}/{lesson.steps.length}
              </div>
            </div>
            {voice && (
              <button className="btn small" onClick={() => speak(mainText)} title={t('learn.listen')}>
                🔈
              </button>
            )}
          </div>
          <p className="coach-text" data-testid="coach-text">
            {mainText}
          </p>
          {feedback && (
            <p className={`coach-feedback ${feedback.kind}`} data-testid="coach-feedback">
              {feedback.kind === 'ok' ? '✅ ' : feedback.kind === 'err' ? '🤔 ' : '💡 '}
              {tr(feedback.text, lang)}
            </p>
          )}
          <div className="coach-actions">
            <button className="btn small" onClick={back} disabled={lessonIdx === 0 && stepIdx === 0}>
              ← {t('common.back')}
            </button>
            {(step.kind === 'tap' || step.kind === 'info') && step.why && (
              <button className="btn small" onClick={() => setFeedback({ kind: 'why', text: step.why! })} data-testid="why-btn">
                {t('common.why')}
              </button>
            )}
            {step.kind === 'tap' && (
              <button className="btn small" onClick={retry}>
                ⟳ {t('common.retry')}
              </button>
            )}
            {step.kind === 'botGame' ? (
              <button className="btn primary" onClick={onPlayBot} data-testid="tut-playbot">
                {t('learn.playBot')} ▶
              </button>
            ) : (
              <button className="btn primary" onClick={next} disabled={!solved || pb.animating} data-testid="tut-next">
                {t('common.next')} →
              </button>
            )}
          </div>
        </section>
      </div>
      {finished && (
        <Modal label="done" onClose={() => setFinished(false)}>
          {!settings.reducedMotion && <Confetti />}
          <div className="result">
            <div className="badge">🎓</div>
            <h2>{t('learn.allDone')}</h2>
            <p>{t('learn.badge')}</p>
            <button className="btn primary" onClick={() => setFinished(false)}>
              {t('common.close')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
