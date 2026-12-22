import { FOREST_BOSS, FOREST_GATES, FOREST_SPECIALS, FOREST_SPAWN, FOREST_STAGES, FOREST_TERRAIN, FOREST_TRAILS, FOREST_WORLD } from './forestQuest.js';
import { VILLAGE_QUEST, CAMPUS_QUEST } from './otherQuestWorlds.js';

export const RPG_MAP_THEME_KEY = 'evm_rpg_map_theme';

function theme(id,name,description,quest,bossName) {
  const gate=quest.gates.at(-1);
  return {
    id,name,description,world:quest.world,spawn:quest.spawn,quest,
    paths:quest.trails.map(path=>({...path,width:path.radius*2,points:path.points.map(p=>[p.x,p.y])})),
    obstacles:[], decorations:[],
    npcZones:quest.stages.flatMap(stage=>stage.positions),
    specialZones:quest.specials,
    landmarks:quest.gates.map((g,i)=>({id:'gate-'+i,...g})),
    bossArea:{name:bossName,boss:quest.boss,gate:{x:gate.x-30,y:gate.y-12,w:60,h:24},approach:gate},
    asset:`/games/rpg/art/maps/${id}-map.webp`,
    preview:`/games/rpg/art/maps/${id}-preview.webp`,
  };
}
const forestQuest = {world:FOREST_WORLD,spawn:FOREST_SPAWN,boss:FOREST_BOSS,stages:FOREST_STAGES,terrain:FOREST_TERRAIN,trails:FOREST_TRAILS,gates:FOREST_GATES,specials:FOREST_SPECIALS};
const village = theme('village','Vocabulary Village','Help the villagers, collect three festival crystals, cross the bridge and unlock the portal.',VILLAGE_QUEST,'Grand Word Hall');
const forest = theme('forest','Forest Quest','Collect three crystals, unlock the woodland bridges, and defeat the Word Guardian.',forestQuest,'Glowing Word Shrine');
const campus = theme('campus','School Campus','Explore the gardens, courtyard and campus heights to unlock the Hall of Knowledge.',CAMPUS_QUEST,'Hall of Knowledge');

export const RPG_MAP_THEMES = [village, forest, campus];
export const getRpgMapTheme = id => RPG_MAP_THEMES.find(theme=>theme.id===id)||RPG_MAP_THEMES[0];
export const readRpgMapTheme = storage => {
  try { return getRpgMapTheme(storage?.getItem(RPG_MAP_THEME_KEY)); }
  catch { return RPG_MAP_THEMES[0]; }
};
export const persistRpgMapTheme = (id,storage) => {
  const selected=getRpgMapTheme(id);
  try { storage?.setItem(RPG_MAP_THEME_KEY,selected.id); } catch { /* storage unavailable */ }
  return selected;
};
