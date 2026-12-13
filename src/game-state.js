/**
 * Game-state machine. The game has five states; overlays (pause, death,
 * mission-complete) are mutually exclusive with active play. Keeping the
 * transition rules in one pure module makes the guards in main.js testable
 * and prevents actions from firing behind overlay screens.
 */
export const GAME_STATES = Object.freeze({
  MENU: "menu",
  PLAYING: "playing",
  PAUSED: "paused",
  DEAD: "dead",
  COMPLETE: "complete",
});

const TRANSITIONS = Object.freeze({
  [GAME_STATES.MENU]: Object.freeze([GAME_STATES.PLAYING]),
  [GAME_STATES.PLAYING]: Object.freeze([
    GAME_STATES.PAUSED,
    GAME_STATES.DEAD,
    GAME_STATES.COMPLETE,
    GAME_STATES.MENU,
  ]),
  [GAME_STATES.PAUSED]: Object.freeze([GAME_STATES.PLAYING, GAME_STATES.MENU]),
  [GAME_STATES.DEAD]: Object.freeze([GAME_STATES.PLAYING, GAME_STATES.MENU]),
  [GAME_STATES.COMPLETE]: Object.freeze([
    GAME_STATES.PLAYING,
    GAME_STATES.MENU,
  ]),
});

export function canTransition(from, to) {
  return Boolean(TRANSITIONS[from]?.includes(to));
}

const EVENT_TARGETS = Object.freeze({
  start: Object.freeze({
    [GAME_STATES.MENU]: GAME_STATES.PLAYING,
    [GAME_STATES.DEAD]: GAME_STATES.PLAYING,
    [GAME_STATES.COMPLETE]: GAME_STATES.PLAYING,
  }),
  pause: Object.freeze({ [GAME_STATES.PLAYING]: GAME_STATES.PAUSED }),
  resume: Object.freeze({ [GAME_STATES.PAUSED]: GAME_STATES.PLAYING }),
  die: Object.freeze({ [GAME_STATES.PLAYING]: GAME_STATES.DEAD }),
  complete: Object.freeze({ [GAME_STATES.PLAYING]: GAME_STATES.COMPLETE }),
  exit: Object.freeze({
    [GAME_STATES.PLAYING]: GAME_STATES.MENU,
    [GAME_STATES.PAUSED]: GAME_STATES.MENU,
    [GAME_STATES.DEAD]: GAME_STATES.MENU,
    [GAME_STATES.COMPLETE]: GAME_STATES.MENU,
  }),
});

/**
 * Apply an event to a state. Unknown events or invalid transitions return
 * the current state unchanged.
 */
export function nextState(current, event) {
  return EVENT_TARGETS[event]?.[current] ?? current;
}

/**
 * Derive the current state from the same flags main.js uses to drive the
 * overlay screens. Priority: dead > complete > paused > playing > menu.
 */
export function deriveGameState({ active, paused, dead, complete }) {
  if (!active) return GAME_STATES.MENU;
  if (dead) return GAME_STATES.DEAD;
  if (complete) return GAME_STATES.COMPLETE;
  if (paused) return GAME_STATES.PAUSED;
  return GAME_STATES.PLAYING;
}

/** True when gameplay input (movement, fire, actions) should be accepted. */
export function isPlaying(state) {
  return state === GAME_STATES.PLAYING;
}
