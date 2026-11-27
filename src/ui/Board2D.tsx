import { useMemo } from 'react';
import { PIT_NAMES_KK, type Player } from '../engine/rules';
import type { BoardView } from '../game/types';
import { useSettings } from '../state/settings';

interface Props {
  view: BoardView;
  onPitClick: (index: number) => void;
  /** Экранның төменгі жағындағы ойыншы. */
  bottomSeat?: Player;
}

/**
 * 2D қолжетімді тақта: әлсіз құрылғылар, WebGL жоқ кезде және пернетақта/
 * экран оқу құралдары үшін. Барлық отау — нақты <button>.
 */
export function Board2D({ view, onPitClick, bottomSeat = 0 }: Props) {
  const { t } = useSettings();
  const counts = useMemo(() => view.model.counts(), [view.model, view.modelVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const top: Player = bottomSeat === 0 ? 1 : 0;
  const legal = new Set(view.legal);
  const hl = new Set(view.highlight ?? []);
  const last = view.lastMove;
  const lastFrom = last ? last.player * 9 + last.pit : -1;
  const lastTo = last ? last.lastIndex : -1;
  const ev = view.currentEvent;
  const activePit = ev?.type === 'sow' || ev?.type === 'toTuzdyk' ? ev.to : ev?.type === 'pickup' ? ev.from : -1;

  const pit = (g: number, flipped: boolean) => {
    const owner = view.state.tuzdyk[0] === g ? 0 : view.state.tuzdyk[1] === g ? 1 : -1;
    const n = counts[g];
    const name = PIT_NAMES_KK[g % 9];
    const playerName = view.players[g < 9 ? 0 : 1].name;
    return (
      <button
        key={g}
        className={[
          'pit2d',
          legal.has(g) && 'legal',
          hl.has(g) && 'highlight',
          view.hint === g && 'hint',
          owner >= 0 && 'tuzdyk',
          g === lastFrom && 'from',
          g === lastTo && 'to',
          g === activePit && 'active',
          flipped && 'flipped',
        ]
          .filter(Boolean)
          .join(' ')}
        data-testid={`pit-${g}`}
        data-count={n}
        aria-label={`${playerName}: ${(g % 9) + 1} (${name}) — ${owner >= 0 ? t('game.tuzdyk') : n}`}
        aria-disabled={!legal.has(g)}
        onClick={() => onPitClick(g)}
      >
        <span className="pit-num">{(g % 9) + 1}</span>
        <span className="pit-stones" aria-hidden="true">
          {Array.from({ length: Math.min(n, 30) }, (_, k) => (
            <i key={k} />
          ))}
        </span>
        <span className="pit-count">{owner >= 0 ? '✦' : n}</span>
        <span className="pit-name">{name}</span>
      </button>
    );
  };

  const row = (p: Player, isTop: boolean) => {
    const idx = Array.from({ length: 9 }, (_, i) => p * 9 + i);
    // Төменгі қатар солдан оңға 1..9; жоғарғы қатар кері (оңнан солға) — сағат тіліне қарсы тарату
    return <div className={`pit-row ${isTop ? 'top' : 'bottom'}`}>{(isTop ? idx.reverse() : idx).map((g) => pit(g, isTop))}</div>;
  };

  const kazan = (p: Player) => (
    <div className={`kazan2d p${p}${view.highlightKazans?.includes(p) ? ' highlight' : ''}`} data-testid={`kazan-${p}`}>
      <span className="kazan-name">
        {t('game.kazan')} · {view.players[p].name}
      </span>
      <span className="kazan-stones" aria-hidden="true">
        {Array.from({ length: Math.min(counts[18 + p], 82) }, (_, k) => (
          <i key={k} />
        ))}
      </span>
      <b className="kazan-count">{counts[18 + p]}</b>
    </div>
  );

  return (
    <div className="board2d" role="group" aria-label="Тоғызқұмалақ тақтасы">
      {row(top, true)}
      <div className="kazans">
        {kazan(top)}
        {kazan(bottomSeat)}
      </div>
      {row(bottomSeat, false)}
    </div>
  );
}
