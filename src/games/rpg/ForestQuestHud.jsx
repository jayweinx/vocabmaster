import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Compass, Gem, Lock, MapPin, Swords } from 'lucide-react';
import { FOREST_STAGES, FOREST_TRAILS, FOREST_GATES } from './forestQuest';

const assetUrl = path => `${import.meta.env.BASE_URL}${String(path).replace(/^\//, '')}`;
const position = (p, world) => ({ left: `${100 * p.x / world.width}%`, top: `${100 * p.y / world.height}%` });

function MiniMap({ stage, player, target, mapTheme }) {
  const world = mapTheme.world;
  return <div aria-label="Forest minimap: white trails are open, blue dot is your position, gold dot is your next goal" className="relative aspect-[3/2] w-full overflow-hidden rounded-lg border border-white/30 bg-emerald-950 bg-cover" style={{ backgroundImage: `url(${assetUrl(mapTheme.asset)})` }}>
    <div className="absolute inset-0 bg-black/20" />
    {/* The map uses the actual world coordinates, including locked crossings. */}
    <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox={`0 0 ${world.width} ${world.height}`}>
      {FOREST_TRAILS.filter(t => t.stage <= stage).map(t => <polyline key={t.id} points={t.points.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#fef3c7" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" opacity=".65" />)}
    </svg>
    {FOREST_GATES.filter(g => g.stage > stage).map(g => <span key={g.name} title={g.name} style={position(g,world)} className="absolute grid h-4 w-4 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-violet-950"><Lock size={9} className="text-violet-200" /></span>)}
    {target && <span style={position(target,world)} className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-amber-400 shadow-[0_0_8px_#fbbf24] motion-safe:animate-pulse" />}
    <span style={position(player,world)} className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-500 shadow-[0_0_8px_#38bdf8]" />
  </div>;
}

export default function ForestQuestHud({ stage, encounters, player, target, mapTheme }) {
  const [showMap, setShowMap] = useState(true);
  const group = encounters.filter(item => !item.special && item.stage === stage);
  const cleared = group.filter(item => item.cleared).length;
  const current = FOREST_STAGES[stage];
  return <>
    <section aria-label="Forest quest progress" className="pointer-events-none absolute left-2 top-[4.1rem] z-20 w-[min(52vw,17rem)] rounded-xl border border-amber-200/20 bg-slate-950/90 px-2.5 py-2 text-white shadow-xl sm:left-4 sm:top-[4.5rem] sm:px-4">
      <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-amber-200">
        {stage === 3 ? <Swords size={15} /> : <Compass size={15} />} {current?.name || 'Guardian Gate'}
      </div>
      <div className="flex gap-1.5" aria-label={`${stage} of 3 crystals collected`}>
        {FOREST_STAGES.map((step,i) => <span key={step.name} title={step.crystal} className={`flex h-6 flex-1 items-center justify-center rounded-md border ${i < stage ? 'border-white/50 bg-white/10' : 'border-white/10 bg-black/40'}`} style={{ color: i < stage ? step.color : '#64748b' }}><Gem size={15} fill={i < stage ? step.color : 'none'} /></span>)}
      </div>
      <p className="mt-1.5 text-[11px] font-semibold leading-tight sm:text-xs">{current ? `Help forest guides · ${cleared}/${group.length}` : 'Follow the trail to the Guardian.'}</p>
      {current && <p className="mt-1 text-[10px] leading-tight text-slate-300">Unlock: {current.next}</p>}
    </section>
    <aside className="absolute right-2 top-[4.1rem] z-20 w-[min(35vw,12rem)] rounded-xl border border-white/20 bg-slate-950/90 p-1.5 text-white shadow-xl sm:right-4 sm:top-[4.5rem]">
      <button type="button" aria-expanded={showMap} onClick={() => setShowMap(v => !v)} className="flex w-full items-center justify-between gap-1 px-1 pb-1 text-[10px] font-black uppercase tracking-wider sm:text-xs">
        <span className="flex items-center gap-1"><MapPin size={12} /> Map</span>{showMap ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {showMap && <><MiniMap stage={stage} player={player} target={target} mapTheme={mapTheme} /><div className="mt-1 flex flex-wrap items-center justify-around gap-1 text-[9px] text-slate-200"><span><span className="text-sky-400">●</span> You</span><span><span className="text-amber-400">●</span> Goal</span></div></>}
    </aside>
  </>;
}
