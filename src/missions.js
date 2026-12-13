/**
 * Campaign mission definitions. Each mission has three stages; the stage
 * objective point is the beacon position for that stage.
 */
export const MISSIONS = Object.freeze([
  Object.freeze({
    area: "NOVA-7 / DOWNTOWN",
    name: "SIGNAL IN THE STATIC",
    objectives: Object.freeze([
      "Reach the relay beacon",
      "Purge the sentinel patrol",
      "Access the emergency uplink",
    ]),
    points: Object.freeze([
      Object.freeze([0, 0, -27]),
      Object.freeze([0, 0, -42]),
      Object.freeze([0, 0, -53]),
    ]),
    story:
      "A dead city has started transmitting. The signal is coming from below.",
  }),
  Object.freeze({
    area: "NOVA-7 / CHECKPOINT 09",
    name: "GHOSTS AT THE GATE",
    objectives: Object.freeze([
      "Find the checkpoint access key",
      "Neutralize the security units",
      "Open the blast door",
    ]),
    points: Object.freeze([
      Object.freeze([5, 0, -35]),
      Object.freeze([-2, 0, -43]),
      Object.freeze([0, 0, -58]),
    ]),
    story:
      "ZERO has repurposed the old military perimeter. Someone made it inside.",
  }),
  Object.freeze({
    area: "NOVA-7 / BLACKSITE",
    name: "SHADOW PROTOCOL",
    objectives: Object.freeze([
      "Locate the buried control core",
      "Disable the defense network",
      "Confront the source",
    ]),
    points: Object.freeze([
      Object.freeze([-4, 0, -47]),
      Object.freeze([3, 0, -57]),
      Object.freeze([0, 0, -70]),
    ]),
    story: "The blackout was not a failure. It was a choice.",
  }),
]);

/** Safe accessor: out-of-range indexes fall back to the first mission. */
export function missionAt(index) {
  return Number.isInteger(index) && index >= 0 && index < MISSIONS.length
    ? MISSIONS[index]
    : MISSIONS[0];
}

export function missionCount() {
  return MISSIONS.length;
}
