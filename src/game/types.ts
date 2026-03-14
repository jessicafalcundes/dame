export type PlayerId = 1 | 2;

export type Piece = {
  id: string;
  player: PlayerId;
  row: number;
  col: number;
  isKing: boolean;
};

export type MoveOption = {
  row: number;
  col: number;
  isCapture: boolean;
  capturedPieceId?: string;
};

export type MoveInput = {
  pieceId: string;
  row: number;
  col: number;
};

export type WinReason = "opponent-no-pieces" | "opponent-no-moves";

export type GameResult = {
  winner: PlayerId;
  reason: WinReason;
} | null;

export type GameRules = {
  captureIsMandatory: boolean;
};

export type GameStatus = "playing" | "finished";

export type GameState = {
  pieces: Piece[];
  currentTurn: PlayerId;
  status: GameStatus;
  result: GameResult;
  chainCapturePieceId: string | null;
  rules: GameRules;
};

export type MoveEffect = {
  movedPieceId: string;
  capturedPieceId?: string;
  didCapture: boolean;
  didPromote: boolean;
  mustContinueCapture: boolean;
};

export type ApplyMoveResult = {
  state: GameState;
  effect: MoveEffect;
};
