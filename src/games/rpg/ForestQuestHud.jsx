import React, { useEffect, useMemo, useRef } from 'react';
import { Compass, Gem, Gift, Lock, MapPin, Maximize2, Swords, X, Check, ChevronRight } from 'lucide-react';
import { clusterQuestMarkers, questMapMarkers } from './questMap';
import { focusDialog, handleRpgDialogKeyDown } from './rpgKeyboard';

const assetUrl = path => `${import.meta.env.BASE_URL}${String(path).replace(/^\//, '')}`;
const position = (p, world) => ({ left: `${100 * p.x / world.width}%`, top: `${100 * p.y / world.height}%` });
const markerStyle = kind => kind === 'boss' ? 'border-violet-100 bg-violet-600 text-white' : kind === 'treasure' ? 'border-amber-100 bg-orange-500 text-white' : kind === 'bonus' ? 'border-emerald-100 bg-emerald-500 text-white' : 'border-amber-100 bg-amber-400 text-amber-950';

function MarkerGlyph({ marker, size=11 }) {
  if (marker.kind === 'boss') return <Swords size={size}/>;
  if (marker.kind === 'treasure') return <Gift size={size}/>;
  if (marker.kind === 'bonus') return <Gem size={size}/>;
  return <span className="font-black leading-none">!</span>;
}

function MiniMap({ stage, player, target, mapTheme, markers, expanded = false, onSelect }) {
  const world = mapTheme.world;
  const clusters = useMemo(() => clusterQuestMarkers(markers,world,expanded ? 350 : 145,expanded ? 18 : 13), [markers,world,expanded]);
  return <div role="group" aria-label={`${mapTheme.name} minimap with available quest NPCs, treasure, locks and player position`} className="relative aspect-[3/2] w-full overflow-hidden rounded-lg border border-white/30 bg-emerald-950 bg-cover" style={{ backgroundImage: `url(${assetUrl(mapTheme.asset)})` }}>
    <div className="absolute inset-0 bg-black/20" />
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${world.width} ${world.height}`}>
      {mapTheme.quest.trails.filter(t => t.stage <= stage).map(t => <polyline key={t.id} points={t.points.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#fef3c7" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round" opacity=".6" />)}
    </svg>
    {markers.filter(m=>m.state!=='ready').map(m => <span key={m.id} title={`${m.name} — ${m.state==='done'?'completed':'waiting'}`} style={position(m,world)} aria-label={`${m.name} ${m.state}`} className="pointer-events-none absolute grid h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-slate-800/80 text-emerald-300">{m.state==='done'?<Check size={8}/>:<span className="text-[7px]">·</span>}</span>)}
    {mapTheme.quest.gates.filter(g => g.stage > stage).map(g => <span key={g.name} title={g.name} style={position(g,world)} className="pointer-events-none absolute grid h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/70 bg-violet-950"><Lock size={8} className="text-violet-200" /></span>)}
    {clusters.map(cluster=>{
      const primary=cluster.items.find(m=>m.id===target?.id)||cluster.items[0];
      const selected=cluster.items.some(m=>m.id===target?.id);
      const multiple=cluster.items.length>1;
      const label=multiple?`${cluster.items.length} nearby quests: ${cluster.items.map(m=>m.name).join(', ')}`:`${primary.name} — available quest`;
      const css=`absolute z-10 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[1.5px] font-black shadow ${expanded?'h-[21px] w-[21px] text-[11px]':'h-[15px] w-[15px] text-[9px]'} ${markerStyle(primary.kind)} ${selected?'ring-2 ring-white shadow-[0_0_10px_#fbbf24]':''}`;
      const content=multiple?cluster.items.length:<MarkerGlyph marker={primary} size={expanded?12:9}/>;
      return expanded && !multiple ? <button type="button" key={cluster.id} title={label} aria-label={`Select ${primary.name}`} data-quest-marker={primary.id} className={css} style={position(cluster,world)} onClick={()=>onSelect(primary.id)}>{content}</button> :
        <span key={cluster.id} title={label} aria-label={label} data-quest-marker={cluster.items.map(m=>m.id).join(',')} style={position(cluster,world)} className={css}>{content}</span>;
    })}
    <span title="You" aria-label="Your position" style={position(player,world)} className="pointer-events-none absolute z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-500 shadow-[0_0_7px_#38bdf8]" />
  </div>;
}

function MapLegend() {
  return <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[9px] text-slate-100 sm:text-[10px]">
    <span className="flex items-center gap-1"><span className="text-sky-400">●</span> You</span>
    <span className="flex items-center gap-1"><span className="grid h-3 w-3 place-items-center rounded-full bg-amber-400 font-black text-amber-950">!</span> Quest</span>
    <span className="flex items-center gap-1"><Gift size={11} className="text-orange-300"/> Bonus</span>
    <span className="flex items-center gap-1"><Check size={11} className="text-emerald-300"/> Done</span>
  </div>;
}

export default function ForestQuestHud({ stage, encounters, available, player, target, mapTheme, bossUnlocked, expanded, onExpand, onSelect, compact = false, dailyXp = null }) {
  const group = encounters.filter(item => !item.special && item.stage === stage);
  const cleared = group.filter(item => item.cleared).length;
  const current = mapTheme.quest.stages[stage];
  const markers = useMemo(()=>questMapMarkers({encounters, available, stage, bossUnlocked, bossPosition:mapTheme.bossArea.boss,theme:mapTheme.id}),[encounters,available,stage,bossUnlocked,mapTheme]);
  const active = markers.filter(m=>m.state==='ready');
  const goal = active.find(m=>m.id===target?.id);
  const sortedActive = expanded ? [...active].sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y)) : [];
  const dialogRef = useRef(null);
  useEffect(() => { if (expanded) focusDialog(dialogRef.current, '[data-rpg-map-close]'); }, [expanded]);
  return <>
    <section aria-label={`${mapTheme.name} quest progress`} className={`pointer-events-none absolute left-2 top-[4.1rem] z-20 ${compact ? 'max-w-[42vw]' : 'w-[min(51vw,17rem)]'} rounded-xl border border-amber-200/20 bg-slate-950/90 px-2.5 py-2 text-white shadow-xl sm:left-4 sm:top-[4.5rem] sm:px-4`}>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-amber-200">
        {stage === 3 ? <Swords size={15} /> : <Compass size={15} />} {current?.name || mapTheme.quest.gates.at(-1).name}
      </div>
      <div className="flex gap-1.5" aria-label={`${stage} of 3 crystals collected`}>
        {mapTheme.quest.stages.map((step,i) => <span key={step.name} title={step.crystal} className={`flex h-6 flex-1 items-center justify-center rounded-md border ${i < stage ? 'border-white/50 bg-white/10' : 'border-white/10 bg-black/40'}`} style={{ color: i < stage ? step.color : '#64748b' }}><Gem size={15} fill={i < stage ? step.color : 'none'} /></span>)}
      </div>
      {!compact && <p className="mt-1.5 text-[11px] font-semibold leading-tight sm:text-xs">{current ? `Help the guides · ${cleared}/${group.length}` : 'Follow the trail to the Guardian.'}</p>}
      {!compact && dailyXp!==null && <p className="mt-1 text-[11px] font-black text-emerald-300">Adventure XP: {dailyXp}/40</p>}
      {!compact && current && <p className="mt-1 text-[10px] leading-tight text-slate-300">Unlock: {current.next}</p>}
      {!compact && goal && <div className="mt-1.5 flex items-center gap-1.5 border-t border-white/10 pt-1.5 text-[10px] font-bold text-amber-200"><MapPin size={12} className="shrink-0"/><span className="truncate">Next: {goal.name}</span></div>}
    </section>
    <aside className={`absolute right-2 top-[4.1rem] z-20 ${compact ? 'w-[100px] sm:w-[130px]' : 'w-[min(40vw,13rem)]'} rounded-xl border border-white/20 bg-slate-950/90 p-1.5 text-white shadow-xl sm:right-4 sm:top-[4.5rem]`}>
      <button type="button" aria-label="Open full quest map" title="Open full quest map (M)" aria-expanded={expanded} onClick={()=>onExpand(true)} className="block w-full text-left">
        <div className="flex items-center justify-between gap-1 px-1 pb-1 text-[10px] font-black uppercase tracking-wider sm:text-xs"><span className="flex items-center gap-1"><MapPin size={12} /> Map · {active.length}</span><Maximize2 size={13}/></div>
        <MiniMap stage={stage} player={player} target={target} mapTheme={mapTheme} markers={markers}/>
      </button>
      {!compact && <MapLegend/>}
    </aside>
    {expanded && <div ref={dialogRef} tabIndex={-1} onKeyDown={event => handleRpgDialogKeyDown(event, dialogRef.current, () => onExpand(false))} role="dialog" aria-modal="true" aria-label="Full quest map" className="absolute inset-0 z-[45] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm">
      <section className="max-h-[94%] w-full max-w-lg overflow-y-auto rounded-2xl border border-amber-100/30 bg-slate-950 p-3 text-white shadow-2xl sm:p-4">
        <header className="mb-3 flex items-center justify-between"><div><h2 className="flex items-center gap-2 text-lg font-black"><MapPin size={20} className="text-amber-300"/> {mapTheme.name}</h2><p className="text-xs text-slate-300">Select a guide or bonus to track.</p></div><button type="button" aria-label="Close quest map" data-rpg-map-close onClick={()=>onExpand(false)} className="grid h-10 w-10 place-items-center rounded-full bg-white/10"><X size={22}/></button></header>
        <MiniMap stage={stage} player={player} target={target} mapTheme={mapTheme} markers={markers} expanded onSelect={onSelect}/>
        <MapLegend/>
        <div className="mt-4 flex items-center justify-between border-b border-white/10 pb-2"><h3 className="text-sm font-black">Available quests</h3><span className="text-xs text-amber-200">{active.length} remaining</span></div>
        <div className="mt-2 space-y-1.5">{sortedActive.map(m=><button key={m.id} type="button" aria-label={`Track ${m.name}${m.number ? ' quest '+m.number : ''}`} onClick={()=>onSelect(m.id)} className={`flex w-full items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-bold ${m.id===goal?.id?'border-amber-300/60 bg-amber-300/10':'border-white/10 bg-white/5'}`}>
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border ${markerStyle(m.kind)}`}><MarkerGlyph marker={m} size={15}/></span>
          <span className="flex-1">{m.name}<span className="ml-2 font-medium text-slate-400">{m.kind==='guide'?`Quest ${m.number || ''}`:m.kind==='boss'?'Boss':'Bonus'}</span></span>
          <span className="text-[10px] text-amber-200">{m.id===goal?.id?'Tracking':'Track'}</span><ChevronRight size={15}/>
        </button>)}</div>
      </section>
    </div>}
  </>;
}
