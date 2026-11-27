import { Component, type ReactNode } from 'react';
import { getCharacter, type CharacterDef } from '../game/characters';
import { useSettings } from '../state/settings';

/** Кейіпкердің 2D портреті (UI панельдері үшін), 3D модельмен бір түстер палитрасында. */
export function Avatar({ id, size = 48, def: given, talking }: { id: string; size?: number; def?: CharacterDef; talking?: boolean }) {
  const d = given ?? getCharacter(id);
  const hair = d.hair;
  const hairPath: Record<string, JSX.Element> = {
    short: <path d="M14 30c0-14 10-20 18-20s18 6 18 20c-4-6-10-9-18-9s-14 3-18 9z" fill={hair} />,
    undercut: (
      <>
        <path d="M15 30c0-13 9-19 17-19s17 6 17 19c-3-4-8-6-17-6s-14 2-17 6z" fill={hair} opacity=".55" />
        <path d="M17 22c2-10 12-14 20-12 8 2 11 8 10 12-6-4-18-6-30 0z" fill={hair} />
      </>
    ),
    curly: (
      <g fill={hair}>
        {[16, 22, 28, 34, 40, 46].map((x, i) => (
          <circle key={x} cx={x} cy={i % 2 ? 15 : 19} r="6" />
        ))}
        <path d="M14 30c0-10 8-14 18-14s18 4 18 14c-4-5-10-7-18-7s-14 2-18 7z" />
      </g>
    ),
    ponytail: (
      <>
        <path d="M47 24c8 4 9 16 4 24-1-8-3-14-8-18z" fill={hair} />
        <path d="M14 30c0-14 10-20 18-20s18 6 18 20c-6-7-11-9-18-9s-12 2-18 9z" fill={hair} />
      </>
    ),
    bob: <path d="M12 42c-2-20 8-31 20-31s22 11 20 31c-2-6-3-14-5-17-5 2-25 2-30 0-2 3-3 11-5 17z" fill={hair} />,
    braid: (
      <>
        <g fill={hair}>
          {[36, 42, 48, 54].map((y) => (
            <circle key={y} cx="47" cy={y} r="3.5" />
          ))}
        </g>
        <path d="M14 30c0-14 10-20 18-20s18 6 18 20c-6-7-11-9-18-9s-12 2-18 9z" fill={hair} />
      </>
    ),
  };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="avatar" aria-hidden="true">
      <circle cx="32" cy="32" r="31" fill={d.accent} />
      <path d="M10 64c2-12 10-18 22-18s20 6 22 18z" fill={d.top} />
      {d.ethno === 'vest' && <path d="M14 64c2-10 6-15 12-17l6 17zM50 64c-2-10-6-15-12-17l-6 17z" fill={d.accent} stroke="#e2b04a" strokeWidth="1" />}
      {(d.ethno === 'collar' || d.ethno === 'earrings') && <path d="M22 48c6 4 14 4 20 0" stroke="#e2b04a" strokeWidth="3" fill="none" />}
      <circle cx="32" cy="31" r="17" fill={d.skin} />
      {hairPath[d.hairStyle]}
      {d.ethno === 'takiya' && <path d="M17 18c4-6 26-6 30 0l-2 5H19z" fill={d.accent} stroke="#1f5b45" strokeWidth="1.5" />}
      {d.ethno === 'earrings' && (
        <>
          <circle cx="15" cy="37" r="1.8" fill="#ffcc4d" />
          <circle cx="49" cy="37" r="1.8" fill="#ffcc4d" />
        </>
      )}
      <g className="eyes">
        <ellipse cx="26" cy="32" rx="2.4" ry="3" fill={d.eyes} />
        <ellipse cx="38" cy="32" rx="2.4" ry="3" fill={d.eyes} />
      </g>
      <circle cx="21" cy="37" r="2.6" fill="#ff8c7a" opacity=".35" />
      <circle cx="43" cy="37" r="2.6" fill="#ff8c7a" opacity=".35" />
      {talking ? (
        <ellipse className="mouth-talk" cx="32" cy="40" rx="3.5" ry="2.5" fill="#7a2e28" />
      ) : (
        <path d="M27 39c3 3 7 3 10 0" stroke="#7a2e28" strokeWidth="2" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function Modal({ children, onClose, label }: { children: ReactNode; onClose?: () => void; label: string }) {
  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function Confirm({ text, onYes, onNo }: { text: string; onYes: () => void; onNo: () => void }) {
  const { t } = useSettings();
  return (
    <Modal onClose={onNo} label={text}>
      <p className="confirm-text">{text}</p>
      <div className="row gap end">
        <button className="btn ghost" onClick={onNo} autoFocus>
          {t('common.cancel')}
        </button>
        <button className="btn primary" onClick={onYes} data-testid="confirm-yes">
          {t('common.yes')}
        </button>
      </div>
    </Modal>
  );
}

export function TopBar({ title, onBack }: { title: string; onBack: () => void }) {
  const { t } = useSettings();
  return (
    <div className="topbar">
      <button className="btn ghost small" onClick={onBack}>
        ← {t('common.back')}
      </button>
      <h1>{title}</h1>
      <span />
    </div>
  );
}

export function Logo({ small }: { small?: boolean }) {
  return (
    <div className={`logo${small ? ' small' : ''}`} aria-label="TOĞYZQUMALAQ 3D">
      <span className="logo-main">TOĞYZQUMALAQ</span>
      <span className="logo-3d">3D</span>
    </div>
  );
}

export function formatClock(ms: number) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** WebGL қолжетімділігін тексеру — жоқ болса 2D fallback. */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export class ErrorBoundary extends Component<{ fallback: ReactNode; onError?: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.error('[3D] render failed, switching to 2D', err);
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Confetti() {
  const colors = ['#e7be62', '#1f8a65', '#f3ead8', '#c8553d', '#4aa3df'];
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 60 }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            background: colors[i % colors.length],
            animationDelay: `${(i % 12) * 0.12}s`,
            animationDuration: `${2.2 + (i % 5) * 0.35}s`,
            transform: `rotate(${i * 29}deg)`,
          }}
        />
      ))}
    </div>
  );
}
