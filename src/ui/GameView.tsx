import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { previewMove, type Player } from '../engine/rules';
import type { GameController } from '../game/controller';
import { playSfx } from '../game/sound';
import type { CameraMode } from '../scene/layout';
import { useSettings } from '../state/settings';
import { BoardStage, use3D } from './BoardStage';
import { Avatar, Confetti, Confirm, formatClock, Modal } from './common';

interface Props {
  c: GameController;
  onExit: () => void;
  onPlayAgain?: () => void;
  onReplay?: () => void;
  /** Онлайн режимде қай орын төменде көрсетіледі. */
  bottomSeat?: Player;
  coach?: boolean;
  extraPanel?: ReactNode;
}

export function GameView({ c, onExit, onPlayAgain, onReplay, bottomSeat = 0, coach, extraPanel }: Props) {
  const { settings, update, t } = useSettings();
  const is3D = use3D();
  const [intro, setIntro] = useState(is3D && !settings.reducedMotion);
  const [cameraMode, setCameraMode] = useState<CameraMode>(bottomSeat === 1 ? 'p2' : 'top');
  const [resetTick, setResetTick] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | 'restart' | 'exit' | 'resign'>(null);
  const [showResult, setShowResult] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const msgTimer = useRef<number>();
  const [rotateHint, setRotateHint] = useState(
    () => is3D && typeof window !== 'undefined' && window.matchMedia?.('(orientation: portrait) and (max-width: 600px)').matches,
  );
  const { state } = c;

  const flash = useCallback((m: string) => {
    setMessage(m);
    window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMessage(null), 2600);
  }, []);

  const onPit = useCallback(
    (g: number) => {
      if (intro) return;
      if (!c.localSeats.includes(state.currentPlayer) && !state.result) {
        flash(t('game.err.not_your_turn'));
        playSfx('error');
        return;
      }
      const err = c.tryMove(g);
      if (err) {
        flash(t(err));
        playSfx('error');
      }
    },
    [c, intro, state, flash, t],
  );

  // Ойын нәтижесі анимация біткен соң көрсетіледі
  useEffect(() => {
    if (state.result && !c.animating) {
      const id = window.setTimeout(() => setShowResult(true), 500);
      return () => window.clearTimeout(id);
    }
    setShowResult(false);
  }, [state.result, c.animating]);

  // Соңғы жүріс туралы хабар
  useEffect(() => {
    const lm = c.lastMove;
    if (!lm || c.animating) return;
    if (lm.tuzdykCreated >= 0) flash(`${c.players[lm.player].name}: ${t('game.tuzdykMade')}`);
    else if (lm.captured > 0) flash(`${c.players[lm.player].name}: ${t('game.captured', { n: lm.captured })}`);
  }, [c.lastMove, c.animating]); // eslint-disable-line react-hooks/exhaustive-deps

  // Пернетақта: 1–9 — жүріс, H — кеңес, U — қайтару, C — камера, Esc — шығу
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.key >= '1' && e.key <= '9') {
        if (intro) return;
        if (cameraMode === 'overview' && is3D) setCameraMode('top');
        onPit(state.currentPlayer * 9 + Number(e.key) - 1);
      } else if (e.key === 'Escape') setConfirm('exit');
      else if (e.key.toLowerCase() === 'h') c.requestHint?.();
      else if (e.key.toLowerCase() === 'u' && c.canUndo) c.undo?.();
      else if (e.key.toLowerCase() === 'c') {
        const order: CameraMode[] = ['overview', 'top', 'p1', 'p2'];
        setCameraMode(order[(order.indexOf(cameraMode) + 1) % 4]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPit, state.currentPlayer, cameraMode, intro, is3D, c]);

  // Кезекпен камераны автоматты ауыстыру (баптаудан қосылады)
  const flipTop = c.mode === 'local' ? settings.autoCamera && state.currentPlayer === 1 : bottomSeat === 1;

  // Жаттықтырушы режимі: адамның кезегінде кеңес автоматты түрде сұралады
  useEffect(() => {
    if (!coach || state.result || c.animating || c.thinking || intro) return;
    if (!c.localSeats.includes(state.currentPlayer)) return;
    c.requestHint?.();
  }, [coach, state.version, c.animating, c.thinking, intro]); // eslint-disable-line react-hooks/exhaustive-deps

  const coachText = (() => {
    if (!coach || c.hint == null) return null;
    const local = c.hint % 9;
    const p = previewMove(state, local);
    if (!p.ok) return null;
    const extra =
      p.record.tuzdykCreated >= 0
        ? ` — ${t('game.tuzdykMade')}`
        : p.record.captured > 0
          ? ` — ${t('game.captured', { n: p.record.captured })}`
          : '';
    return t('game.hintText', { pit: local + 1 }) + extra;
  })();

  const result = state.result;
  const winnerName = result && result.winner !== null ? c.players[result.winner].name : '';
  const topSeat: Player = bottomSeat === 0 ? 1 : 0;

  const PlayerCard = ({ seat }: { seat: Player }) => {
    const p = c.players[seat];
    const active = !result && state.currentPlayer === seat;
    return (
      <div className={`player-card${active ? ' active' : ''}`} data-testid={`player-card-${seat}`} aria-current={active}>
        <Avatar id={p.avatar} size={44} />
        <div className="pc-info">
          <div className="pc-name">{p.name}</div>
          <div className="pc-sub">
            {state.tuzdyk[seat] >= 0 && (
              <span className="tuz-badge" title={t('game.tuzdyk')}>
                ✦ {(state.tuzdyk[seat] % 9) + 1}
              </span>
            )}
            {c.thinkingSeat === seat && <span className="thinking">{t('game.thinking')}</span>}
            {active && c.thinkingSeat !== seat && <span className="turn-dot">{t('game.turn')}</span>}
          </div>
        </div>
        <div className="pc-score" aria-label={t('game.kazan')}>
          {state.kazans[seat]}
        </div>
        {c.clocks && (
          <div className={`pc-clock${c.clocks[seat] < 30000 ? ' low' : ''}`} data-testid={`clock-${seat}`}>
            {formatClock(c.clocks[seat])}
          </div>
        )}
      </div>
    );
  };

  const camButtons: CameraMode[] = ['overview', 'top', 'p1', 'p2'];

  return (
    <div className={`game mode-${c.mode}`}>
      <header className="hud">
        <PlayerCard seat={bottomSeat} />
        <div className="hud-center">
          <span className="hud-move">#{state.history.length + 1}</span>
          {c.online && (
            <span className={`net ${c.online.connected ? 'ok' : 'bad'}`}>
              {c.online.connected ? '●' : '○'} {c.online.roomCode}
            </span>
          )}
        </div>
        <PlayerCard seat={topSeat} />
      </header>

      <main className="stage">
        <BoardStage
          view={c}
          onPitClick={onPit}
          bottomSeat={bottomSeat}
          intro={intro}
          onIntroDone={() => setIntro(false)}
          cameraMode={cameraMode}
          setCameraMode={setCameraMode}
          resetTick={resetTick}
          flipTop={flipTop}
        />
        {intro && (
          <button className="btn skip" onClick={() => setIntro(false)} data-testid="skip-intro">
            {t('game.skip')}
          </button>
        )}
        {is3D && !intro && cameraMode === 'overview' && <div className="stage-hint">{t('game.boardHint')}</div>}
        {rotateHint && !intro && (
          <button className="rotate-hint" onClick={() => setRotateHint(false)}>
            📱↻ {t('landscape')} ✕
          </button>
        )}
        {message && (
          <div className="flash" role="status">
            {message}
          </div>
        )}
        {coachText && (
          <div className="coach-bubble" role="status">
            <Avatar id="coach" size={40} />
            <span>{coachText}</span>
          </div>
        )}
        {!coach && c.hint != null && !coachText && (
          <div className="flash hint-flash">{t('game.hintText', { pit: (c.hint % 9) + 1 })}</div>
        )}
        {c.paused && (
          <div className="paused-overlay" onClick={c.togglePause}>
            {t('game.paused')} — {t('game.resume')} ▶
          </div>
        )}
        {c.online && !c.online.opponentOnline && !result && <div className="net-banner">{t('online.oppLeft')}</div>}
        {c.online && !c.online.connected && <div className="net-banner">{t('online.reconnecting')}</div>}
      </main>

      <aside className="panel">
        {is3D && (
          <div className="cam-group" role="group" aria-label="Camera">
            {camButtons.map((m) => (
              <button
                key={m}
                className={`chip${cameraMode === m ? ' on' : ''}`}
                onClick={() => setCameraMode(m)}
                disabled={intro}
                data-testid={`cam-${m}`}
              >
                {t(m === 'overview' ? 'cam.overview' : m === 'top' ? 'cam.top' : m === 'p1' ? 'cam.p1' : 'cam.p2')}
              </button>
            ))}
            <button className="chip" onClick={() => setResetTick((x) => x + 1)} disabled={intro} title={t('cam.reset')}>
              ⟲
            </button>
          </div>
        )}
        <div className="actions">
          {c.requestHint && !result && (
            <button className="btn small" onClick={c.requestHint} data-testid="hint-btn">
              💡 {t('game.hint')}
            </button>
          )}
          {c.undo && (
            <button className="btn small" onClick={c.undo} disabled={!c.canUndo || c.animating} data-testid="undo-btn">
              ↶ {t('game.undo')}
            </button>
          )}
          {c.togglePause && c.clocks && !result && (
            <button className="btn small" onClick={c.togglePause}>
              {c.paused ? '▶' : '⏸'} {c.paused ? t('game.resume') : t('game.pause')}
            </button>
          )}
          {c.restart && (
            <button className="btn small" onClick={() => setConfirm('restart')} data-testid="restart-btn">
              ⟳ {t('game.restart')}
            </button>
          )}
          {c.resign && !result && (
            <button className="btn small" onClick={() => setConfirm('resign')}>
              🏳 {t('online.resign')}
            </button>
          )}
          <button
            className="btn small"
            onClick={() => update({ sound: !settings.sound })}
            aria-pressed={settings.sound}
            title={settings.sound ? t('sound.on') : t('sound.off')}
          >
            {settings.sound ? '🔊' : '🔇'}
          </button>
          <button className="btn small" onClick={() => update({ graphics: is3D ? '2d' : 'medium' })} data-testid="toggle-2d">
            {is3D ? '2D' : '3D'}
          </button>
          <button className="btn small danger" onClick={() => setConfirm('exit')} data-testid="exit-btn">
            ✕ {t('game.exit')}
          </button>
        </div>
        {extraPanel}
        <div className={`history${historyOpen ? ' open' : ''}`}>
          <button className="history-title" onClick={() => setHistoryOpen((o) => !o)} aria-expanded={historyOpen}>
            {t('game.history')} ({state.history.length})
          </button>
          <ol className="history-list" data-testid="history">
            {state.history.map((h, i) => (
              <li key={i} className={`p${h.player}`}>
                <span className="hn">{i + 1}.</span> {c.players[h.player].name}: {h.pit + 1}
                {h.captured > 0 && <b> +{h.captured}</b>}
                {h.tuzdykCreated >= 0 && <b className="gold"> ✦</b>}
              </li>
            ))}
          </ol>
        </div>
      </aside>

      {confirm && (
        <Confirm
          text={confirm === 'restart' ? t('game.restartQ') : confirm === 'resign' ? t('online.resignQ') : t('game.exitQ')}
          onNo={() => setConfirm(null)}
          onYes={() => {
            const what = confirm;
            setConfirm(null);
            if (what === 'restart') c.restart?.();
            else if (what === 'resign') c.resign?.();
            else onExit();
          }}
        />
      )}

      {showResult && result && (
        <Modal label="result">
          {result.winner !== null && !settings.reducedMotion && <Confetti />}
          <div className="result" data-testid="result">
            {result.winner !== null && <Avatar id={c.players[result.winner].avatar} size={84} />}
            <h2>{result.winner === null ? t('result.draw') : t('result.win', { name: winnerName })}</h2>
            <p className="result-score">
              {c.players[0].name} <b>{result.kazans[0]}</b> : <b>{result.kazans[1]}</b> {c.players[1].name}
            </p>
            <p className="muted">{t(`result.reason.${result.reason}` as const)}</p>
            <div className="row gap wrap center">
              {c.online ? (
                <button className="btn primary" onClick={c.online.requestRematch} disabled={c.online.rematchMine}>
                  {c.online.rematchMine ? t('online.rematchWait') : c.online.rematchTheirs ? `${t('online.rematchAsk')} ✓` : t('result.rematch')}
                </button>
              ) : (
                onPlayAgain && (
                  <button className="btn primary" onClick={onPlayAgain} data-testid="play-again">
                    {t('result.again')}
                  </button>
                )
              )}
              {onReplay && (
                <button className="btn" onClick={onReplay}>
                  {t('result.replay')}
                </button>
              )}
              <button className="btn ghost" onClick={onExit}>
                {t('result.menu')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
