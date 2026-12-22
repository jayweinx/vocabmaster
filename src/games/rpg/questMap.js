import { questCharacter } from './questCharacters.js';

// Render exactly the encounters that the player can reach in the current
// phase. Cleared guides in the current area stay as check marks; future
// stages are hidden until the corresponding bridge has opened.
export function questMapMarkers({ encounters, available, stage, bossUnlocked, bossPosition, theme = 'forest' }) {
  const ready = new Set(available.map(item => item.id));
  const markers = encounters
    .filter(item => item.stage === stage || (item.special && item.stage <= stage))
    .map(item => ({
      id: item.id, x: item.x, y: item.y,
      kind: item.mode === 'MATCH' ? 'treasure' : item.special ? 'bonus' : 'guide',
      state: item.cleared ? 'done' : ready.has(item.id) ? 'ready' : 'waiting',
      name: questCharacter(item,theme).title,
      number: /^npc-\d+$/.test(item.id) ? Number(item.id.split('-')[1])+1 : null,
    }));
  if (bossUnlocked && bossPosition) markers.push({ id: 'boss', ...bossPosition, kind: 'boss', state: 'ready', name: 'Word Guardian' });
  return markers;
}

// Nearby dots on a small display form a numbered cluster instead of
// invisibly covering each other. Every encounter remains listed individually
// on the expanded map; clustering never changes world coordinates.
export function clusterQuestMarkers(markers, world, displayWidth, markerSpacing = 15) {
  const scale = displayWidth / world.width;
  const result = [];
  for (const marker of markers.filter(m => m.state === 'ready')) {
    const existing = result.find(group => group.items.some(p => Math.hypot(marker.x-p.x,marker.y-p.y)*scale < markerSpacing));
    if (existing) {
      existing.items.push(marker);
      existing.x=existing.items.reduce((sum,m)=>sum+m.x,0)/existing.items.length;
      existing.y=existing.items.reduce((sum,m)=>sum+m.y,0)/existing.items.length;
    } else result.push({id:marker.id,x:marker.x,y:marker.y,items:[marker]});
  }
  return result;
}
