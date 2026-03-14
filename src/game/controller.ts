import type { GameState, MoveOption, Piece, PlayerId } from "./types";

export type GameMode = "local" | "online";

export type MoveSound = "move" | "capture" | "king";

export type GameController = {
  mode: GameMode;
  isAvailable: boolean;
  unavailableReason: string | null;
  gameState: GameState;
  pieces: Piece[];
  currentTurn: PlayerId;
  result: GameState["result"];
  possibleMoves: MoveOption[];
  lastMovedPieceId: string | null;
  promotedPieceId: string | null;
  pendingMoveSound: MoveSound | null;
  handlePieceClick: (piece: Piece) => void;
  handleSquareClick: (row: number, col: number) => void;
  resetGame: () => void;
  consumePendingMoveSound: () => void;
  isSelectedSquare: (row: number, col: number) => boolean;
  isPossibleMoveSquare: (row: number, col: number) => boolean;
  getMoveAtSquare: (row: number, col: number) => MoveOption | undefined;
};
