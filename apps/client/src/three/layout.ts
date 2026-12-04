/**
 * Camera layout shared by the 3D scene and the DOM labels around it.
 *
 * The camera is orthographic and only pitched (never rotated around the
 * vertical axis), so columns stay perfectly vertical and evenly spaced, and
 * rows are evenly spaced too. That lets plain HTML labels line up exactly.
 */
export const BOARD = 10;
export const PITCH = (42 * Math.PI) / 180;

const sin = Math.sin(PITCH);
const cos = Math.cos(PITCH);

/** World units visible above / below the ground plane's centre. */
export const TOP = 5 * sin + 1.0 * cos;
export const BOTTOM = 5 * sin + 0.55 * cos + 0.1;
export const VIEW_HEIGHT = TOP + BOTTOM;
/** Canvas width / height. */
export const ASPECT = BOARD / VIEW_HEIGHT;

/** Vertical position (0 = top, 1 = bottom) of the centre of a board row. */
export const rowFrac = (row: number) => (TOP + (row + 0.5 - BOARD / 2) * sin) / VIEW_HEIGHT;

/** A shot's animation: shell flight, then the peg dropping onto the board. */
export const SHELL_SECONDS = 0.55;
export const PEG_DROP_SECONDS = 0.45;
/** Extra delay between shots that arrive together (e.g. after a reconnect). */
export const SHOT_STAGGER_SECONDS = 0.18;
/** How long the UI waits after a shot before it shows what the shot changed. */
export const SHOT_ANIMATION_MS = (SHELL_SECONDS + PEG_DROP_SECONDS) * 1000 + 150;
export const SHOT_STAGGER_MS = SHOT_STAGGER_SECONDS * 1000;

/** A sunk ship: a revealed wreck appears and waits a moment, then it goes under. */
export const WRECK_DELAY_SECONDS = 0.9;
export const SINK_SECONDS = 2;
/** How long firing stays blocked after a shot sinks a ship, so you can watch it go down. */
export const SINK_ANIMATION_MS = (WRECK_DELAY_SECONDS + SINK_SECONDS) * 1000 + 100;
