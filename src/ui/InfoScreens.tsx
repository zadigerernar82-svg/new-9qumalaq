import { useMemo, useState } from 'react';
import { createInitialState, PIT_NAMES_KK, replayGame } from '../engine/rules';
import { StoneModel } from '../game/stoneModel';
import type { BoardView } from '../game/types';
import { HISTORY_TEXT, RULES_TEXT } from '../i18n/strings';
import { useSettings, type Graphics } from '../state/settings';
import { ACHIEVEMENTS, loadStats, summarize, type SavedGame } from '../state/stats';
import { Board2D } from './Board2D';
import { Avatar, TopBar } from './common';

export function RulesScreen({ onBack }: { onBack: () => void }) {
  const { t, settings } = useSettings();
  const [tab, setTab] = useState<'rules' | 'history'>('rules');
  return (
    <div className="screen text-screen">
      <TopBar title={tab === 'rules' ? t('menu.rules') : t('menu.history')} onBack={onBack} />
      <div className="seg tabs">
        <button className={`chip${tab === 'rules' ? ' on' : ''}`} onClick={() => setTab('rules')}>
          {t('menu.rules')}
        </button>
        <button className={`chip${tab === 'history' ? ' on' : ''}`} onClick={() => setTab('history')}>
          {t('menu.history')}
        </button>
      </div>
      <article className="card prose">
        {tab === 'rules' ? (
          <>
            {RULES_TEXT[settings.lang].map((s) => (
              <section key={s.h}>
                <h2>{s.h}</h2>
                {s.p.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </section>
            ))}
            <h2>1–9</h2>
            <ol className="pit-names">
              {PIT_NAMES_KK.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ol>
          </>
        ) : (
          HISTORY_TEXT[settings.lang].map((p) => <p key={p}>{p}</p>)
        )}
      </article>
    </div>
  );
}

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { t, settings, update } = useSettings();
  const hasVoice = typeof window !== 'undefined' && 'speechSynthesis' in window;
  return (
    <div className="screen text-screen">
      <TopBar title={t('menu.settings')} onBack={onBack} />
      <div className="card settings">
        <div className="set-row">
          <span>{t('settings.language')}</span>
          <div className="seg">
            {(['kk', 'ru', 'en'] as const).map((l) => (
              <button key={l} className={`chip${settings.lang === l ? ' on' : ''}`} onClick={() => update({ lang: l })}>
                {l === 'kk' ? 'Қазақша' : l === 'ru' ? 'Русский' : 'English'}
              </button>
            ))}
          </div>
        </div>
        <div className="set-row">
          <span>{t('settings.theme')}</span>
          <div className="seg">
            {(['dark', 'light'] as const).map((th) => (
              <button key={th} className={`chip${settings.theme === th ? ' on' : ''}`} onClick={() => update({ theme: th })}>
                {t(`settings.theme.${th}` as const)}
              </button>
            ))}
          </div>
        </div>
        <div className="set-row">
          <span>{t('settings.graphics')}</span>
          <div className="seg">
            {(['low', 'medium', 'high', '2d'] as Graphics[]).map((g) => (
              <button key={g} className={`chip${settings.graphics === g ? ' on' : ''}`} onClick={() => update({ graphics: g })} data-testid={`gfx-${g}`}>
                {t(`settings.g.${g}` as const)}
              </button>
            ))}
          </div>
        </div>
        <div className="set-row">
          <span>{t('settings.animSpeed')}</span>
          <div className="seg">
            {([0.5, 1, 2] as const).map((s) => (
              <button key={s} className={`chip${settings.animSpeed === s ? ' on' : ''}`} onClick={() => update({ animSpeed: s })}>
                {t(s === 0.5 ? 'settings.slow' : s === 1 ? 'settings.normal' : 'settings.fast')}
              </button>
            ))}
          </div>
        </div>
        {(
          [
            ['sound', 'settings.sound'],
            ['autoCamera', 'settings.autoCamera'],
            ['reducedMotion', 'settings.reducedMotion'],
            ['voice', 'settings.voice'],
          ] as const
        ).filter(([k]) => k !== 'voice' || hasVoice).map(([k, label]) => (
          <label key={k} className="set-row toggle">
            <span>{t(label)}</span>
            <input type="checkbox" checked={settings[k]} onChange={(e) => update({ [k]: e.target.checked })} />
          </label>
        ))}
      </div>
    </div>
  );
}

export function StatsScreen({ onBack, onReplay }: { onBack: () => void; onReplay: (g: SavedGame) => void }) {
  const { t, settings } = useSettings();
  const stats = useMemo(() => loadStats(), []);
  const sum = summarize(stats);
  return (
    <div className="screen text-screen">
      <TopBar title={t('stats.title')} onBack={onBack} />
      <div className="stat-tiles four">
        <div className="tile total" data-testid="stats-total">
          <b>{sum.total}</b>
          <span>{t('stats.total')}</span>
        </div>
        <div className="tile win" data-testid="stats-wins">
          <b>{sum.wins}</b>
          <span>{t('stats.wins')}</span>
        </div>
        <div className="tile loss">
          <b>{sum.losses}</b>
          <span>{t('stats.losses')}</span>
        </div>
        <div className="tile draw">
          <b>{sum.draws}</b>
          <span>{t('stats.draws')}</span>
        </div>
      </div>
      <p className="muted small center stats-note">
        {t('stats.mine')} · {t('stats.storageNote')}
      </p>
      {sum.players.length > 0 && (
        <section className="card">
          <h2>{t('stats.players')}</h2>
          <p className="muted small">{t('stats.playersHint')}</p>
          <table className="rank-table" data-testid="stats-players">
            <thead>
              <tr>
                <th>#</th>
                <th />
                <th>{t('stats.games.short')}</th>
                <th>{t('stats.wins')}</th>
                <th>{t('stats.losses')}</th>
                <th>{t('stats.draws')}</th>
              </tr>
            </thead>
            <tbody>
              {sum.players.map((p, i) => (
                <tr key={p.name + i}>
                  <td>{i + 1}</td>
                  <td className="rank-name">
                    <Avatar id={p.avatar} size={28} /> {p.name}
                  </td>
                  <td>{p.games}</td>
                  <td className="win">{p.wins}</td>
                  <td className="loss">{p.losses}</td>
                  <td>{p.draws}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section className="card">
        <h2>{t('stats.achievements')}</h2>
        <div className="ach-grid">
          {Object.entries(ACHIEVEMENTS).map(([id, a]) => (
            <div key={id} className={`ach${stats.achievements.includes(id) ? ' got' : ''}`}>
              <span className="ach-icon">{a.icon}</span>
              <span>{a[settings.lang]}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="card">
        <h2>{t('stats.games')}</h2>
        {stats.games.length === 0 && <p className="muted">{t('stats.none')}</p>}
        <ul className="game-list" data-testid="stats-games">
          {stats.games.map((g) => {
            const k = g.result?.kazans ?? g.kazans ?? [0, 0];
            const w = g.result ? g.result.winner : undefined;
            return (
            <li key={g.id} className={g.result ? '' : 'unfinished'}>
              <span className="gl-mode">{t(`mode.${g.mode}` as const)}</span>
              <span className="gl-names">
                <span className={w === 0 ? 'gl-winner' : ''}>{g.names[0]}</span> <b>{k[0]}</b> : <b>{k[1]}</b>{' '}
                <span className={w === 1 ? 'gl-winner' : ''}>{g.names[1]}</span>
                {!g.result && <em className="gl-unf"> · {t('stats.unfinished')}</em>}
              </span>
              <span className="muted gl-date">{new Date(g.date).toLocaleDateString()}</span>
              <button className="btn small" onClick={() => onReplay(g)}>
                {t('stats.replay')}
              </button>
            </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

export function ReplayScreen({ game, onBack }: { game: SavedGame; onBack: () => void }) {
  const { t } = useSettings();
  const [n, setN] = useState(game.moves.length);
  const view = useMemo<BoardView>(() => {
    let s = createInitialState(game.firstPlayer);
    try {
      s = replayGame(game.moves.slice(0, n), game.firstPlayer);
    } catch {
      /* бүлінген жазба — бастапқы күй */
    }
    return {
      state: s,
      model: StoneModel.fromCounts(s.pits, s.kazans),
      modelVersion: n,
      currentEvent: null,
      animating: false,
      players: [
        { name: game.names[0], avatar: game.avatars[0] },
        { name: game.names[1], avatar: game.avatars[1] },
      ],
      legal: [],
      lastMove: s.history[s.history.length - 1] ?? null,
    };
  }, [game, n]);
  return (
    <div className="screen replay">
      <TopBar title={t('replay.title')} onBack={onBack} />
      <div className="replay-head">
        <span>
          <Avatar id={game.avatars[0]} size={32} /> {game.names[0]} <b>{view.state.kazans[0]}</b>
        </span>
        <span>
          <b>{view.state.kazans[1]}</b> {game.names[1]} <Avatar id={game.avatars[1]} size={32} />
        </span>
      </div>
      <Board2D view={view} onPitClick={() => undefined} />
      <div className="replay-controls">
        <button className="btn" onClick={() => setN(0)} disabled={n === 0}>
          ⏮
        </button>
        <button className="btn" onClick={() => setN((x) => Math.max(0, x - 1))} disabled={n === 0} data-testid="replay-prev">
          ◀
        </button>
        <span data-testid="replay-pos">{t('replay.move', { n, total: game.moves.length })}</span>
        <button className="btn" onClick={() => setN((x) => Math.min(game.moves.length, x + 1))} disabled={n === game.moves.length}>
          ▶
        </button>
        <button className="btn" onClick={() => setN(game.moves.length)} disabled={n === game.moves.length}>
          ⏭
        </button>
      </div>
      <input type="range" min={0} max={game.moves.length} value={n} onChange={(e) => setN(Number(e.target.value))} className="replay-range" aria-label="move" />
    </div>
  );
}
