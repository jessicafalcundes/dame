import type { GameState, MoveEffect, MoveInput, PlayerId } from "../game/types";

export type RoomCode = string;

export type RoomStatus = "waiting" | "playing" | "finished";

export type MatchSyncReason =
  | "room-created"
  | "player-joined"
  | "move-applied"
  | "match-reset"
  | "player-left"
  | "reconnected";

export type OnlinePlayer = {
  connectionId: string;
  name: string;
  seat: PlayerId | null;
  connected: boolean;
};

export type RoomSnapshot = {
  code: RoomCode;
  hostConnectionId: string;
  status: RoomStatus;
  version: number;
  players: OnlinePlayer[];
  gameState: GameState;
};

export type CreateRoomRequest = {
  playerName: string;
};

export type CreateRoomResponse = {
  selfConnectionId: string;
  room: RoomSnapshot;
};

export type JoinRoomRequest = {
  roomCode: RoomCode;
  playerName: string;
};

export type JoinRoomResponse = {
  selfConnectionId: string;
  room: RoomSnapshot;
};

export type SubmitMoveRequest = {
  roomCode: RoomCode;
  move: MoveInput;
  expectedVersion: number;
};

export type ResetMatchRequest = {
  roomCode: RoomCode;
};

export type MatchSyncMove = {
  bySeat: PlayerId;
  move: MoveInput;
  effect: MoveEffect;
};

export type MatchSyncEvent = {
  room: RoomSnapshot;
  reason: MatchSyncReason;
  lastMove?: MatchSyncMove | null;
};

export type RoomErrorCode =
  | "room-not-found"
  | "room-full"
  | "room-not-ready"
  | "invalid-move"
  | "out-of-date-state"
  | "not-your-turn";

export type RoomErrorEvent = {
  code: RoomErrorCode;
  message: string;
  roomCode?: RoomCode;
};

export type ClientToServerEvents = {
  "room:create": (payload: CreateRoomRequest) => void;
  "room:join": (payload: JoinRoomRequest) => void;
  "move:submit": (payload: SubmitMoveRequest) => void;
  "match:reset": (payload: ResetMatchRequest) => void;
};

export type ServerToClientEvents = {
  "room:created": (payload: CreateRoomResponse) => void;
  "room:joined": (payload: JoinRoomResponse) => void;
  "match:sync": (payload: MatchSyncEvent) => void;
  "room:error": (payload: RoomErrorEvent) => void;
};
