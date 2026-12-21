// Four distinct illustrated running poses, driven by distance actually moved.
// At full forest speed the cycle advances about ten poses per second;
// slower joystick movement advances proportionally more slowly.
export const RUN_FRAME_DISTANCE = 30;
export const RUN_FRAME_COUNT = 4;
export const RUN_CYCLE_DISTANCE = RUN_FRAME_DISTANCE * RUN_FRAME_COUNT;
export const RUN_CELL_SIZE = 362;
export const RUN_ART_SIZE = 82;
export const PLAYER_SIZE = 90;
export const PLAYER_FOOT_Y = 76;

// Atlas anchor coordinates are measured from the character's head/hip
// alignment, not the changing bounds of the boots. This prevents the
// whole avatar from jittering sideways between illustrations.
// Ground is fixed per direction; the feet themselves lift during the stride.
const rows = {
  right: { row: 0, anchors: [204, 192, 180, 165], ground: 322 },
  up: { row: 1, anchors: [200, 191, 183, 177], ground: 320 },
  down: { row: 2, anchors: [201, 191, 183, 179], ground: 325 },
};

export function advanceRunDistance(distance, from, to) {
  const travelled = Math.hypot(to.x - from.x, to.y - from.y);
  if (!Number.isFinite(travelled)) return distance;
  return (distance + travelled) % RUN_CYCLE_DISTANCE;
}

export function runFrameForDistance(distance) {
  const wrapped = ((distance % RUN_CYCLE_DISTANCE) + RUN_CYCLE_DISTANCE) % RUN_CYCLE_DISTANCE;
  return Math.min(RUN_FRAME_COUNT - 1, Math.floor(wrapped / RUN_FRAME_DISTANCE));
}

export function runPose(facing, frame = 0) {
  const direction = facing === 'left' ? 'right' : facing;
  const info = rows[direction] || rows.down;
  const column = ((Math.trunc(frame) % RUN_FRAME_COUNT) + RUN_FRAME_COUNT) % RUN_FRAME_COUNT;
  // Front and back pairs have their opposite leg leading on the second
  // half of the loop. Mirroring about the stable anchor ensures this even
  // with the same character's asymmetric illustrated poses.
  const mirror = facing === 'left' || (direction !== 'right' && column >= 2);
  const anchor = info.anchors[column] * RUN_ART_SIZE / RUN_CELL_SIZE;
  return {
    row: info.row,
    column,
    mirror,
    anchor,
    left: PLAYER_SIZE / 2 - anchor,
    top: PLAYER_FOOT_Y - info.ground * RUN_ART_SIZE / RUN_CELL_SIZE,
  };
}

export function facingForMovement(dx, dy, previous = 'down') {
  if (!dx && !dy) return previous;
  const horizontal = dx < 0 ? 'left' : 'right';
  const vertical = dy < 0 ? 'up' : 'down';
  // Retain the prior axis near a diagonal, so minor collision sliding
  // doesn't make the character flicker between facing directions.
  if (dx && dy && Math.abs(Math.abs(dx) - Math.abs(dy)) <= Math.max(Math.abs(dx), Math.abs(dy)) * .12) {
    if (previous === horizontal || previous === vertical) return previous;
  }
  return Math.abs(dx) > Math.abs(dy) ? horizontal : vertical;
}
