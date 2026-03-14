import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { GameMode } from "./game/controller";
import { getPieceAtPosition } from "./game/engine";
import type { WinReason } from "./game/types";
import { useLocalGame } from "./hooks/useLocalGame";
import { useOnlineGame } from "./hooks/useOnlineGame";

type PieceColor = "vinho" | "roxo";

type PlayerConfig = {
  name: string;
  color: PieceColor;
};

type Track = {
  title: string;
  artist: string;
  videoId: string;
};

type YouTubeVideoData = {
  video_id?: string;
  title?: string;
  author?: string;
};

type YouTubePlayer = {
  getPlayerState: () => number;
  getVideoData: () => YouTubeVideoData;
  isMuted: () => boolean;
  setVolume: (volume: number) => void;
  cuePlaylist: (playlist: string[]) => void;
  pauseVideo: () => void;
  playVideo: () => void;
  nextVideo: () => void;
  previousVideo: () => void;
  mute: () => void;
  unMute: () => void;
  loadPlaylist: (
    playlist: string[],
    index?: number,
    startSeconds?: number
  ) => void;
};

type YouTubePlayerState = {
  PLAYING: number;
};

type YouTubeApi = {
  Player: new (
    elementId: string,
    config: {
      width: string;
      height: string;
      videoId: string;
      playerVars: {
        autoplay: 0 | 1;
        controls: 0 | 1;
        playsinline: 0 | 1;
        rel: 0 | 1;
      };
      events: {
        onReady: (event: { target: YouTubePlayer }) => void;
        onStateChange: () => void;
      };
    }
  ) => YouTubePlayer;
  PlayerState: YouTubePlayerState;
};

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady: () => void;
  }
}

const MANUAL_TRACKS: Track[] = [
  { title: "Nightmare", artist: "Avenged Sevenfold", videoId: "kL0hUgSPhmA" },
  { title: "Origin", artist: "Evanescence", videoId: "vylVNS7U4Zw" },
  { title: "Critical Acclaim", artist: "Avenged Sevenfold", videoId: "UM9vgmOR9GU" },
  { title: "Exodus", artist: "Evanescence", videoId: "HTPWWeJPX4Q" },
  { title: "Whisper", artist: "Evanescence", videoId: "pvQ4d5e-2DY" },
  { title: "Scream", artist: "Avenged Sevenfold", videoId: "Hg7lIkZdTPk" },
  { title: "Imaginary", artist: "Evanescence", videoId: "zsGo_1ITdww" },
  { title: "Gunslinger", artist: "Avenged Sevenfold", videoId: "3vDetD8cW_o" },
  { title: "My Immortal", artist: "Evanescence", videoId: "2-cKKP4weCI" },
  { title: "Brompton Cocktail", artist: "Avenged Sevenfold", videoId: "4mz24pUxV2k" },
  { title: "Lost", artist: "Avenged Sevenfold", videoId: "-4Ug-Axl7Lg" },
  { title: "A Little Piece of Heaven", artist: "Avenged Sevenfold", videoId: "0ZJRLkILb68" },
  { title: "Blinded in Chains", artist: "Avenged Sevenfold", videoId: "TYgxM_suaUw" },
  { title: "Seize The Day", artist: "Avenged Sevenfold", videoId: "jUkoL9RE72o" },
  { title: "Bat Country", artist: "Avenged Sevenfold", videoId: "dsuln1LKbzk" },
  { title: "Unholy Confessions", artist: "Avenged Sevenfold", videoId: "I-QaFWURsMU" },
  { title: "Where Will You Go", artist: "Evanescence", videoId: "uv0TExTF-Og" },
  { title: "Second Heartbeat", artist: "Avenged Sevenfold", videoId: "bXbTtU252yM" },
  { title: "Stinkfist", artist: "TOOL", videoId: "M1tIH55Bo8k" },
  { title: "H.", artist: "TOOL", videoId: "bg8vTSyHFkQ" },
  { title: "Forty Six & 2", artist: "TOOL", videoId: "GIuZUCpm9hc" },
  { title: "Radiant Eclipse", artist: "Avenged Sevenfold", videoId: "Eh6aOZvUTUM" },
  { title: "Field of Innocence", artist: "Evanescence", videoId: "83NwFaNAXt8" },
  { title: "Even In Death", artist: "Evanescence", videoId: "9btPqVRZIlY" },
  { title: "Anywhere", artist: "Evanescence", videoId: "uAMy5h-FRO4" },
  { title: "Thoughtless", artist: "Evanescence", videoId: "wtC744jVWmE" },
  { title: "Lithium", artist: "Evanescence", videoId: "PJGpsL_XYQI" },
  { title: "Call Me When You're Sober", artist: "Evanescence", videoId: "_RrA-R5VHQs" },
  { title: "Lies", artist: "Evanescence", videoId: "kSZU-1eCEto" },
  { title: "Away From Me", artist: "Evanescence", videoId: "fY3C92329-0" },
  { title: "Eternal", artist: "Evanescence", videoId: "fnKYZpxB_hM" },
  { title: "Anywhere Hidden Outtake", artist: "Evanescence", videoId: "obnQCQGpQ8o" },
  { title: "Blessed With A Curse", artist: "Bring Me The Horizon", videoId: "hS1Tei90C4A" },
  { title: "Her Voice Resides", artist: "Bullet For My Valentine", videoId: "GNdFbKqqclY" },
  { title: "All These Things I Hate", artist: "Bullet For My Valentine", videoId: "YE7enETEZQ8" },
  { title: "Dying in Your Arms", artist: "Trivium", videoId: "RVIqu_EEvY4" },
  { title: "My Curse", artist: "Killswitch Engage", videoId: "pfCI8NMq5xE" },
  { title: "Pneuma", artist: "TOOL", videoId: "5ClCaPmAA7s" },
  { title: "7empest", artist: "TOOL", videoId: "9D2R69gVyZ0" },
  { title: "The Pot", artist: "TOOL", videoId: "civuoU_NE38" },
];

const YOUTUBE_FIRST_VIDEO_ID = MANUAL_TRACKS[0].videoId;

const getWinReasonLabel = (reason: WinReason) => {
  return reason === "opponent-no-pieces"
    ? "adversário sem peças"
    : "adversário sem movimentos";
};

function App() {
  const [player1Name, setPlayer1Name] = useState("vampiro 1");
  const [player2Name, setPlayer2Name] = useState("vampiro 2");

  const [player1Color, setPlayer1Color] = useState<PieceColor>("vinho");
  const [player2Color, setPlayer2Color] = useState<PieceColor>("roxo");
  const [gameMode, setGameMode] = useState<GameMode>("local");
  const [onlineRoomCode, setOnlineRoomCode] = useState("");
  const [shareCopied, setShareCopied] = useState(false);

  const [gameStarted, setGameStarted] = useState(false);

  const [player1Config, setPlayer1Config] = useState<PlayerConfig | null>(null);
  const [player2Config, setPlayer2Config] = useState<PlayerConfig | null>(null);
  const localGame = useLocalGame();
  const onlineGame = useOnlineGame();
  const activeGame = gameMode === "online" ? onlineGame : localGame;
  const {
    pieces,
    currentTurn,
    result,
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
  } = activeGame;

  const [soundEnabled, setSoundEnabled] = useState(true);

  const moveAudioRef = useRef<HTMLAudioElement | null>(null);
  const captureAudioRef = useRef<HTMLAudioElement | null>(null);
  const kingAudioRef = useRef<HTMLAudioElement | null>(null);

  const youtubePlayerRef = useRef<YouTubePlayer | null>(null);
  const infoIntervalRef = useRef<number | null>(null);

  const [musicPanelOpen, setMusicPanelOpen] = useState(false);
  const [musicReady, setMusicReady] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [currentTrackTitle, setCurrentTrackTitle] = useState("Carregando playlist...");
  const [currentTrackArtist, setCurrentTrackArtist] = useState("YouTube");
  const [currentTrackIndex, setCurrentTrackIndex] = useState<number>(0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRoomCode = params.get("room")?.trim().toUpperCase() ?? "";
    const urlMode = params.get("mode");

    if (urlMode === "online" || urlRoomCode) {
      setGameMode("online");
    }

    if (urlRoomCode) {
      setOnlineRoomCode(urlRoomCode);
    }
  }, []);

  useEffect(() => {
    moveAudioRef.current = new Audio("/audio/move.mp3");
    captureAudioRef.current = new Audio("/audio/capture.mp3");
    kingAudioRef.current = new Audio("/audio/king.mp3");

    if (moveAudioRef.current) moveAudioRef.current.volume = 0.45;
    if (captureAudioRef.current) captureAudioRef.current.volume = 0.55;
    if (kingAudioRef.current) kingAudioRef.current.volume = 0.65;
  }, []);

  const playSound = useEffectEvent((type: "move" | "capture" | "king") => {
    if (!soundEnabled) return;

    const audioMap = {
      move: moveAudioRef.current,
      capture: captureAudioRef.current,
      king: kingAudioRef.current,
    };

    const audio = audioMap[type];
    if (!audio) return;

    audio.currentTime = 0;
    void audio.play().catch(() => {});
  });

  useEffect(() => {
    if (!pendingMoveSound) return;
    playSound(pendingMoveSound);
    consumePendingMoveSound();
  }, [consumePendingMoveSound, pendingMoveSound]);

  useEffect(() => {
    if (gameMode !== "online") return;

    if (onlineGame.isInRoom) {
      setGameStarted(true);
      return;
    }

    setGameStarted(false);
  }, [gameMode, onlineGame.isInRoom]);

  useEffect(() => {
    if (!onlineGame.roomCode) return;
    setOnlineRoomCode(onlineGame.roomCode);
  }, [onlineGame.roomCode]);

  useEffect(() => {
    if (!shareCopied) return;
    const timeout = window.setTimeout(() => setShareCopied(false), 1800);
    return () => window.clearTimeout(timeout);
  }, [shareCopied]);

  useEffect(() => {
    if (window.YT && window.YT.Player) {
      createYouTubePlayer();
      return;
    }

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );

    if (!existingScript) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.body.appendChild(script);
    }

    window.onYouTubeIframeAPIReady = () => {
      createYouTubePlayer();
    };

    return () => {
      if (infoIntervalRef.current) {
        window.clearInterval(infoIntervalRef.current);
      }
    };
  }, []);

  const refreshTrackInfo = () => {
    const player = youtubePlayerRef.current;
    if (!player) return;

    const data = player.getVideoData?.();
    const videoId = data?.video_id;

    if (videoId) {
      const foundIndex = MANUAL_TRACKS.findIndex(
        (track) => track.videoId === videoId
      );

      if (foundIndex >= 0) {
        setCurrentTrackIndex(foundIndex);
        setCurrentTrackTitle(MANUAL_TRACKS[foundIndex].title);
        setCurrentTrackArtist(MANUAL_TRACKS[foundIndex].artist);
      } else {
        if (data?.title) setCurrentTrackTitle(data.title);
        if (data?.author) setCurrentTrackArtist(data.author);
      }
    }

    const state = player.getPlayerState?.();
    setMusicPlaying(state === window.YT?.PlayerState?.PLAYING);
    setMusicMuted(player.isMuted?.() ?? false);
  };

  const createYouTubePlayer = useEffectEvent(() => {
    if (youtubePlayerRef.current) return;
    if (!window.YT || !window.YT.Player) return;

    youtubePlayerRef.current = new window.YT.Player("youtube-player-mount", {
      width: "200",
      height: "200",
      videoId: YOUTUBE_FIRST_VIDEO_ID,
      playerVars: {
        autoplay: 0,
        controls: 1,
        playsinline: 1,
        rel: 0,
      },
      events: {
        onReady: (event) => {
          event.target.setVolume(35);
          event.target.cuePlaylist(MANUAL_TRACKS.map((track) => track.videoId));
          setMusicReady(true);
          refreshTrackInfo();

          infoIntervalRef.current = window.setInterval(() => {
            refreshTrackInfo();
          }, 1200);
        },
        onStateChange: () => {
          refreshTrackInfo();
        },
      },
    });
  });

  const toggleMusicPlay = () => {
    const player = youtubePlayerRef.current;
    const yt = window.YT;
    if (!player || !musicReady || !yt) return;

    const state = player.getPlayerState();
    if (state === yt.PlayerState.PLAYING) {
      player.pauseVideo();
    } else {
      player.playVideo();
    }
  };

  const playNextTrack = () => {
    const player = youtubePlayerRef.current;
    if (!player || !musicReady) return;
    player.nextVideo();
  };

  const playPreviousTrack = () => {
    const player = youtubePlayerRef.current;
    if (!player || !musicReady) return;
    player.previousVideo();
  };

  const toggleMusicMute = () => {
    const player = youtubePlayerRef.current;
    if (!player || !musicReady) return;

    if (player.isMuted()) {
      player.unMute();
    } else {
      player.mute();
    }

    refreshTrackInfo();
  };

  const playTrackAtIndex = (index: number) => {
    const player = youtubePlayerRef.current;
    if (!player || !musicReady) return;

    player.loadPlaylist(MANUAL_TRACKS.map((track) => track.videoId), index, 0);
    setCurrentTrackIndex(index);
    setCurrentTrackTitle(MANUAL_TRACKS[index].title);
    setCurrentTrackArtist(MANUAL_TRACKS[index].artist);
  };

  const handleGameModeChange = (nextMode: GameMode) => {
    if (nextMode === gameMode) return;

    localGame.resetGame();
    onlineGame.leaveRoom();
    setGameStarted(false);
    setGameMode(nextMode);
  };

  const handleStart = () => {
    setPlayer1Config({
      name: player1Name || "Jogador 1",
      color: player1Color,
    });

    setPlayer2Config({
      name: player2Name || "Jogador 2",
      color: player2Color,
    });

    resetGame();
    setGameStarted(true);
  };

  const handleCreateOnlineRoom = () => {
    onlineGame.createRoom(player1Name);
  };

  const handleJoinOnlineRoom = () => {
    onlineGame.joinRoom(player1Name, onlineRoomCode);
  };

  const handleCopyInvite = async () => {
    if (!onlineGame.shareUrl) return;

    try {
      await navigator.clipboard.writeText(onlineGame.shareUrl);
      setShareCopied(true);
    } catch {
      setShareCopied(false);
    }
  };

  const handleNewMatch = () => {
    resetGame();
  };

  const handleBackToSalon = () => {
    if (gameMode === "online") {
      onlineGame.leaveRoom();
      setOnlineRoomCode("");
    } else {
      resetGame();
    }

    setGameStarted(false);
  };

  useEffect(() => {
    const url = new URL(window.location.href);

    if (gameMode === "online" && onlineGame.roomCode) {
      url.searchParams.set("mode", "online");
      url.searchParams.set("room", onlineGame.roomCode);
    } else if (gameMode === "online" && onlineRoomCode) {
      url.searchParams.set("mode", "online");
      url.searchParams.set("room", onlineRoomCode);
    } else {
      url.searchParams.delete("mode");
      url.searchParams.delete("room");
    }

    window.history.replaceState({}, "", url);
  }, [gameMode, onlineGame.roomCode, onlineRoomCode]);

  const displayPlayer1Config = useMemo<PlayerConfig | null>(() => {
    if (gameMode === "online") {
      const playerOne = onlineGame.room?.players.find((player) => player.seat === 1);

      return {
        name: playerOne?.name ?? "aguardando vampiro",
        color: "vinho",
      };
    }

    return player1Config;
  }, [gameMode, onlineGame.room, player1Config]);

  const displayPlayer2Config = useMemo<PlayerConfig | null>(() => {
    if (gameMode === "online") {
      const playerTwo = onlineGame.room?.players.find((player) => player.seat === 2);

      return {
        name: playerTwo?.name ?? "aguardando vampiro",
        color: "roxo",
      };
    }

    return player2Config;
  }, [gameMode, onlineGame.room, player2Config]);

  const currentTurnName = useMemo(() => {
    if (!displayPlayer1Config || !displayPlayer2Config) return "";
    return currentTurn === 1
      ? displayPlayer1Config.name
      : displayPlayer2Config.name;
  }, [currentTurn, displayPlayer1Config, displayPlayer2Config]);

  const winner = useMemo(() => {
    if (!result || !displayPlayer1Config || !displayPlayer2Config) return null;

    return result.winner === 1
      ? displayPlayer1Config.name
      : displayPlayer2Config.name;
  }, [result, displayPlayer1Config, displayPlayer2Config]);

  const winReason = result ? getWinReasonLabel(result.reason) : "";
  const onlineStatusText = useMemo(() => {
    if (gameMode !== "online") return "";
    if (onlineGame.errorMessage) return onlineGame.errorMessage;
    if (!onlineGame.isInRoom) {
      return "Crie uma sala ou entre por codigo para comecar a partida online.";
    }
    if (!onlineGame.isRoomReady) {
      return "Sala criada. Compartilhe o convite e aguarde outro vampiro entrar.";
    }
    if (onlineGame.selfSeat === currentTurn) {
      return "Sua vez de caçar.";
    }
    return `Aguarde. A vez esta com ${currentTurnName}.`;
  }, [
    currentTurn,
    currentTurnName,
    gameMode,
    onlineGame.errorMessage,
    onlineGame.isInRoom,
    onlineGame.isRoomReady,
    onlineGame.selfSeat,
  ]);

  const player1PiecesCount = useMemo(
    () => pieces.filter((piece) => piece.player === 1).length,
    [pieces]
  );

  const player2PiecesCount = useMemo(
    () => pieces.filter((piece) => piece.player === 2).length,
    [pieces]
  );

  const player1KingsCount = useMemo(
    () => pieces.filter((piece) => piece.player === 1 && piece.isKing).length,
    [pieces]
  );

  const player2KingsCount = useMemo(
    () => pieces.filter((piece) => piece.player === 2 && piece.isKing).length,
    [pieces]
  );

  const getColorHex = (color: PieceColor) => {
    return color === "vinho" ? "#7a1f3d" : "#4b1d6b";
  };

  const StickFigure = ({
    color,
    isKing,
  }: {
    color: PieceColor;
    isKing: boolean;
  }) => {
    const bodyColor = getColorHex(color);

    return (
      <svg
        viewBox="0 0 100 100"
        className={`stick-figure ${isKing ? "king-figure" : ""}`}
        aria-label={`Peça ${color}${isKing ? " dama" : ""}`}
      >
        {isKing && (
          <>
            <circle cx="50" cy="34" r="26" className="king-aura" />
            <circle cx="50" cy="22" r="16" className="king-halo" />
          </>
        )}

        <path
          d="M50 44 C42 34, 30 31, 20 36 C14 39, 11 46, 12 53 C17 48, 24 47, 31 50 C35 46, 40 44, 45 45"
          stroke={bodyColor}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M50 44 C58 34, 70 31, 80 36 C86 39, 89 46, 88 53 C83 48, 76 47, 69 50 C65 46, 60 44, 55 45"
          stroke={bodyColor}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        <circle
          cx="50"
          cy="22"
          r="11"
          stroke={bodyColor}
          strokeWidth="4.5"
          fill="none"
        />

        <circle
          cx="46"
          cy="20"
          r={isKing ? 1.8 : 1.2}
          fill={isKing ? "#ff2f4f" : bodyColor}
          className={isKing ? "king-eye" : ""}
        />
        <circle
          cx="54"
          cy="20"
          r={isKing ? 1.8 : 1.2}
          fill={isKing ? "#ff2f4f" : bodyColor}
          className={isKing ? "king-eye" : ""}
        />

        <path
          d="M45 26 Q47 29 49 26 Q50 30 51 26 Q53 29 55 26"
          stroke={bodyColor}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        <line
          x1="50"
          y1="33"
          x2="50"
          y2="62"
          stroke={bodyColor}
          strokeWidth="4.5"
          strokeLinecap="round"
        />

        <line
          x1="34"
          y1="45"
          x2="66"
          y2="45"
          stroke={bodyColor}
          strokeWidth="4.5"
          strokeLinecap="round"
        />

        <line
          x1="50"
          y1="62"
          x2="38"
          y2="83"
          stroke={bodyColor}
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <line
          x1="50"
          y1="62"
          x2="62"
          y2="83"
          stroke={bodyColor}
          strokeWidth="4.5"
          strokeLinecap="round"
        />

        {isKing ? (
          <>
            <path
              d="M35 12 L40 5 L46 12 L50 4 L54 12 L60 5 L65 12"
              stroke={bodyColor}
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M37 12 H63"
              stroke={bodyColor}
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle cx="40" cy="5" r="1.4" fill="#ff2f4f" />
            <circle cx="50" cy="4" r="1.4" fill="#ff2f4f" />
            <circle cx="60" cy="5" r="1.4" fill="#ff2f4f" />
          </>
        ) : (
          <path
            d="M41 14 L45 10 L50 14 L55 10 L59 14"
            stroke={bodyColor}
            strokeWidth="3.3"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        )}
      </svg>
    );
  };

  const renderBoard = () => {
    const squares = [];

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const isDark = (row + col) % 2 !== 0;
        const piece = getPieceAtPosition(pieces, row, col);

        const pieceColor =
          piece?.player === 1
            ? displayPlayer1Config?.color
            : displayPlayer2Config?.color;

        const isSelected = isSelectedSquare(row, col);
        const isPossibleMove = isPossibleMoveSquare(row, col);
        const moveData = getMoveAtSquare(row, col);
        const isLastMoved = piece?.id === lastMovedPieceId;
        const isRecentlyPromoted = piece?.id === promotedPieceId;

        squares.push(
          <div
            key={`${row}-${col}`}
            className={`square ${isDark ? "dark" : "light"} ${
              isSelected ? "selected-square" : ""
            } ${isPossibleMove ? "possible-move" : ""}`}
            onClick={() => handleSquareClick(row, col)}
          >
            {piece && pieceColor && (
              <button
                type="button"
                className={`piece-button ${isSelected ? "piece-selected" : ""} ${
                  isLastMoved ? "piece-moved" : ""
                } ${isRecentlyPromoted ? "piece-promoted" : ""}`}
                onClick={(event) => {
                  event.stopPropagation();
                  handlePieceClick(piece);
                }}
              >
                <div className="piece">
                  <StickFigure color={pieceColor} isKing={piece.isKing} />
                </div>
              </button>
            )}

            {isPossibleMove && (
              <div
                className={`move-dot ${moveData?.isCapture ? "capture-dot" : ""}`}
              />
            )}
          </div>
        );
      }
    }

    return squares;
  };

  const winnerSubtitle =
    winReason === "adversário sem peças"
      ? "A noite pertence a quem deixou o inimigo sem sangue."
      : "A noite pertence a quem deixou o inimigo sem saída.";

  return (
    <>
      <div className="music-bar">
        <button className="music-icon-button" onClick={playPreviousTrack}>
          ⏮
        </button>
        <button className="music-icon-button" onClick={toggleMusicPlay}>
          {musicPlaying ? "⏸" : "▶"}
        </button>
        <button className="music-icon-button" onClick={playNextTrack}>
          ⏭
        </button>

        <div className="music-meta">
          <strong className="music-title">{currentTrackTitle}</strong>
          <span className="music-artist">{currentTrackArtist}</span>
        </div>

        <button className="music-icon-button" onClick={toggleMusicMute}>
          {musicMuted ? "🔇" : "🔊"}
        </button>

        <button
          className="music-icon-button"
          onClick={() => setMusicPanelOpen((prev) => !prev)}
        >
          ☰
        </button>
      </div>

      {musicPanelOpen && (
        <div className="music-panel">
          <p className="music-panel-title">Playlist</p>

          <div className="playlist-list">
            {MANUAL_TRACKS.map((track, index) => {
              const isActive = index === currentTrackIndex;

              return (
                <button
                  key={`${track.videoId}-${index}`}
                  type="button"
                  className={`playlist-item ${
                    isActive ? "playlist-item-active" : ""
                  }`}
                  onClick={() => playTrackAtIndex(index)}
                >
                  <span className="playlist-item-title">{track.title}</span>
                  <span className="playlist-item-artist">{track.artist}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="youtube-player-shell">
        <div id="youtube-player-mount" />
      </div>

      {winner && (
        <div className="victory-overlay">
          <div className="victory-modal">
            <div className="victory-ornament">✦</div>
            <p className="victory-kicker">vencedor da noite</p>
            <h2>{winner}</h2>
            <p className="victory-subtitle">{winnerSubtitle}</p>
            <p className="victory-reason">Motivo: {winReason}</p>

            <div className="victory-actions">
              <button className="secondary-button" onClick={handleNewMatch}>
                Jogar novamente
              </button>
            </div>
          </div>
        </div>
      )}

      {gameStarted && displayPlayer1Config && displayPlayer2Config ? (
        <div className="app with-music-bar">
          <div className="game-layout">
            <div className="game-info">
              <div className="game-info-header">
                <h1 className="logo-title">dame</h1>
              </div>

              {gameMode === "online" && (
                <div className="room-card">
                  <strong>
                    sala {onlineGame.roomCode ?? "------"}
                  </strong>
                  <span>
                    {onlineGame.selfSeat
                      ? `você é o vampiro ${onlineGame.selfSeat}`
                      : "aguardando assento"}
                  </span>
                  <span>
                    {onlineGame.connectionStatus === "connecting"
                      ? "conectando ao salão..."
                      : onlineStatusText}
                  </span>

                  {onlineGame.shareUrl && (
                    <button
                      className="secondary-button room-action-button"
                      onClick={handleCopyInvite}
                    >
                      {shareCopied ? "convite copiado" : "copiar convite"}
                    </button>
                  )}
                </div>
              )}

              <div className="players-summary">
                <div className="summary-card">
                  <strong>{displayPlayer1Config.name}</strong>
                  <span>Peças vinho</span>
                  <span className="score-text">
                    Restantes: {player1PiecesCount} • Damas: {player1KingsCount}
                  </span>
                </div>

                <div className="summary-card">
                  <strong>{displayPlayer2Config.name}</strong>
                  <span>Peças roxo escuro</span>
                  <span className="score-text">
                    Restantes: {player2PiecesCount} • Damas: {player2KingsCount}
                  </span>
                </div>
              </div>

              {winner ? (
                <div className="victory-box">
                  <p className="turn-text">
                    Vencedor da noite: <strong>{winner}</strong>
                  </p>
                  <p className="hint-text">Motivo: {winReason}</p>
                </div>
              ) : gameMode === "online" && !onlineGame.isRoomReady ? (
                <>
                  <p className="turn-text">
                    Aguardando outro vampiro entrar na sala.
                  </p>
                  <p className="hint-text">
                    Compartilhe o convite acima. Quando a sala ficar completa, o
                    tabuleiro sincroniza automaticamente para os dois jogadores.
                  </p>
                </>
              ) : (
                <>
                  <p className="turn-text">
                    Vez de caçar: <strong>{currentTurnName}</strong>
                  </p>

                  <p className="hint-text">
                    {gameMode === "online"
                      ? onlineStatusText
                      : "Captura é opcional. Você pode escolher entre atacar ou guardar a peça para estratégia."}
                  </p>
                </>
              )}

              <button
                className="secondary-button"
                onClick={() => setSoundEnabled((prev) => !prev)}
              >
                {soundEnabled ? "Som: ligado" : "Som: desligado"}
              </button>

              <button className="secondary-button" onClick={handleNewMatch}>
                Nova partida
              </button>

              <button
                className="secondary-button"
                onClick={handleBackToSalon}
              >
                Voltar ao salão
              </button>
            </div>

            <div className="board">{renderBoard()}</div>
          </div>
        </div>
      ) : (
        <div className="app with-music-bar">
          <div className="card">
            <h1 className="logo-title">dame</h1>
            <p className="subtitle">
              damas e muito rock
            </p>

            <section className="player-box mode-box">
              <h2>modo da noite</h2>

              <label>
                Tipo de partida
                <select
                  value={gameMode}
                  onChange={(e) =>
                    handleGameModeChange(e.target.value as GameMode)
                  }
                >
                  <option value="local">local</option>
                  <option value="online">online</option>
                </select>
              </label>

              <p className="mode-status">
                {gameMode === "local"
                  ? "Modo local ativo. O tabuleiro continua jogável enquanto o online acontece por salas."
                  : "Modo online ativo. Crie uma sala, copie o convite e compartilhe o link."}
              </p>
            </section>

            {gameMode === "local" ? (
              <>
                <div className="players-container">
                  <section className="player-box">
                    <h2>vampiro 1</h2>

                    <label>
                      Nome
                      <input
                        type="text"
                        value={player1Name}
                        onChange={(e) => setPlayer1Name(e.target.value)}
                      />
                    </label>

                    <label>
                      Cor da peça
                      <select
                        value={player1Color}
                        onChange={(e) =>
                          setPlayer1Color(e.target.value as PieceColor)
                        }
                      >
                        <option value="vinho">vermelho vinho</option>
                        <option value="roxo">roxo escuro</option>
                      </select>
                    </label>
                  </section>

                  <section className="player-box">
                    <h2>vampiro 2</h2>

                    <label>
                      Nome
                      <input
                        type="text"
                        value={player2Name}
                        onChange={(e) => setPlayer2Name(e.target.value)}
                      />
                    </label>

                    <label>
                      Cor da peça
                      <select
                        value={player2Color}
                        onChange={(e) =>
                          setPlayer2Color(e.target.value as PieceColor)
                        }
                      >
                        <option value="vinho">vermelho vinho</option>
                        <option value="roxo">roxo escuro</option>
                      </select>
                    </label>
                  </section>
                </div>

                <button className="start-button" onClick={handleStart}>
                  começar caçada
                </button>
              </>
            ) : (
              <section className="player-box mode-box">
                <h2>salão online</h2>

                <label>
                  Seu nome
                  <input
                    type="text"
                    value={player1Name}
                    onChange={(e) => setPlayer1Name(e.target.value)}
                  />
                </label>

                <label>
                  Código da sala
                  <input
                    type="text"
                    value={onlineRoomCode}
                    onChange={(e) =>
                      setOnlineRoomCode(e.target.value.toUpperCase())
                    }
                    placeholder="ABC123"
                  />
                </label>

                <p className="mode-status">
                  {onlineGame.errorMessage
                    ? onlineGame.errorMessage
                    : "As salas funcionam em memoria. Se o servidor cair ou reiniciar, as salas somem."}
                </p>

                <button className="start-button" onClick={handleCreateOnlineRoom}>
                  criar sala
                </button>

                <button className="secondary-button" onClick={handleJoinOnlineRoom}>
                  entrar por código
                </button>
              </section>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default App;
