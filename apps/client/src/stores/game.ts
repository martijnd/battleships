import { defineStore } from "pinia";
import { ref } from "vue";
import { CLOSE_REPLACED } from "@battleships/protocol";
import type { ErrorCode, GameView, PlacedShip, ServerMessage } from "@battleships/protocol";

type Status = "idle" | "connecting" | "connected" | "reconnecting" | "replaced" | "failed";


/** Errors after which reconnecting would never help. */
const FATAL: ErrorCode[] = ["not-found", "game-full"];

const tokenKey = (id: string) => `battleships:token:${id}`;

// sessionStorage, not localStorage: every tab is its own player, so two windows
// of one browser can play each other. A refresh in the same tab still rejoins.
function readToken(id: string): string | undefined {
  try {
    return sessionStorage.getItem(tokenKey(id)) ?? undefined;
  } catch {
    return undefined;
  }
}

function writeToken(id: string, token: string) {
  try {
    sessionStorage.setItem(tokenKey(id), token);
  } catch {
    /* private mode etc: rejoin-after-refresh just won't work */
  }
}

export const useGameStore = defineStore("game", () => {
  const view = ref<GameView | null>(null);
  const status = ref<Status>("idle");
  /** Last error from the server, as a code so the UI can translate it. */
  const errorCode = ref<ErrorCode | null>(null);

  let socket: WebSocket | null = null;
  let gameId = "";
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  function connect(id: string) {
    disconnect();
    gameId = id;
    attempt = 0;
    status.value = "connecting";
    open();
  }

  function open() {
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${location.host}/ws`);
    socket = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "join", gameId, token: readToken(gameId) }));
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data) as ServerMessage;
      if (msg.type === "joined") {
        writeToken(gameId, msg.token);
        view.value = msg.view;
        status.value = "connected";
        errorCode.value = null;
        attempt = 0;
      } else if (msg.type === "state") {
        view.value = msg.view;
      } else if (msg.type === "error") {
        errorCode.value = msg.code;
        if (FATAL.includes(msg.code)) {
          status.value = "failed";
          disconnect(false);
        }
      }
    };

    ws.onclose = (event) => {
      if (socket !== ws || status.value === "failed") return;
      if (event.code === CLOSE_REPLACED) {
        // Another tab took over this seat. Reconnecting would just kick that
        // tab back out, so wait for the player to choose.
        status.value = "replaced";
        socket = null;
        return;
      }
      status.value = "reconnecting";
      const delay = Math.min(500 * 2 ** attempt++, 8000);
      retryTimer = setTimeout(open, delay);
    };
  }

  function disconnect(reset = true) {
    clearTimeout(retryTimer);
    const ws = socket;
    socket = null;
    ws?.close();
    if (reset) {
      view.value = null;
      status.value = "idle";
      errorCode.value = null;
    }
  }

  /** Reclaim this game from another tab that holds the same seat. */
  function takeOver() {
    if (!gameId) return;
    attempt = 0;
    status.value = "connecting";
    open();
  }

  function send(message: object) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }

  const ready = (ships: PlacedShip[]) => send({ type: "ready", ships });
  const unready = () => send({ type: "unready" });
  const fire = (x: number, y: number) => send({ type: "fire", x, y });
  const rematch = () => send({ type: "rematch" });

  return { view, status, errorCode, connect, disconnect, takeOver, ready, unready, fire, rematch };
});
