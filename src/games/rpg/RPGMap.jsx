import React from 'react';
import { CheckCircle2, Gem, Lock } from 'lucide-react';
import RPGSprite from './RPGSprite';
import RPGPlayerSprite from './RPGPlayerSprite';
import { PLAYER_SIZE, PLAYER_FOOT_Y } from './runAnimation';

import { questCharacter } from './questCharacters';
const assetUrl = (path) => `${import.meta.env.BASE_URL}${String(path || '').replace(/^\//, '')}`;

function Encounter({ encounter, highlighted, theme, onEncounter }) {
  const npc = questCharacter(encounter,theme);
  const isChest = encounter.mode === 'MATCH';
  const size = isChest ? 76 : 64;
  return <div
    className="absolute"
    style={{ left: encounter.x - size / 2, top: encounter.y - size * 0.81, width: size, height: size, zIndex: Math.round(encounter.y) }}
  >
    {<div className={`absolute bottom-1 left-1/2 h-3 w-10 -translate-x-1/2 rounded-[50%] ${highlighted ? 'bg-amber-300/60 ring-2 ring-amber-100/80' : 'bg-black/25'}`} />}
    {!encounter.cleared && <span aria-hidden="true" className={`absolute -top-5 left-1/2 z-10 grid h-7 w-7 -translate-x-1/2 place-items-center rounded-full border-2 border-amber-50 bg-amber-400 text-amber-950 shadow-lg ${highlighted ? 'motion-safe:animate-bounce' : ''}`}>{isChest ? <Gem size={16} /> : <b>!</b>}</span>}
    <button type="button" tabIndex={-1} aria-label={isChest ? 'Treasure chest' : npc.title} className="relative block h-full w-full" onClick={() => onEncounter?.(encounter.id)}>
      <RPGSprite
        name={npc.sprite}
        size={size}
        label={isChest ? (encounter.cleared ? 'Opened treasure chest' : 'Treasure challenge') : encounter.cleared ? 'Completed character' : 'Challenge character'}
        className={encounter.cleared && !isChest ? 'opacity-90 saturate-75' : ''}
      />
    </button>
    {encounter.cleared && <span aria-label="Challenge completed" className="absolute -right-1 -top-1 grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-emerald-500 text-white shadow-lg">
      <CheckCircle2 size={18} aria-hidden="true" />
    </span>}
  </div>;
}

function bridgeGeometry(trail) {
  const line=trail.points.map(p=>`${p.x},${p.y}`).join(' ');
  const planks=trail.points.slice(1).flatMap((b,i)=>{
    const a=trail.points[i], length=Math.hypot(b.x-a.x,b.y-a.y);
    const count=Math.ceil(length/11);
    return Array.from({length:count},(_,j)=>{
      const t=(j+.5)/count;
      return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,angle:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,size:length/count};
    });
  });
  return {line,planks};
}
const foreground = [
  { depth: 694, shape: [[968,607],[979,584],[997,598],[1000,623],[1007,635],[1007,680],[990,694],[965,681],[961,641],[969,629]] },
  { depth: 722, shape: [[1044,655],[1053,638],[1074,635],[1084,650],[1089,673],[1085,710],[1065,723],[1038,708],[1037,680]] },
];
const ForestForeground = React.memo(function ForestForeground({ art }) {
  return foreground.map((mask,i) => <div key={i} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{
    backgroundImage: `url(${assetUrl(art)})`, backgroundSize: '100% 100%',
    clipPath: `polygon(${mask.shape.map(([x,y])=>`${x/18}% ${y/12}%`).join(',')})`,
    zIndex: Math.round(mask.depth * 2175 / 1800),
  }} />);
});

const QuestWorldChanges = React.memo(function QuestWorldChanges({ stage, mapTheme }) {
  const crystalCrossing=mapTheme.quest.trails.find(t=>t.id==='crystal-crossing'||t.id==='campus-skywalk');
  const {line:bridgeLine,planks:bridgePlanks}=React.useMemo(()=>crystalCrossing?bridgeGeometry(crystalCrossing):{},[crystalCrossing]);
  return <>
    {crystalCrossing && stage >= crystalCrossing.stage && <svg aria-label={mapTheme.id==='forest'?'Unlocked crystal bridge':'Unlocked campus skywalk'} className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${mapTheme.world.width} ${mapTheme.world.height}`}>
      <defs>
        <linearGradient id="forest-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9aa67"/><stop offset=".47" stopColor="#bd884d"/><stop offset="1" stopColor="#976337"/>
        </linearGradient>
      </defs>
      <polyline points={bridgeLine} stroke="#27363b" strokeWidth={crystalCrossing.radius*2+8} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity=".65"/>
      <polyline points={bridgeLine} stroke="#664328" strokeWidth={crystalCrossing.radius*2} fill="none" strokeLinecap="round" strokeLinejoin="round"/>
      {bridgePlanks.map((p,i) => <g key={i} transform={`translate(${p.x} ${p.y}) rotate(${p.angle})`}>
        <rect x={-p.size/2+.3} y={-crystalCrossing.radius} width={p.size-.6} height={crystalCrossing.radius*2} rx="2" fill="url(#forest-wood)" stroke="#754522" strokeWidth=".8"/>
        <path d={`M-2 ${-crystalCrossing.radius+4} v${crystalCrossing.radius*2-8}`} stroke={i%2?'#e5ba80':'#986b3f'} strokeWidth=".8" opacity=".65"/>
        <circle cy={-crystalCrossing.radius+4} r="1.5" fill="#614429"/>
        <circle cy={crystalCrossing.radius-4} r="1.5" fill="#614429"/>
      </g>)}
      {[crystalCrossing.points[0],crystalCrossing.points.at(-1)].map((p,i) => <g key={i} transform={`translate(${p.x} ${p.y})`}>
        <circle r="7" fill="#67e8f9" opacity=".35"/><circle r="3" fill="#cffafe"/>
      </g>)}
    </svg>}
    {mapTheme.quest.gates.filter(g => g.stage > stage).map(g => <div key={g.name} aria-label={`Locked ${g.name}`} className="pointer-events-none absolute" style={{ left: g.x, top: g.y, zIndex: Math.round(g.y + 1) }}>
      <span className="absolute left-0 top-0 h-3 w-[76px] rounded-full border-2 border-violet-200 bg-violet-500/90 shadow-[0_0_14px_#a78bfa]" style={{ width: g.width || 76, transform: `translate(-50%,-50%) rotate(${g.angle}deg)` }} />
      <span className="absolute left-0 top-[-36px] grid h-8 w-8 -translate-x-1/2 place-items-center rounded-full border-2 border-violet-200 bg-violet-950 text-violet-100 shadow-md"><Lock size={16}/></span>
    </div>)}
  </>;
});

function RPGMap({ mapTheme, camera, player, facing, encounters, bossUnlocked, stage = 0, target, moving, runFrame = 0, onEncounter }) {
  const forest = mapTheme.id === 'forest';
  return <div
    aria-label={`${mapTheme.name} adventure map`}
    className="absolute inset-0 bg-center bg-no-repeat touch-none will-change-transform"
    style={{
      transform: `translate3d(${-camera.x}px, ${-camera.y}px, 0)`,
      width: mapTheme.world.width,
      height: mapTheme.world.height,
      backgroundImage: `url(${assetUrl(mapTheme.asset)})`,
      backgroundSize: '100% 100%',
      isolation: 'isolate',
    }}
  >
    <QuestWorldChanges stage={stage} mapTheme={mapTheme} />
    {encounters.map(encounter => <Encounter key={encounter.id} encounter={encounter} highlighted={target?.id === encounter.id} theme={mapTheme.id} onEncounter={onEncounter} />)}
    <RPGSprite
      name="guardian"
      size={92}
      label="Word Guardian"
      className={`absolute drop-shadow-xl transition ${bossUnlocked ? 'opacity-100' : 'opacity-65 saturate-50'}`}
      style={{ left: mapTheme.bossArea.boss.x - 46, top: mapTheme.bossArea.boss.y - 75, zIndex: Math.round(mapTheme.bossArea.boss.y) }}
    />
    <div data-rpg-player className="pointer-events-none absolute" style={{ left: player.x - PLAYER_SIZE / 2, top: player.y - PLAYER_FOOT_Y, width: PLAYER_SIZE, height: PLAYER_SIZE, zIndex: Math.round(player.y) }}>
      <RPGPlayerSprite facing={facing} moving={moving} frame={runFrame} />
    </div>
    {forest && <ForestForeground art={mapTheme.asset} />}
  </div>;
}

export default React.memo(RPGMap);
