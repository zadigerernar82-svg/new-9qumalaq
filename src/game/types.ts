import type { GameEvent, GameState, MoveRecord, Player } from '../engine/rules';
import type { StoneModel } from './stoneModel';

export interface PlayerInfo {
  name: string;
  avatar: string;
  isBot?: boolean;
}

/** 3D/2D көріністерге қажет нәрсенің бәрі (ойын логикасынан тәуелсіз). */
export interface BoardView {
  state: GameState;
  model: StoneModel;
  modelVersion: number;
  currentEvent: GameEvent | null;
  animating: boolean;
  players: [PlayerInfo, PlayerInfo];
  /** Басуға болатын global отаулар (жұмсақ жарық). */
  legal: number[];
  highlight?: number[];
  highlightKazans?: number[];
  hint?: number | null;
  lastMove: MoveRecord | null;
  thinkingSeat?: Player | null;
}
