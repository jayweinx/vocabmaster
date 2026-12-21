import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { advanceRunDistance, facingForMovement, PLAYER_FOOT_Y, PLAYER_SIZE, RUN_ART_SIZE, RUN_CELL_SIZE, RUN_CYCLE_DISTANCE, RUN_FRAME_DISTANCE, runFrameForDistance, runPose } from '../src/games/rpg/runAnimation.js';

test('run animation advances only by distance actually travelled and wraps through all four poses', () => {
  let distance = 0;
  let position = { x: 0, y: 0 };
  for (const frame of [1,2,3,0,1]) {
    const next = { x: position.x + RUN_FRAME_DISTANCE, y: 0 };
    distance = advanceRunDistance(distance,position,next);
    assert.equal(runFrameForDistance(distance),frame);
    position = next;
  }
  assert.equal(advanceRunDistance(distance,position,position),distance);
  assert.equal(runFrameForDistance(RUN_CYCLE_DISTANCE),0);
  assert.equal(advanceRunDistance(0,{x:0,y:0},{x:3,y:4}),5);
  assert.equal(runFrameForDistance(RUN_FRAME_DISTANCE / 2),0);
});

test('the illustrated poses form four directional cycles on a stable anchor', () => {
  for (const facing of ['right','left','up','down']) {
    const poses = [0,1,2,3].map(frame=>runPose(facing,frame));
    assert.equal(new Set(poses.map(p=>p.column)).size,4);
    for(const p of poses) {
      assert.equal(p.left+p.anchor,PLAYER_SIZE/2);
      assert.ok(p.top > 0 && p.top < 5);
    }
    assert.equal(new Set(poses.map(p=>p.top)).size,1);
  }
  assert.equal(runPose('left',2).mirror,true);
  assert.equal(runPose('right',2).mirror,false);
  assert.deepEqual([0,1,2,3].map(f=>runPose('up',f).mirror),[false,false,true,true]);
  assert.deepEqual([0,1,2,3].map(f=>runPose('down',f).mirror),[false,false,true,true]);
  assert.equal(runPose('up',0).row,1);
  assert.equal(runPose('down',0).row,2);
  assert.ok(existsSync(new URL('../public/games/rpg/art/sprites/player-run-cycle.webp', import.meta.url)));
});

test('facing follows actual movement and does not flicker on slightly uneven diagonal input', () => {
  assert.equal(facingForMovement(0,-5),'up');
  assert.equal(facingForMovement(0,5),'down');
  assert.equal(facingForMovement(5,0),'right');
  assert.equal(facingForMovement(-5,0),'left');
  assert.equal(facingForMovement(0,0,'left'),'left');
  assert.equal(facingForMovement(5,4.7,'down'),'down');
  assert.equal(facingForMovement(5,4.7,'right'),'right');
  assert.equal(facingForMovement(2,-5,'right'),'up');
});
