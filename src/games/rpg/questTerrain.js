const segmentDistanceSq = (p, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return (p.x - (a.x + dx * t)) ** 2 + (p.y - (a.y + dy * t)) ** 2;
};
export function createQuestTerrain(world, trails) {
  const segments = trails.flatMap(t => t.points.slice(1).map((b, i) => {
    const a = t.points[i], r = t.radius;
    return { a, b, stage: t.stage, r2: r*r, minX: Math.min(a.x,b.x)-r, maxX: Math.max(a.x,b.x)+r, minY: Math.min(a.y,b.y)-r, maxY: Math.max(a.y,b.y)+r };
  }));
  const inside = (p, stage) => segments.some(s => s.stage <= stage &&
    p.x >= s.minX && p.x <= s.maxX && p.y >= s.minY && p.y <= s.maxY &&
    segmentDistanceSq(p, s.a, s.b) <= s.r2);
  const footprint = Array.from({length: 8}, (_, i) => [Math.cos(i*Math.PI/4), Math.sin(i*Math.PI/4)]);

  // Collision checks the whole player's footprint. The artist's trees, cliffs,
  // foliage and water outside the trail never count as walkable ground.
  function walkable(p, stage = 0, radius = 7) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) ||
        p.x < radius || p.y < radius || p.x > world.width - radius || p.y > world.height - radius) return false;
    return inside(p, stage) && footprint.every(([x,y]) => inside({ x: p.x + x * radius, y: p.y + y * radius }, stage));
  }

  function canInteract(from, to, stage) {
    const distance = Math.hypot(to.x-from.x, to.y-from.y);
    const steps = Math.ceil(distance/8);
    for (let i=1; i<steps; i++) {
      if (!walkable({x: from.x + (to.x-from.x)*i/steps, y: from.y + (to.y-from.y)*i/steps}, stage, 0)) return false;
    }
    return walkable(to, stage, 0);
  }

  function move(position, input, distance, stage) {
    const magnitude = Math.hypot(input.x, input.y);
    if (!magnitude || !(distance > 0)) return position;
    const factor = Math.min(1, magnitude) / magnitude;
    const dx = input.x * factor * distance, dy = input.y * factor * distance;
    // Small steps prevent crossing narrow barriers even after a frame hitch.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 4));
    let p = position;
    for (let i = 0; i < steps; i++) {
      const next = { x: p.x + dx / steps, y: p.y + dy / steps };
      if (walkable(next, stage)) p = next;
      else {
        const x = { x: next.x, y: p.y };
        if (walkable(x, stage)) p = x;
        const y = { x: p.x, y: next.y };
        if (walkable(y, stage)) p = y;
      }
    }
    return p;
  }


  return { walkable, canInteract, move };
}

// Sequential crystals are based on correct answers, not awarded simply for
// reaching a marker. Every selected word (3–20) gets its own encounter.
export function questEncounters(words, questionMode, stages) {
  const n = words.length;
  const counts = [Math.ceil(n / 3), Math.ceil((n - Math.ceil(n / 3)) / 2)];
  return words.map((word, index) => {
    const stage = index < counts[0] ? 0 : index < counts[0] + counts[1] ? 1 : 2;
    const slot = index - (stage === 0 ? 0 : stage === 1 ? counts[0] : counts[0] + counts[1]);
    return { id: 'npc-' + index, word, ...stages[stage].positions[slot], stage, special: false, cleared: false, retry: null, mode: questionMode(word, index) };
  });
}
export function questStage(encounters) {
  const normal = encounters.filter(item => !item.special);
  for (let stage = 0; stage < 3; stage++) {
    const group = normal.filter(item => item.stage === stage);
    if (!group.length || group.some(item => !item.cleared)) return stage;
  }
  return 3;
}
