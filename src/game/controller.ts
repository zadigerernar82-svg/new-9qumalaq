import type { Player } from '../engine/rules';
import type { StringKey } from '../i18n/strings';
import type { GameMode } from '../state/stats';
import type { BoardView } from './types';

export interface OnlineExtras {
  roomCode: string;
  connected: boolean;
  opponentOnline: boolean;
  rematchMine: boolean;
  rematchTheirs: boolean;
  requestRematch: () => void;
  error: string | null;
}

/** Ойын экраны қолданатын бірыңғай интерфейс (локал, бот, онлайн). */
export interface GameController extends BoardView {
  mode: GameMode;
  /** Осы құрылғыдағы адам басқаратын орындар. */
  localSeats: Player[];
  firstPlayer: Player;
  clocks: [number, number] | null;
  paused: boolean;
  thinking: boolean;
  /** global отау индексі; қате болса — аударма кілті. */
  tryMove: (globalIndex: number) => StringKey | null;
  canUndo: boolean;
  undo?: () => void;
  restart?: () => void;
  togglePause?: () => void;
  requestHint?: () => void;
  resign?: () => void;
  online?: OnlineExtras;
  botLevel?: string;
}
