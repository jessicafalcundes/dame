import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type { GameController, MoveSound } from "../game/controller";
import { createInitialGameState, getLegalMovesForPiece } from "../game/engine";
import type { MoveOption, Piece, PlayerId } from "../game/types";
import type {
  ClientToServerEvents,
  MatchSyncEvent,
  RoomSnapshot,
  ServerToClientEvents,
} from "../online/events";

type SelectedPiece = {
  id: string;
  row: number;
  col: number;
};

type ConnectionStatus = "idle" | "connecting" | "connected" | "error";

type OnlineSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export type OnlineGameController = GameController & {
  room: RoomSnapshot | null;
  roomCode: string | null;
  shareUrl: string | null;
  connectionStatus: ConnectionStatus;
  errorMessage: string | null;
  selfConnectionId: string | null;
  selfSeat: PlayerId | null;
  isInRoom: boolean;
  isRoomReady: boolean;
  createRoom: (playerName: string) => void;
  joinRoom: (playerName: string, roomCode: string) => void;
  leaveRoom: () => void;
};

const EMPTY_GAME_STATE = createInitialGameState();

const getRealtimeServerUrl = () => {
  const configuredUrl = import.meta.env.VITE_SERVER_URL?.trim();

  if (configuredUrl) {
    return configuredUrl;
  }

  if (import.meta.env.DEV) {
    return "http://localhost:3001";
  }

  return window.location.origin;
};

const buildShareUrl = (roomCode: string) => {
  const shareUrl = new URL(window.location.origin + window.location.pathname);
  shareUrl.searchParams.set("mode", "online");
  shareUrl.searchParams.set("room", roomCode);
  return shareUrl.toString();
};

const getSelfSeat = (
  room: RoomSnapshot | null,
  selfConnectionId: string | null
): PlayerId | null => {
  if (!room || !selfConnectionId) return null;

  const player = room.players.find(
    (entry) => entry.connectionId === selfConnectionId
  );

  return player?.seat ?? null;
};

const getRoomReady = (room: RoomSnapshot | null) => {
  if (!room) return false;

  const seatOneFilled = room.players.some((player) => player.seat === 1);
  const seatTwoFilled = room.players.some((player) => player.seat === 2);

  return seatOneFilled && seatTwoFilled;
};

export const useOnlineGame = (): OnlineGameController => {
  const socketRef = useRef<OnlineSocket | null>(null);
  const selfConnectionIdRef = useRef<string | null>(null);

  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [selfConnectionId, setSelfConnectionId] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedPiece, setSelectedPiece] = useState<SelectedPiece | null>(null);
  const [possibleMoves, setPossibleMoves] = useState<MoveOption[]>([]);
  const [lastMovedPieceId, setLastMovedPieceId] = useState<string | null>(null);
  const [promotedPieceId, setPromotedPieceId] = useState<string | null>(null);
  const [pendingMoveSound, setPendingMoveSound] = useState<MoveSound | null>(
    null
  );

  const gameState = room?.gameState ?? EMPTY_GAME_STATE;
  const pieces = gameState.pieces;
  const currentTurn = gameState.currentTurn;
  const result = gameState.result;
  const roomCode = room?.code ?? null;
  const selfSeat = getSelfSeat(room, selfConnectionId);
  const isRoomReady = getRoomReady(room);
  const shareUrl = roomCode ? buildShareUrl(roomCode) : null;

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

  const clearBoardFeedback = () => {
    setSelectedPiece(null);
    setPossibleMoves([]);
    setLastMovedPieceId(null);
    setPromotedPieceId(null);
    setPendingMoveSound(null);
  };

  const resetRoomState = () => {
    setRoom(null);
    setSelfConnectionId(null);
    selfConnectionIdRef.current = null;
    setConnectionStatus("idle");
    setErrorMessage(null);
    clearBoardFeedback();
  };

  const applyRoomIdentity = (
    nextSelfConnectionId: string,
    nextRoom: RoomSnapshot
  ) => {
    selfConnectionIdRef.current = nextSelfConnectionId;
    setSelfConnectionId(nextSelfConnectionId);
    setRoom(nextRoom);
    setConnectionStatus("connected");
    setErrorMessage(null);
    clearBoardFeedback();
  };

  const applyMatchSync = (event: MatchSyncEvent) => {
    setRoom(event.room);

    const nextSelfSeat = getSelfSeat(event.room, selfConnectionIdRef.current);
    const nextRoomReady = getRoomReady(event.room);

    if (event.lastMove) {
      const { effect, bySeat } = event.lastMove;

      setLastMovedPieceId(effect.movedPieceId);

      if (effect.didPromote) {
        setPromotedPieceId(effect.movedPieceId);
        setPendingMoveSound("king");
      } else if (effect.didCapture) {
        setPendingMoveSound("capture");
      } else {
        setPendingMoveSound("move");
      }

      if (
        nextRoomReady &&
        nextSelfSeat === bySeat &&
        effect.mustContinueCapture
      ) {
        const movedPiece = event.room.gameState.pieces.find(
          (piece) => piece.id === effect.movedPieceId
        );

        if (movedPiece) {
          setSelectedPiece({
            id: movedPiece.id,
            row: movedPiece.row,
            col: movedPiece.col,
          });
          setPossibleMoves(
            getLegalMovesForPiece(event.room.gameState, movedPiece.id)
          );
          return;
        }
      }
    }

    if (event.reason === "match-reset" || event.reason === "player-left") {
      setLastMovedPieceId(null);
      setPromotedPieceId(null);
      setPendingMoveSound(null);
    }

    setSelectedPiece(null);
    setPossibleMoves([]);
  };

  const ensureSocket = () => {
    if (socketRef.current) {
      return socketRef.current;
    }

    const socket = io(getRealtimeServerUrl(), {
      autoConnect: true,
      transports: ["websocket"],
    });

    socket.on("connect", () => {
      setConnectionStatus("connected");
      setErrorMessage(null);
    });

    socket.on("connect_error", () => {
      setConnectionStatus("error");
      setErrorMessage(
        "Nao foi possivel conectar ao servidor online. Verifique se ele esta rodando."
      );
    });

    socket.on("disconnect", () => {
      resetRoomState();
    });

    socket.on("room:error", (payload) => {
      setErrorMessage(payload.message);

      if (payload.code === "out-of-date-state") {
        setSelectedPiece(null);
        setPossibleMoves([]);
      }
    });

    socket.on("room:created", ({ selfConnectionId: nextId, room: nextRoom }) => {
      applyRoomIdentity(nextId, nextRoom);
    });

    socket.on("room:joined", ({ selfConnectionId: nextId, room: nextRoom }) => {
      applyRoomIdentity(nextId, nextRoom);
    });

    socket.on("match:sync", (event) => {
      applyMatchSync(event);
    });

    socketRef.current = socket;
    return socket;
  };

  const leaveRoom = () => {
    const socket = socketRef.current;

    if (socket) {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    }

    resetRoomState();
  };

  const createRoom = (playerName: string) => {
    const trimmedName = playerName.trim();
    if (!trimmedName) {
      setErrorMessage("Digite um nome para criar a sala.");
      return;
    }

    if (roomCode) {
      leaveRoom();
    }

    setConnectionStatus("connecting");
    setErrorMessage(null);

    const socket = ensureSocket();
    socket.emit("room:create", {
      playerName: trimmedName,
    });
  };

  const joinRoom = (playerName: string, nextRoomCode: string) => {
    const trimmedName = playerName.trim();
    const normalizedCode = nextRoomCode.trim().toUpperCase();

    if (!trimmedName) {
      setErrorMessage("Digite um nome para entrar na sala.");
      return;
    }

    if (!normalizedCode) {
      setErrorMessage("Informe o codigo da sala.");
      return;
    }

    if (roomCode) {
      leaveRoom();
    }

    setConnectionStatus("connecting");
    setErrorMessage(null);

    const socket = ensureSocket();
    socket.emit("room:join", {
      roomCode: normalizedCode,
      playerName: trimmedName,
    });
  };

  const resetGame = () => {
    if (!roomCode || !socketRef.current) {
      clearBoardFeedback();
      return;
    }

    socketRef.current.emit("match:reset", {
      roomCode,
    });
  };

  const handlePieceClick = (piece: Piece) => {
    if (!room || !isRoomReady || !selfSeat || result) return;
    if (selfSeat !== currentTurn) return;
    if (piece.player !== selfSeat) return;

    const moves = getLegalMovesForPiece(gameState, piece.id);

    setSelectedPiece({
      id: piece.id,
      row: piece.row,
      col: piece.col,
    });
    setPossibleMoves(moves);
    setErrorMessage(null);
  };

  const handleSquareClick = (row: number, col: number) => {
    if (!room || !roomCode || !socketRef.current) return;
    if (!isRoomReady || !selfSeat || selfSeat !== currentTurn || result) return;

    const clickedMove = possibleMoves.find(
      (move) => move.row === row && move.col === col
    );

    if (!selectedPiece || !clickedMove) return;

    socketRef.current.emit("move:submit", {
      roomCode,
      move: {
        pieceId: selectedPiece.id,
        row,
        col,
      },
      expectedVersion: room.version,
    });

    setSelectedPiece(null);
    setPossibleMoves([]);
    setErrorMessage(null);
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
    mode: "online",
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
    room,
    roomCode,
    shareUrl,
    connectionStatus,
    errorMessage,
    selfConnectionId,
    selfSeat,
    isInRoom: Boolean(room),
    isRoomReady,
    createRoom,
    joinRoom,
    leaveRoom,
  };
};
