// Forest artwork is 1800×1200. All geometry is traced in source-image
// coordinates, then scaled with the image to the existing 2175×1450 world.
const SCALE = 2175 / 1800;
const point = ([x, y]) => ({ x: x * SCALE, y: y * SCALE });
export const FOREST_WORLD = { width: 2175, height: 1450 };
export const FOREST_SPAWN = point([858, 1110]);
export const FOREST_BOSS = point([1595, 223]);

// Radius means the half-width of the visibly solid path, not a collision box
// around unrelated scenery. Stage gates omit the actual crossing from the
// walkable union so they cannot be bypassed by walking around a gate sprite.
const trail = (id, stage, radius, points) => ({
  id, stage, radius: radius * SCALE, points: points.map(point),
});
export const FOREST_TRAILS = [
  trail('spawn', 0, 32, [[860,1180],[855,1120],[835,1070],[825,1030],[850,1005]]),
  trail('plaza', 0, 43, [[670,1018],[750,1035],[850,1005],[955,1017],[1030,994],[1080,948],[1094,910],[1067,878]]),
  trail('west-plaza', 0, 25, [[670,1018],[622,985],[594,942],[545,911],[490,908]]),
  trail('clearing-loop', 0, 29, [[490,908],[550,912],[606,881],[675,851],[746,839],[815,826],[875,816],[925,820],[969,842],[1030,854],[1067,878]]),
  trail('cottage', 0, 24, [[490,908],[440,903],[396,877],[388,843],[399,823],[370,806],[330,789],[301,780]]),
  trail('west-forest', 0, 25, [[875,816],[850,773],[823,735],[786,709],[729,687],[670,680],[619,676],[583,655],[559,620],[519,610],[470,603],[421,582],[388,550],[380,522],[403,495],[420,461],[410,430],[391,400],[363,369],[307,347],[245,316],[205,287]]),
  trail('mushroom-glade', 0, 22, [[380,522],[341,534],[292,524],[259,505],[221,464],[190,439],[152,428]]),
  trail('bridge-approach', 0, 25, [[969,842],[971,802],[966,769],[982,733],[999,706]]),
  trail('whispering-bridge', 1, 22, [[999,706],[1023,668],[1054,642],[1090,622],[1130,608],[1160,613],[1174,592]]),
  trail('spring-path', 1, 24, [[1174,592],[1168,555],[1182,524],[1195,495],[1175,468],[1141,445],[1121,414],[1114,380],[1110,349]]),
  trail('ruins-path', 1, 23, [[1114,380],[1070,374],[1033,373],[990,358],[950,345],[905,350],[860,361],[823,369],[778,390],[735,399],[704,400],[666,399],[634,394],[594,383],[550,380],[505,380],[454,386],[391,400]]),
  trail('ruins-clearing', 1, 25, [[823,369],[790,345],[765,317],[775,300],[792,310],[810,324]]),
  trail('north-glade', 1, 21, [[950,345],[932,314],[920,287],[932,258],[944,240],[936,225]]),
  trail('east-shore', 0, 25, [[1067,878],[1114,907],[1158,888],[1204,859],[1243,829],[1274,813],[1301,793],[1323,774]]),
  // The stone chain becomes a solid, visibly illuminated crossing after the
  // second crystal. The identical polyline renders the bridge and its physics.
  trail('crystal-crossing', 2, 18, [[1323,774],[1348,756],[1374,731],[1414,711],[1443,699],[1486,688],[1532,678],[1575,670],[1611,660]]),
  trail('shrine-climb', 2, 24, [[1611,660],[1640,635],[1655,605],[1633,570],[1660,540],[1683,509],[1702,480],[1704,451],[1684,420],[1667,391],[1647,361],[1622,335],[1604,307],[1578,278]]),
  trail('guardian-steps', 3, 26, [[1578,278],[1567,256],[1593,238],[1595,223]]),
];

export const FOREST_STAGES = [
  { name: 'Ember Clearing', crystal: 'Ember Crystal', color: '#fbbf24', next: 'Whispering Bridge', positions: [[850,1005],[1030,994],[1094,910],[969,842],[815,826],[675,851],[490,908]] },
  { name: 'Whispering Woods', crystal: 'Water Crystal', color: '#67e8f9', next: 'Crystal Crossing', positions: [[1182,524],[1195,495],[1121,414],[1033,373],[950,345],[823,369],[775,300]] },
  { name: 'Shrine Ascent', crystal: 'Moon Crystal', color: '#c4b5fd', next: 'Guardian Gate', positions: [[1640,635],[1633,570],[1683,509],[1704,451],[1667,391],[1622,335],[1578,278]] },
].map(stage => ({ ...stage, positions: stage.positions.map(point) }));

export const FOREST_GATES = [
  { name: 'Whispering Bridge', stage: 1, ...point([1004,700]), angle: 30 },
  { name: 'Crystal Crossing', stage: 2, ...point([1328,769]), angle: 45 },
  { name: 'Guardian Gate', stage: 3, ...point([1578,275]), angle: -25 },
];
export const FOREST_SPECIALS = { chest: point([330,789]), phrase: point([932,258]) };

const segmentDistanceSq = (p, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return (p.x - (a.x + dx * t)) ** 2 + (p.y - (a.y + dy * t)) ** 2;
};
const segments = FOREST_TRAILS.flatMap(t => t.points.slice(1).map((b, i) => {
  const a = t.points[i], r = t.radius;
  return { a, b, stage: t.stage, r2: r*r, minX: Math.min(a.x,b.x)-r, maxX: Math.max(a.x,b.x)+r, minY: Math.min(a.y,b.y)-r, maxY: Math.max(a.y,b.y)+r };
}));
const inside = (p, stage) => segments.some(s => s.stage <= stage &&
  p.x >= s.minX && p.x <= s.maxX && p.y >= s.minY && p.y <= s.maxY &&
  segmentDistanceSq(p, s.a, s.b) <= s.r2);
const footprint = Array.from({length: 8}, (_, i) => [Math.cos(i*Math.PI/4), Math.sin(i*Math.PI/4)]);

// Collision checks the whole player's footprint. The artist's trees, cliffs,
// foliage and water outside the trail never count as walkable ground.
export function forestWalkable(p, stage = 0, radius = 7) {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) ||
      p.x < radius || p.y < radius || p.x > FOREST_WORLD.width - radius || p.y > FOREST_WORLD.height - radius) return false;
  return inside(p, stage) && footprint.every(([x,y]) => inside({ x: p.x + x * radius, y: p.y + y * radius }, stage));
}

export function forestCanInteract(from, to, stage) {
  const distance = Math.hypot(to.x-from.x, to.y-from.y);
  const steps = Math.ceil(distance/8);
  for (let i=1; i<steps; i++) {
    if (!forestWalkable({x: from.x + (to.x-from.x)*i/steps, y: from.y + (to.y-from.y)*i/steps}, stage, 0)) return false;
  }
  return forestWalkable(to, stage, 0);
}

export function moveForestPlayer(position, input, distance, stage) {
  const magnitude = Math.hypot(input.x, input.y);
  if (!magnitude || !(distance > 0)) return position;
  const factor = Math.min(1, magnitude) / magnitude;
  const dx = input.x * factor * distance, dy = input.y * factor * distance;
  // Small steps prevent crossing narrow barriers even after a frame hitch.
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 4));
  let p = position;
  for (let i = 0; i < steps; i++) {
    const next = { x: p.x + dx / steps, y: p.y + dy / steps };
    if (forestWalkable(next, stage)) p = next;
    else {
      const x = { x: next.x, y: p.y };
      if (forestWalkable(x, stage)) p = x;
      const y = { x: p.x, y: next.y };
      if (forestWalkable(y, stage)) p = y;
    }
  }
  return p;
}

// Sequential crystals are based on correct answers, not awarded simply for
// reaching a marker. Every selected word (3–20) gets its own encounter.
export function forestEncounters(words, questionMode) {
  const n = words.length;
  const counts = [Math.ceil(n / 3), Math.ceil((n - Math.ceil(n / 3)) / 2)];
  return words.map((word, index) => {
    const stage = index < counts[0] ? 0 : index < counts[0] + counts[1] ? 1 : 2;
    const slot = index - (stage === 0 ? 0 : stage === 1 ? counts[0] : counts[0] + counts[1]);
    return { id: 'npc-' + index, word, ...FOREST_STAGES[stage].positions[slot], stage, special: false, cleared: false, retry: null, mode: questionMode(word, index) };
  });
}
export function forestStage(encounters) {
  const normal = encounters.filter(item => !item.special);
  for (let stage = 0; stage < FOREST_STAGES.length; stage++) {
    const group = normal.filter(item => item.stage === stage);
    if (!group.length || group.some(item => !item.cleared)) return stage;
  }
  return 3;
}
