import assert from 'node:assert/strict';
import test from 'node:test';
import { FOREST_WORLD, FOREST_SPAWN, FOREST_BOSS, FOREST_STAGES, FOREST_TRAILS, FOREST_SPECIALS, forestCanInteract, forestEncounters, forestStage, forestWalkable, moveForestPlayer } from '../src/games/rpg/forestQuest.js';

const art = (x,y) => ({ x: x*2175/1800, y: y*2175/1800 });
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const walkableGrid = stage => {
  // Flood fill the same collision mask used by the game; test that a player
  // can actually reach all quest phases and cannot bypass locked crossings.
  const step = 10, start = FOREST_SPAWN;
  const visited = new Set(), queue = [[0,0]];
  const key = (x,y) => x+','+y;
  visited.add(key(0,0));
  for (let i=0; i<queue.length; i++) {
    const [x,y] = queue[i];
    for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx=x+dx,ny=y+dy,k=key(nx,ny);
      if (visited.has(k)) continue;
      const p={x:start.x+nx*step,y:start.y+ny*step};
      if (forestWalkable(p,stage) && forestWalkable({x:start.x+(x+nx)*step/2,y:start.y+(y+ny)*step/2},stage)) {
        visited.add(k); queue.push([nx,ny]);
      }
    }
  }
  return p => {
    const x=Math.round((p.x-start.x)/step),y=Math.round((p.y-start.y)/step);
    for (let dx=-1;dx<=1;dx++) for(let dy=-1;dy<=1;dy++)
      if(visited.has(key(x+dx,y+dy)) && dist({x:start.x+(x+dx)*step,y:start.y+(y+dy)*step},p)<16) return true;
    return false;
  };
};

test('forest collision agrees with visible land and rejects the river, cliffs, cottage and forest canopy', () => {
  assert.ok(forestWalkable(FOREST_SPAWN,0));
  for(const blocked of [art(900,570),art(1400,500),art(1440,800),art(250,735),art(1250,1020),art(1650,160),art(720,500)]) {
    assert.equal(forestWalkable(blocked,3),false,JSON.stringify(blocked));
  }
  assert.ok(forestWalkable(art(1090,622),1));
  assert.equal(forestWalkable(art(1090,622),0),false);
  assert.ok(forestWalkable(art(1443,699),2));
  assert.equal(forestWalkable(art(1443,699),1),false);
  assert.equal(forestWalkable(FOREST_BOSS,2),false);
  assert.ok(forestWalkable(FOREST_BOSS,3));
});

test('all three areas have reachable NPCs; future areas and guardian are locked', () => {
  for (let stage=0;stage<=3;stage++) {
    const reachable=walkableGrid(stage);
    for(let i=0;i<3;i++) for(const p of FOREST_STAGES[i].positions) {
      assert.equal(reachable(p),i<=stage,`stage ${stage}, NPC stage ${i}: ${JSON.stringify(p)}`);
    }
    assert.equal(reachable(FOREST_SPECIALS.chest),true);
    assert.equal(reachable(FOREST_SPECIALS.phrase),stage>=1);
    assert.equal(reachable(FOREST_BOSS),stage===3);
  }
});

test('each selected word is assigned a valid location and completing a whole group unlocks exactly one crystal', () => {
  for(let count=3;count<=20;count++) {
    const items=forestEncounters(Array.from({length:count},(_,i)=>({id:'w'+i})),()=> 'WORD_TO_MEANING');
    assert.equal(items.length,count);
    assert.equal(new Set(items.map(i=>i.word.id)).size,count);
    assert.equal(forestStage(items),0);
    for(let stage=0;stage<3;stage++) {
      const group=items.filter(i=>i.stage===stage);
      assert.ok(group.length>=1 && group.length<=7);
      group.forEach(i=>assert.ok(forestWalkable(i,stage)));
      group.slice(0,-1).forEach(i=>i.cleared=true);
      assert.equal(forestStage(items),stage);
      group.at(-1).cleared=true;
      assert.equal(forestStage(items),stage+1);
    }
  }
});

test('walking cannot tunnel across river or a gate even with a large frame delta; joystick speed is analog', () => {
  const p=art(999,706);
  const locked=moveForestPlayer(p,{x:1,y:-1},500,0);
  assert.ok(forestWalkable(locked,0));
  assert.ok(dist(p,locked)<60);
  const bridge=moveForestPlayer(p,{x:.42,y:-1},40,1);
  assert.ok(dist(p,bridge)>20 && forestWalkable(bridge,1));
  const normal=moveForestPlayer(FOREST_SPAWN,{x:0,y:-1},20,0);
  const slow=moveForestPlayer(FOREST_SPAWN,{x:0,y:-.5},20,0);
  assert.ok(Math.abs(dist(FOREST_SPAWN,normal)/dist(FOREST_SPAWN,slow)-2)<.01);
  assert.equal(forestCanInteract(art(999,706),art(1054,642),0),false);
  assert.equal(forestCanInteract(art(1054,642),art(1090,622),1),true);
});
