import type { ErrorCode, ShipKind } from "@battleships/protocol";

/**
 * English is the source of truth for the shape of the messages: every other
 * language must provide exactly the same keys (the compiler enforces it).
 * `{name}` marks a value filled in by `t(key, { name })`.
 */
export const en = {
  app: { name: "Battleships" },
  language: { label: "Language" },
  home: {
    title: "Sink their fleet before they sink yours.",
    intro: "Start a game, send the link to a friend and play right in your browser. No accounts, no downloads.",
    start: "Start a game",
    createFailed: "Couldn't create a game. Check that the server is running and try again.",
    codePlaceholder: "Got a code?",
    codeLabel: "Game code",
    join: "Join",
  },
  game: {
    connecting: "Connecting…",
    reconnecting: "Connection lost. Reconnecting…",
    opponentLeft: "Your opponent left. They can rejoin with the same link.",
    replaced: "This game is open in another tab.",
    takeOver: "Play here instead",
    back: "Back to start",
    playAgain: "Play again",
    rematch: {
      waiting: "Waiting for your opponent…",
      opponentWants: "Your opponent wants to play again",
    },
    score: { label: "Score", you: "You", opponent: "Them" },
    invite: {
      title: "Invite a friend",
      text: "Send them this link. You can place your ships while you wait.",
      linkLabel: "Invite link",
      copy: "Copy link",
      copied: "Copied",
      orCode: "Or share the code",
    },
    place: {
      title: "Place your fleet",
      waitingForOpponent: "Waiting for your opponent to place their fleet",
      fleetReady: "Your fleet is ready. Waiting for an opponent.",
      edit: "Change fleet",
    },
    turn: {
      yours: "Your turn. Fire away!",
      theirs: "Their turn…",
      won: "You sank their fleet!",
      lost: "Your fleet is gone.",
    },
    boards: { enemy: "Enemy waters", mine: "Your fleet" },
  },
  placement: {
    pick: "Pick a ship, then tap the board to drop it.",
    keyBefore: "Press",
    keyAfter: "to turn it.",
    move: "Tap a placed ship to move it, or tap it twice to turn it.",
    turn: "Turn",
    shuffle: "Shuffle",
    clear: "Clear",
    ready: "Ready for battle",
    placed: "placed",
  },
  grid: {
    board: "Game board",
    hint: "{label}. Use the arrow keys to aim and Enter to select.",
  },
  ships: {
    carrier: "Carrier",
    battleship: "Battleship",
    cruiser: "Cruiser",
    submarine: "Submarine",
    destroyer: "Destroyer",
  } satisfies Record<ShipKind, string>,
  errors: {
    "bad-message": "Something went wrong. Please try again.",
    "not-found": "Game not found. Check the code and try again.",
    "game-full": "This game already has two players.",
    "not-joined": "You haven't joined this game.",
    "wrong-phase": "You can't do that right now.",
    "not-your-turn": "It's not your turn.",
    "invalid-fleet": "That fleet layout isn't allowed.",
    "invalid-shot": "You can't fire there.",
    "already-ready": "You're already ready.",
    "not-ready": "You haven't submitted your fleet yet.",
  } satisfies Record<ErrorCode, string>,
};

export type Messages = typeof en;
