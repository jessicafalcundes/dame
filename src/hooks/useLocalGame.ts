import { useEffect, useState } from "react";
import {
  applyMove,
  createInitialGameState,
  getLegalMovesForPiece,
} from "../game/engine";
import type { GameController, MoveSound } from "../game/controller";
import type {
  GameState,
  MoveOption,
  Piece,
} from "../game/types";

type SelectedPiece = {
  id: string;
  row: number;
  col: number;
};

export const useLocalGame = (): GameController => {
  const [gameState, setGameState] = useState<GameState>(() =>
    createInitialGameState()
  );
  const [selectedPiece, setSelectedPiece] = useState<SelectedPiece | null>(null);
  const [possibleMoves, setPossibleMoves] = useState<MoveOption[]>([]);
  const [lastMovedPieceId, setLastMovedPieceId] = useState<string | null>(null);
  const [promotedPieceId, setPromotedPieceId] = useState<string | null>(null);
  const [pendingMoveSound, setPendingMoveSound] = useState<MoveSound | null>(
    null
  );

  const { pieces, currentTurn, result } = gameState;

  useEffect(() => {
    if (!lastMovedPieceId) return;
    const timeout = window.setTimeout(() => setLastMovedPieceId(null), 650);
    return () => window.clearTimeout(timeout);
  }, [lastMovedPieceId]);

  useEffect(() => {
    if (!promotedPieceId) return;
    const timeout = window.setTimeout(() => setPromotedPieceId(null), 1600);
    return () => window.clearTimeout(timeout);
  }, [promotedPieceId]);

  const resetGame = () => {
    setGameState(createInitialGameState());
    setSelectedPiece(null);
    setPossibleMoves([]);
    setLastMovedPieceId(null);
    setPromotedPieceId(null);
    setPendingMoveSound(null);
  };

  const handlePieceClick = (piece: Piece) => {
    if (result) return;
    if (piece.player !== currentTurn) return;

    if (
      gameState.chainCapturePieceId &&
      piece.id !== gameState.chainCapturePieceId
    ) {
      return;
    }

    const moves = getLegalMovesForPiece(gameState, piece.id);

    setSelectedPiece({
      id: piece.id,
      row: piece.row,
      col: piece.col,
    });
    setPossibleMoves(moves);
  };

  const handleSquareClick = (row: number, col: number) => {
    if (result) return;

    const clickedMove = possibleMoves.find(
      (move) => move.row === row && move.col === col
    );

    if (!selectedPiece || !clickedMove) return;

    const moveResult = applyMove(gameState, {
      pieceId: selectedPiece.id,
      row,
      col,
    });

    if (!moveResult) return;

    const { state: nextGameState, effect } = moveResult;
    const movedPiece = nextGameState.pieces.find(
      (piece) => piece.id === effect.movedPieceId
    );

    if (!movedPiece) return;

    setLastMovedPieceId(effect.movedPieceId);

    if (effect.didPromote) {
      setPromotedPieceId(effect.movedPieceId);
      setPendingMoveSound("king");
    } else if (effect.didCapture) {
      setPendingMoveSound("capture");
    } else {
      setPendingMoveSound("move");
    }

    setGameState(nextGameState);

    if (effect.mustContinueCapture) {
      const nextCaptureMoves = getLegalMovesForPiece(
        nextGameState,
        effect.movedPieceId
      );

      if (nextCaptureMoves.length > 0) {
        setSelectedPiece({
          id: movedPiece.id,
          row: movedPiece.row,
          col: movedPiece.col,
        });
        setPossibleMoves(nextCaptureMoves);
        return;
      }
    }

    setSelectedPiece(null);
    setPossibleMoves([]);
  };

  const consumePendingMoveSound = () => {
    setPendingMoveSound(null);
  };

  const isSelectedSquare = (row: number, col: number) => {
    return selectedPiece?.row === row && selectedPiece?.col === col;
  };

  const isPossibleMoveSquare = (row: number, col: number) => {
    return possibleMoves.some((move) => move.row === row && move.col === col);
  };

  const getMoveAtSquare = (row: number, col: number) => {
    return possibleMoves.find((move) => move.row === row && move.col === col);
  };

  return {
    mode: "local",
    isAvailable: true,
    unavailableReason: null,
    gameState,
    pieces,
    currentTurn,
    result,
    possibleMoves,
    lastMovedPieceId,
    promotedPieceId,
    pendingMoveSound,
    handlePieceClick,
    handleSquareClick,
    resetGame,
    consumePendingMoveSound,
    isSelectedSquare,
    isPossibleMoveSquare,
    getMoveAtSquare,
  };
};
