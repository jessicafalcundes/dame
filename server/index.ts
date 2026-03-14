import { createReadStream, existsSync } from "node:fs";
import { stat } from "node:fs/promises";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { extname, resolve } from "node:path";
import { Server, type Socket } from "socket.io";
import { applyMove, createInitialGameState } from "../src/game/engine.ts";
import type { GameState, PlayerId } from "../src/game/types.ts";
import type {
  ClientToServerEvents,
  MatchSyncMove,
  RoomCode,
  RoomErrorCode,
  MatchSyncReason,
  RoomSnapshot,
  RoomStatus,
  ServerToClientEvents,
} from "../src/online/events.ts";

type PlayerRecord = {
  connectionId: string;
  name: string;
  seat: PlayerId;
  connected: boolean;
};

type RoomRecord = {
  code: RoomCode;
  hostConnectionId: string;
  players: Map<PlayerId, PlayerRecord>;
  gameState: GameState;
  version: number;
  status: RoomStatus;
};

const PORT = Number(process.env.PORT ?? 3001);
const DIST_DIR = resolve(process.cwd(), "dist");

const rooms = new Map<RoomCode, RoomRecord>();
const socketToRoom = new Map<string, RoomCode>();

const CONTENT_TYPES: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const getContentType = (filePath: string) => {
  return CONTENT_TYPES[extname(filePath)] ?? "application/octet-stream";
};

const createRoomCode = () => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  while (true) {
    let code = "";

    for (let index = 0; index < 6; index += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }

    if (!rooms.has(code)) {
      return code;
    }
  }
};

const getRoomStatus = (room: RoomRecord): RoomStatus => {
  if (room.players.size < 2) {
    return "waiting";
  }

  return room.gameState.result ? "finished" : "playing";
};

const toSnapshot = (room: RoomRecord): RoomSnapshot => ({
  code: room.code,
  hostConnectionId: room.hostConnectionId,
  status: getRoomStatus(room),
  version: room.version,
  players: Array.from(room.players.values()).sort((left, right) => {
    return left.seat - right.seat;
  }),
  gameState: room.gameState,
});

const getSeatForSocket = (
  room: RoomRecord,
  socketId: string
): PlayerId | null => {
  for (const [seat, player] of room.players.entries()) {
    if (player.connectionId === socketId) {
      return seat;
    }
  }

  return null;
};

const getAvailableSeat = (room: RoomRecord): PlayerId | null => {
  if (!room.players.has(1)) return 1;
  if (!room.players.has(2)) return 2;
  return null;
};

const removePlayerFromRoom = (socketId: string) => {
  const roomCode = socketToRoom.get(socketId);
  if (!roomCode) return null;

  socketToRoom.delete(socketId);

  const room = rooms.get(roomCode);
  if (!room) return null;

  const seat = getSeatForSocket(room, socketId);
  if (!seat) return null;

    room.players.delete(seat);

    if (room.hostConnectionId === socketId) {
      const nextHost = room.players.values().next().value as PlayerRecord | undefined;
      room.hostConnectionId = nextHost?.connectionId ?? "";
    }

    if (room.players.size > 0 && room.players.size < 2) {
      room.gameState = createInitialGameState();
      room.version += 1;
    }

    if (room.players.size === 0) {
      rooms.delete(room.code);
    }

  return room;
};

const emitRoomError = (
  socket: Socket<ClientToServerEvents, ServerToClientEvents>,
  code: RoomErrorCode,
  message: string,
  roomCode?: RoomCode
) => {
  socket.emit("room:error", {
    code,
    message,
    roomCode,
  });
};

const serveRequest = async (
  request: IncomingMessage,
  response: ServerResponse<IncomingMessage>
) => {
  if (!request.url) {
    response.writeHead(400).end("Bad request");
    return;
  }

  const requestUrl = new URL(request.url, "http://localhost");

  if (requestUrl.pathname === "/health") {
    response.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
    });
    response.end(JSON.stringify({ ok: true }));
    return;
  }

  if (!existsSync(DIST_DIR)) {
    response.writeHead(200, {
      "Content-Type": "text/plain; charset=utf-8",
    });
    response.end(
      "Servidor online ativo. Em desenvolvimento, rode o frontend com `npm run dev:client`."
    );
    return;
  }

  const requestedPath =
    requestUrl.pathname === "/"
      ? "/index.html"
      : decodeURIComponent(requestUrl.pathname);

  const resolvedPath = resolve(DIST_DIR, `.${requestedPath}`);
  const isSafePath = resolvedPath.startsWith(DIST_DIR);

  if (!isSafePath) {
    response.writeHead(403).end("Forbidden");
    return;
  }

  let filePath = resolvedPath;

  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) {
      filePath = resolve(DIST_DIR, "index.html");
    }
  } catch {
    filePath = resolve(DIST_DIR, "index.html");
  }

  response.writeHead(200, {
    "Content-Type": getContentType(filePath),
    "Cache-Control": filePath.endsWith("index.html")
      ? "no-cache"
      : "public, max-age=31536000, immutable",
  });

  createReadStream(filePath).pipe(response);
};

const httpServer = createServer((request, response) => {
  void serveRequest(request, response);
});

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: true,
    credentials: true,
  },
});

const syncRoom = (
  room: RoomRecord,
  reason: MatchSyncReason,
  lastMove: MatchSyncMove | null = null
) => {
  room.status = getRoomStatus(room);

  io.to(room.code).emit("match:sync", {
    room: toSnapshot(room),
    reason,
    lastMove,
  });
};

io.on("connection", (socket) => {
  socket.on("room:create", ({ playerName }) => {
    const trimmedName = playerName.trim();

    if (!trimmedName) {
      emitRoomError(socket, "invalid-move", "Digite um nome para criar a sala.");
      return;
    }

    const previousRoom = removePlayerFromRoom(socket.id);
    if (previousRoom && previousRoom.players.size > 0) {
      syncRoom(previousRoom, "player-left");
    }

    const roomCode = createRoomCode();
    const room: RoomRecord = {
      code: roomCode,
      hostConnectionId: socket.id,
      players: new Map([
        [
          1,
          {
            connectionId: socket.id,
            name: trimmedName,
            seat: 1,
            connected: true,
          },
        ],
      ]),
      gameState: createInitialGameState(),
      version: 1,
      status: "waiting",
    };

    rooms.set(roomCode, room);
    socketToRoom.set(socket.id, roomCode);
    void socket.join(roomCode);

    socket.emit("room:created", {
      selfConnectionId: socket.id,
      room: toSnapshot(room),
    });

    syncRoom(room, "room-created");
  });

  socket.on("room:join", ({ roomCode, playerName }) => {
    const normalizedCode = roomCode.trim().toUpperCase();
    const trimmedName = playerName.trim();

    if (!normalizedCode) {
      emitRoomError(socket, "room-not-found", "Informe o codigo da sala.");
      return;
    }

    if (!trimmedName) {
      emitRoomError(socket, "invalid-move", "Digite um nome para entrar na sala.");
      return;
    }

    const room = rooms.get(normalizedCode);
    if (!room) {
      emitRoomError(socket, "room-not-found", "Sala nao encontrada.", normalizedCode);
      return;
    }

    const seat = getAvailableSeat(room);
    if (!seat) {
      emitRoomError(socket, "room-full", "A sala ja esta cheia.", normalizedCode);
      return;
    }

    const previousRoom = removePlayerFromRoom(socket.id);
    if (previousRoom && previousRoom.players.size > 0) {
      syncRoom(previousRoom, "player-left");
    }

    room.players.set(seat, {
      connectionId: socket.id,
      name: trimmedName,
      seat,
      connected: true,
    });

    socketToRoom.set(socket.id, normalizedCode);
    void socket.join(normalizedCode);

    socket.emit("room:joined", {
      selfConnectionId: socket.id,
      room: toSnapshot(room),
    });

    syncRoom(room, "player-joined");
  });

  socket.on("move:submit", ({ roomCode, move, expectedVersion }) => {
    const normalizedCode = roomCode.trim().toUpperCase();
    const room = rooms.get(normalizedCode);

    if (!room) {
      emitRoomError(socket, "room-not-found", "Sala nao encontrada.", normalizedCode);
      return;
    }

    if (room.players.size < 2) {
      emitRoomError(
        socket,
        "room-not-ready",
        "Aguardando o segundo vampiro entrar na sala.",
        normalizedCode
      );
      return;
    }

    const playerSeat = getSeatForSocket(room, socket.id);
    if (!playerSeat) {
      emitRoomError(socket, "room-not-found", "Voce nao faz parte desta sala.", normalizedCode);
      return;
    }

    if (expectedVersion !== room.version) {
      emitRoomError(
        socket,
        "out-of-date-state",
        "Sua partida esta desatualizada. Sincronizando novamente.",
        normalizedCode
      );
      syncRoom(room, "reconnected");
      return;
    }

    if (room.gameState.currentTurn !== playerSeat) {
      emitRoomError(socket, "not-your-turn", "Ainda nao e a sua vez.", normalizedCode);
      return;
    }

    const moveResult = applyMove(room.gameState, move);
    if (!moveResult) {
      emitRoomError(socket, "invalid-move", "Jogada invalida.", normalizedCode);
      return;
    }

    room.gameState = moveResult.state;
    room.version += 1;
    room.status = getRoomStatus(room);

    syncRoom(room, "move-applied", {
      bySeat: playerSeat,
      move,
      effect: moveResult.effect,
    });
  });

  socket.on("match:reset", ({ roomCode }) => {
    const normalizedCode = roomCode.trim().toUpperCase();
    const room = rooms.get(normalizedCode);

    if (!room) {
      emitRoomError(socket, "room-not-found", "Sala nao encontrada.", normalizedCode);
      return;
    }

    const playerSeat = getSeatForSocket(room, socket.id);
    if (!playerSeat) {
      emitRoomError(socket, "room-not-found", "Voce nao faz parte desta sala.", normalizedCode);
      return;
    }

    room.gameState = createInitialGameState();
    room.version += 1;
    room.status = getRoomStatus(room);

    syncRoom(room, "match-reset");
  });

  socket.on("disconnect", () => {
    const room = removePlayerFromRoom(socket.id);
    if (!room || room.players.size === 0) {
      return;
    }

    syncRoom(room, "player-left");
  });
});

httpServer.listen(PORT, () => {
  console.log(`dame online server listening on http://localhost:${PORT}`);
});
