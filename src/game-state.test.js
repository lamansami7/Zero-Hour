import test from "node:test";
import assert from "node:assert/strict";
import {
  GAME_STATES,
  canTransition,
  deriveGameState,
  isPlaying,
  nextState,
} from "./game-state.js";

test("legal transitions are accepted and illegal ones rejected", () => {
  assert.equal(canTransition("menu", "playing"), true);
  assert.equal(canTransition("playing", "paused"), true);
  assert.equal(canTransition("playing", "dead"), true);
  assert.equal(canTransition("playing", "complete"), true);
  assert.equal(canTransition("playing", "menu"), true);
  assert.equal(canTransition("paused", "playing"), true);
  assert.equal(canTransition("dead", "playing"), true);
  assert.equal(canTransition("complete", "menu"), true);
  assert.equal(canTransition("menu", "paused"), false);
  assert.equal(canTransition("paused", "dead"), false);
  assert.equal(canTransition("dead", "complete"), false);
  assert.equal(canTransition("menu", "menu"), false);
  assert.equal(canTransition("bogus", "playing"), false);
});

test("nextState applies events and ignores invalid ones", () => {
  assert.equal(nextState("menu", "start"), "playing");
  assert.equal(nextState("playing", "pause"), "paused");
  assert.equal(nextState("paused", "resume"), "playing");
  assert.equal(nextState("playing", "die"), "dead");
  assert.equal(nextState("playing", "complete"), "complete");
  assert.equal(nextState("dead", "start"), "playing");
  assert.equal(nextState("complete", "exit"), "menu");
  // Invalid combinations leave the state unchanged.
  assert.equal(nextState("menu", "pause"), "menu");
  assert.equal(nextState("playing", "resume"), "playing");
  assert.equal(nextState("paused", "die"), "paused");
  assert.equal(nextState("playing", "bogus"), "playing");
});

test("deriveGameState maps overlay flags to a single state", () => {
  assert.equal(
    deriveGameState({
      active: false,
      paused: false,
      dead: false,
      complete: false,
    }),
    GAME_STATES.MENU,
  );
  assert.equal(
    deriveGameState({
      active: true,
      paused: false,
      dead: false,
      complete: false,
    }),
    GAME_STATES.PLAYING,
  );
  assert.equal(
    deriveGameState({
      active: true,
      paused: true,
      dead: false,
      complete: false,
    }),
    GAME_STATES.PAUSED,
  );
  assert.equal(
    deriveGameState({
      active: true,
      paused: false,
      dead: true,
      complete: false,
    }),
    GAME_STATES.DEAD,
  );
  assert.equal(
    deriveGameState({
      active: true,
      paused: false,
      dead: false,
      complete: true,
    }),
    GAME_STATES.COMPLETE,
  );
  // Dead/complete win over paused if flags ever overlap.
  assert.equal(
    deriveGameState({
      active: true,
      paused: true,
      dead: true,
      complete: false,
    }),
    GAME_STATES.DEAD,
  );
});

test("isPlaying only accepts the playing state", () => {
  assert.equal(isPlaying("playing"), true);
  assert.equal(isPlaying("menu"), false);
  assert.equal(isPlaying("paused"), false);
  assert.equal(isPlaying("dead"), false);
  assert.equal(isPlaying("complete"), false);
});
