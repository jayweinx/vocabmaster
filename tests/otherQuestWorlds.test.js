import assert from 'node:assert/strict';
import test from 'node:test';
import { VILLAGE_QUEST, CAMPUS_QUEST } from '../src/games/rpg/otherQuestWorlds.js';
import { questEncounters, questStage } from '../src/games/rpg/questTerrain.js';
import { questMapMarkers } from '../src/games/rpg/questMap.js';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function reachability(quest,stage){
  const {terrain,spawn}=quest, step=9, visited=new Set(['0,0']), queue=[[0,0]];
  const key=(x,y)=>x+','+y;
  for(let i=0;i<queue.length;i++){
    const [x,y]=queue[i];
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=x+dx,ny=y+dy,k=key(nx,ny);
      if(visited.has(k))continue;
      const p={x:spawn.x+nx*step,y:spawn.y+ny*step};
      if(terrain.walkable(p,stage)&&terrain.walkable({x:spawn.x+(x+nx)*step/2,y:spawn.y+(y+ny)*step/2},stage)){
        visited.add(k);queue.push([nx,ny]);
      }
    }
  }
  return p=>{
    const tx=Math.round((p.x-spawn.x)/step),ty=Math.round((p.y-spawn.y)/step);
    for(let x=tx-2;x<=tx+2;x++)for(let y=ty-2;y<=ty+2;y++){
      const from={x:spawn.x+x*step,y:spawn.y+y*step};
      if(visited.has(key(x,y))&&dist(from,p)<16&&terrain.canInteract(from,p,stage))return true;
    }
    return false;
  };
}
for(const [id,quest,sourceWidth,blocked] of [
  ['village',VILLAGE_QUEST,1800,[[900,674],[752,327],[1160,290],[1030,1014],[1560,506],[477,295],[200,895]]],
  ['campus',CAMPUS_QUEST,1536,[[773,533],[344,416],[250,715],[1387,363],[1283,515],[1037,645],[1193,145]]],
]){
  test(id+' collision excludes fountains, buildings, water and cliffs',()=>{
    for(const [x,y] of blocked){
      const p={x:x*quest.world.width/sourceWidth,y:y*quest.world.width/sourceWidth};
      assert.equal(quest.terrain.walkable(p,3),false,JSON.stringify([x,y]));
    }
  });
  test(id+' all three stages and bonus quests are reachable only after their gates open',()=>{
    for(let stage=0;stage<=3;stage++){
      const reachable=reachability(quest,stage);
      for(let i=0;i<3;i++)for(const p of quest.stages[i].positions)
        assert.equal(reachable(p),i<=stage,`stage ${stage}, NPC stage ${i} ${JSON.stringify(p)}`);
      assert.equal(reachable(quest.specials.chest),true,'chest');
      assert.equal(reachable(quest.specials.phrase),stage>=1,'phrase');
      assert.equal(reachable(quest.boss),stage===3,'guardian');
    }
  });
  test(id+' assigns every selected word and correctly tracks only reachable quests',()=>{
    for(let n=3;n<=20;n++){
      const items=questEncounters(Array.from({length:n},(_,index)=>({id:index})),()=> 'WORD_TO_MEANING',quest.stages);
      assert.equal(items.length,n);
      for(let stage=0;stage<3;stage++){
        assert.equal(questStage(items),stage);
        const group=items.filter(item=>item.stage===stage);
        assert.ok(group.length>0 && group.length<=7);
        const markers=questMapMarkers({encounters:items,available:group,stage,bossUnlocked:false,theme:id});
        assert.deepEqual(markers.map(item=>item.id),group.map(item=>item.id));
        for(const item of group){assert.ok(quest.terrain.walkable(item,stage));item.cleared=true;}
      }
      assert.equal(questStage(items),3);
    }
  });
}
