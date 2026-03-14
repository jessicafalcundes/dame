import type {
  ApplyMoveResult,
  GameResult,
  GameState,
  MoveInput,
  MoveOption,
  Piece,
  PlayerId,
} from "./types";

const BOARD_SIZE = 8;

const DEFAULT_RULES = {
  captureIsMandatory: false,
} as const;

export const createInitialPieces = (): Piece[] => {
  const initialPieces: Piece[] = [];

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      if ((row + col) % 2 !== 0) {
        initialPieces.push({
          id: `p2-${row}-${col}`,
          player: 2,
          row,
          col,
          isKing: false,
        });
      }
    }
  }

  for (let row = 5; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      if ((row + col) % 2 !== 0) {
        initialPieces.push({
          id: `p1-${row}-${col}`,
          player: 1,
          row,
          col,
          isKing: false,
        });
      }
    }
  }

  return initialPieces;
};

export const createInitialGameState = (): GameState => ({
  pieces: createInitialPieces(),
  currentTurn: 1,
  status: "playing",
  result: null,
  chainCapturePieceId: null,
  rules: { ...DEFAULT_RULES },
});

export const getPieceAtPosition = (
  pieces: Piece[],
  row: number,
  col: number
): Piece | undefined => {
  return pieces.find((piece) => piece.row === row && piece.col === col);
};

const isInsideBoard = (row: number, col: number) => {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
};

const getAllowedDirections = (piece: Piece) => {
  if (piece.isKing) return [-1, 1];
  return piece.player === 1 ? [-1] : [1];
};

const getPieceById = (pieces: Piece[], pieceId: string) => {
  return pieces.find((piece) => piece.id === pieceId);
};

const getRawMovesForPiece = (
  piece: Piece,
  pieces: Piece[]
): MoveOption[] => {
  const directions = getAllowedDirections(piece);
  const moves: MoveOption[] = [];

  for (const rowDirection of directions) {
    for (const colDirection of [-1, 1]) {
      const nextRow = piece.row + rowDirection;
      const nextCol = piece.col + colDirection;

      if (!isInsideBoard(nextRow, nextCol)) continue;

      const adjacentPiece = getPieceAtPosition(pieces, nextRow, nextCol);

      if (!adjacentPiece) {
        moves.push({
          row: nextRow,
          col: nextCol,
          isCapture: false,
        });
        continue;
      }

      if (adjacentPiece.player === piece.player) continue;

      const jumpRow = piece.row + rowDirection * 2;
      const jumpCol = piece.col + colDirection * 2;

      if (!isInsideBoard(jumpRow, jumpCol)) continue;
      if (getPieceAtPosition(pieces, jumpRow, jumpCol)) continue;

      moves.push({
        row: jumpRow,
        col: jumpCol,
        isCapture: true,
        capturedPieceId: adjacentPiece.id,
      });
    }
  }

  return moves;
};

const playerHasCaptureMove = (state: GameState, player: PlayerId) => {
  return state.pieces
    .filter((piece) => piece.player === player)
    .some((piece) =>
      getRawMovesForPiece(piece, state.pieces).some((move) => move.isCapture)
    );
};

export const getLegalMovesForPiece = (
  state: GameState,
  pieceId: string
): MoveOption[] => {
  const piece = getPieceById(state.pieces, pieceId);
  if (!piece) return [];
  if (piece.player !== state.currentTurn) return [];

  if (state.chainCapturePieceId && piece.id !== state.chainCapturePieceId) {
    return [];
  }

  const rawMoves = getRawMovesForPiece(piece, state.pieces);

  if (state.chainCapturePieceId === piece.id) {
    return rawMoves.filter((move) => move.isCapture);
  }

  if (!state.rules.captureIsMandatory) {
    return rawMoves;
  }

  const captureRequired = playerHasCaptureMove(state, state.currentTurn);
  if (!captureRequired) {
    return rawMoves;
  }

  return rawMoves.filter((move) => move.isCapture);
};

const getNextTurn = (currentTurn: PlayerId): PlayerId => {
  return currentTurn === 1 ? 2 : 1;
};

export const getGameResult = (state: GameState): GameResult => {
  const player1Pieces = state.pieces.filter((piece) => piece.player === 1);
  const player2Pieces = state.pieces.filter((piece) => piece.player === 2);

  if (player1Pieces.length === 0) {
    return {
      winner: 2,
      reason: "opponent-no-pieces",
    };
  }

  if (player2Pieces.length === 0) {
    return {
      winner: 1,
      reason: "opponent-no-pieces",
    };
  }

  const currentPlayerHasMove = state.pieces
    .filter((piece) => piece.player === state.currentTurn)
    .some((piece) => getLegalMovesForPiece(state, piece.id).length > 0);

  if (currentPlayerHasMove) {
    return null;
  }

  return {
    winner: getNextTurn(state.currentTurn),
    reason: "opponent-no-moves",
  };
};

export const applyMove = (
  state: GameState,
  input: MoveInput
): ApplyMoveResult | null => {
  if (state.status === "finished") {
    return null;
  }

  const movingPiece = getPieceById(state.pieces, input.pieceId);
  if (!movingPiece) {
    return null;
  }

  const selectedMove = getLegalMovesForPiece(state, input.pieceId).find(
    (move) => move.row === input.row && move.col === input.col
  );

  if (!selectedMove) {
    return null;
  }

  let didPromote = false;

  const updatedPieces = state.pieces
    .filter((piece) => piece.id !== selectedMove.capturedPieceId)
    .map((piece) => {
      if (piece.id !== movingPiece.id) {
        return piece;
      }

      const promotedToKing =
        piece.player === 1 ? selectedMove.row === 0 : selectedMove.row === 7;

      if (!piece.isKing && promotedToKing) {
        didPromote = true;
      }

      return {
        ...piece,
        row: selectedMove.row,
        col: selectedMove.col,
        isKing: piece.isKing || promotedToKing,
      };
    });

  const movedPiece = getPieceById(updatedPieces, movingPiece.id);
  if (!movedPiece) {
    return null;
  }

  const nextCaptureMoves = selectedMove.isCapture
    ? getRawMovesForPiece(movedPiece, updatedPieces).filter(
        (move) => move.isCapture
      )
    : [];

  const mustContinueCapture = nextCaptureMoves.length > 0;

  const nextStateBase: GameState = mustContinueCapture
    ? {
        ...state,
        pieces: updatedPieces,
        chainCapturePieceId: movedPiece.id,
      }
    : {
        ...state,
        pieces: updatedPieces,
        currentTurn: getNextTurn(state.currentTurn),
        chainCapturePieceId: null,
      };

  const result = getGameResult(nextStateBase);

  const nextState: GameState = {
    ...nextStateBase,
    result,
    status: result ? "finished" : "playing",
  };

  return {
    state: nextState,
    effect: {
      movedPieceId: movedPiece.id,
      capturedPieceId: selectedMove.capturedPieceId,
      didCapture: selectedMove.isCapture,
      didPromote,
      mustContinueCapture,
    },
  };
};
