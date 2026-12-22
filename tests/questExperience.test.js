import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { clusterQuestMarkers, questMapMarkers } from '../src/games/rpg/questMap.js';
import { questCharacter } from '../src/games/rpg/questCharacters.js';
import { isFootfall, persistQuestSound, readQuestSound, createQuestAudio } from '../src/games/rpg/questAudio.js';

test('map includes all available guides, bonus quests and completion states; future stage is hidden',()=>{
  const encounters=[
    {id:'npc-0',stage:0,x:100,y:100,mode:'WORD_TO_MEANING',cleared:false},
    {id:'npc-1',stage:0,x:110,y:100,mode:'MEANING_TO_WORD',cleared:false},
    {id:'npc-2',stage:0,x:200,y:200,mode:'AUDIO_TO_MEANING',cleared:true},
    {id:'chest',stage:0,x:300,y:100,mode:'MATCH',special:true,cleared:false},
    {id:'npc-3',stage:1,x:400,y:400,mode:'WORD_TO_MEANING',cleared:false},
  ];
  const markers=questMapMarkers({encounters,available:[encounters[0],encounters[1],encounters[3]],stage:0,bossUnlocked:false});
  assert.deepEqual(markers.map(m=>[m.id,m.state]),[['npc-0','ready'],['npc-1','ready'],['npc-2','done'],['chest','ready']]);
  assert.equal(markers[3].kind,'treasure');
  const late=questMapMarkers({encounters,available:[encounters[3]],stage:3,bossUnlocked:true,bossPosition:{x:800,y:20}});
  assert.deepEqual(late.map(m=>m.id),['chest','boss']);
  assert.equal(late[1].kind,'boss');
});
test('compact minimap groups close NPCs without losing the individual marker records',()=>{
  const markers=[{id:'a',x:100,y:100,state:'ready'},{id:'b',x:110,y:100,state:'ready'},{id:'c',x:700,y:100,state:'ready'},{id:'d',x:100,y:100,state:'done'}];
  const clusters=clusterQuestMarkers(markers,{width:1000,height:600},145,13);
  assert.equal(clusters.length,2);
  assert.deepEqual(clusters.flatMap(c=>c.items.map(m=>m.id)),['a','b','c']);
  assert.equal(clusters[0].x,105);
  assert.equal(markers[0].x,100);
});
test('dialogue portrait and name are stable by NPC id; retries have helpful copy',()=>{
  const npc={id:'npc-5',mode:'WORD_TO_MEANING'};
  assert.equal(questCharacter(npc).sprite,'mentor');
  assert.equal(questCharacter({...npc,retry:{}}).title,questCharacter(npc).title);
  assert.match(questCharacter({...npc,retry:{}}).intro,/try/i);
  assert.equal(questCharacter({id:'chest',mode:'MATCH',cleared:true}).sprite,'chestOpen');
  assert.equal(questCharacter({id:'boss',boss:true}).sprite,'guardian');
});
test('sound preference persists and footsteps are synchronized with actual stride transitions',()=>{
  const store=new Map();
  const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
  assert.equal(readQuestSound(storage),true);
  persistQuestSound(storage,false);assert.equal(readQuestSound(storage),false);
  persistQuestSound(storage,true);assert.equal(readQuestSound(storage),true);
  assert.equal(isFootfall(1,2),true);
  assert.equal(isFootfall(3,0),true);
  assert.equal(isFootfall(2,2),false);
  assert.equal(isFootfall(0,1),false);
  assert.ok(existsSync(new URL('../public/games/rpg/audio/woodland-theme.mp3',import.meta.url)));
  // In an unsupported environment the game remains safe to play with no audio.
  const sound=createQuestAudio(true);sound.start();sound.step();sound.play('nearby');sound.setEnabled(false);sound.dispose();
});
