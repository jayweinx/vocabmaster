import React from 'react';
import { CheckCircle2, Gem, Lock } from 'lucide-react';
import RPGSprite, { playerSprite } from './RPGSprite';
import { FOREST_GATES, FOREST_TRAILS } from './forestQuest';

const npcSprites = ['villager', 'ranger', 'merchant', 'scholar', 'listener', 'mentor'];
const assetUrl = (path) => `${import.meta.env.BASE_URL}${String(path || '').replace(/^\//, '')}`;

const encounterSprite = (encounter, index) => {
  if (encounter.mode === 'MATCH') return encounter.cleared ? 'chestOpen' : 'chestClosed';
  if (encounter.mode === 'SENTENCE_BUILDER') return 'mentor';
  return npcSprites[index % npcSprites.length];
};

function Encounter({ encounter, index, highlighted, forest, onEncounter }) {
  const isChest = encounter.mode === 'MATCH';
  const size = isChest ? 76 : 64;
  return <div
    className="absolute"
    style={{ left: encounter.x - size / 2, top: encounter.y - size * (forest ? 0.81 : 0.72), width: size, height: size, zIndex: forest ? Math.round(encounter.y) : undefined }}
  >
    {forest && <div className={`absolute bottom-1 left-1/2 h-3 w-10 -translate-x-1/2 rounded-[50%] ${highlighted ? 'bg-amber-300/60 ring-2 ring-amber-100/80' : 'bg-black/25'}`} />}
    {forest && !encounter.cleared && <span aria-hidden="true" className={`absolute -top-5 left-1/2 z-10 grid h-7 w-7 -translate-x-1/2 place-items-center rounded-full border-2 border-amber-50 bg-amber-400 text-amber-950 shadow-lg ${highlighted ? 'motion-safe:animate-bounce' : ''}`}>{isChest ? <Gem size={16} /> : <b>!</b>}</span>}
    <button type="button" tabIndex={-1} aria-label={isChest ? 'Treasure chest' : forest ? 'Forest guide' : 'Challenge character'} className="relative block h-full w-full" onClick={() => onEncounter?.(encounter.id)}>
      <RPGSprite
        name={encounterSprite(encounter, index)}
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

const crystalCrossing = FOREST_TRAILS.find(t => t.id === 'crystal-crossing');
const bridgeLine = crystalCrossing.points.map(p => `${p.x},${p.y}`).join(' ');
const bridgePlanks = crystalCrossing.points.slice(1).flatMap((b,i) => {
  const a = crystalCrossing.points[i], length = Math.hypot(b.x-a.x,b.y-a.y);
  const count = Math.ceil(length/11);
  return Array.from({length:count}, (_,j) => {
    const t = (j+.5)/count;
    return { x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t, angle:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI, size:length/count };
  });
});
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

const ForestWorldChanges = React.memo(function ForestWorldChanges({ stage }) {
  return <>
    {stage >= 2 && <svg aria-label="Unlocked crystal bridge" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 2175 1450">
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
    {FOREST_GATES.filter(g => g.stage > stage).map(g => <div key={g.name} aria-label={`Locked ${g.name}`} className="pointer-events-none absolute" style={{ left: g.x, top: g.y, zIndex: Math.round(g.y + 1) }}>
      <span className="absolute left-0 top-0 h-3 w-[76px] rounded-full border-2 border-violet-200 bg-violet-500/90 shadow-[0_0_14px_#a78bfa]" style={{ transform: `translate(-50%,-50%) rotate(${g.angle}deg)` }} />
      <span className="absolute left-0 top-[-36px] grid h-8 w-8 -translate-x-1/2 place-items-center rounded-full border-2 border-violet-200 bg-violet-950 text-violet-100 shadow-md"><Lock size={16}/></span>
    </div>)}
  </>;
});

function RPGMap({ mapTheme, camera, player, facing, encounters, bossUnlocked, stage = 0, target, moving, onEncounter }) {
  const forest = mapTheme.id === 'forest';
  const gateSize = 132;
  const gateCenter = {
    x: mapTheme.bossArea.gate.x + mapTheme.bossArea.gate.w / 2,
    y: mapTheme.bossArea.gate.y + mapTheme.bossArea.gate.h / 2,
  };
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
    <style>{`@keyframes quest-walk {0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-4px) rotate(2deg)}} @media(prefers-reduced-motion:no-preference){.quest-walking{animation:quest-walk .26s ease-in-out infinite}}`}</style>
    {forest ? <ForestWorldChanges stage={stage} /> : <>
      <RPGSprite name="portal" size={148} label="Boss portal" className="absolute opacity-80 motion-safe:animate-pulse" style={{ left: mapTheme.bossArea.boss.x - 74, top: mapTheme.bossArea.boss.y - 112 }} />
      <RPGSprite name={bossUnlocked ? 'gateUnlocked' : 'gateLocked'} size={gateSize} label={bossUnlocked ? 'Unlocked Boss Gate' : 'Locked Boss Gate'} className="absolute drop-shadow-2xl" style={{ left: gateCenter.x - gateSize / 2, top: gateCenter.y - gateSize * 0.72 }} />
    </>}
    {encounters.map((encounter, index) => <Encounter key={encounter.id} encounter={encounter} index={index} highlighted={target?.id === encounter.id} forest={forest} onEncounter={onEncounter} />)}
    <RPGSprite
      name="guardian"
      size={92}
      label="Word Guardian"
      className={`absolute drop-shadow-xl transition ${bossUnlocked ? 'opacity-100' : 'opacity-65 saturate-50'}`}
      style={{ left: mapTheme.bossArea.boss.x - 46, top: mapTheme.bossArea.boss.y - (forest ? 75 : 48), zIndex: forest ? Math.round(mapTheme.bossArea.boss.y) : undefined }}
    />
    <div className="pointer-events-none absolute" style={{ left: player.x - 35, top: player.y - (forest ? 59 : 53), width: 70, height: 70, zIndex: forest ? Math.round(player.y) : 10 }}>
      {forest && <div className="absolute bottom-2 left-1/2 h-3 w-10 -translate-x-1/2 rounded-[50%] bg-black/30 blur-[1px]" />}
      <RPGSprite name={playerSprite(facing)} size={70} label={`Player facing ${facing}`} className={`relative drop-shadow-md ${moving && forest ? 'quest-walking' : ''}`} />
    </div>
    {forest && <ForestForeground art={mapTheme.asset} />}
  </div>;
}

export default React.memo(RPGMap);
