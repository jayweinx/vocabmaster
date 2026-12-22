import React, { useState } from 'react';
import { BookOpen, Brain, Check, Crown, Flame, Gem, Lock, RefreshCw, Shield, Sparkles, Swords, Trophy } from 'lucide-react';

const TIERS=[
  {key:'explorer',name:'Explorer',xp:40,icon:Shield,color:'text-amber-700 bg-amber-100'},
  {key:'adventurer',name:'Adventurer',xp:100,icon:Swords,color:'text-blue-700 bg-blue-100'},
  {key:'guardian',name:'Guardian',xp:160,icon:Shield,color:'text-violet-700 bg-violet-100'},
  {key:'legend',name:'Legend',xp:200,icon:Crown,color:'text-amber-700 bg-amber-100'},
];
const BADGES=[
  {key:'boss_slayer',name:'Boss Slayer',icon:Swords,description:'Defeat the Word Guardian (on this device).'},
  {key:'personal_best',name:'Personal Best',icon:Sparkles,description:'Beat your earlier weekly record.'},
  {key:'memory_master',name:'Memory Master',icon:Brain,description:'Finish three spaced reviews in one day.'},
  {key:'consistent_explorer',name:'Consistent Explorer',icon:Flame,description:'Earn Adventure XP on five days in one week.'},
  {key:'weekly_champion',name:'Weekly Champion',icon:Trophy,description:'Finish a weekly league in joint or sole first place with at least two competitors.'},
];
function Meter({value,max,color='bg-indigo-500'}) {
  return <div className="h-2.5 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
    <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{width:`${Math.min(100,100*value/max)}%`}}/>
  </div>;
}
function TaskGroup({tasks,kind}) {
  const group=tasks.filter(t=>t.kind===kind),done=group.filter(t=>t.completed).length;
  const Icon=kind==='review'?Brain:BookOpen;
  return <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
    <div className="flex items-center gap-2"><Icon size={18} className={kind==='review'?'text-violet-600':'text-indigo-600'}/><strong className="flex-1 text-sm text-slate-800">{kind==='review'?'Memory Quest':'Vocabulary Quest'}</strong><span className="text-xs font-black text-slate-600">{done}/{group.length}</span></div>
    {group.length>0?<div className="mt-2 flex flex-wrap gap-1.5" aria-label={`${done} of ${group.length} completed`}>
      {group.map(t=><span key={t.slot} title={t.completed?'Completed':'Available quest'} className={`grid h-7 w-7 place-items-center rounded-lg border ${t.completed?'border-emerald-200 bg-emerald-100 text-emerald-700':'border-slate-200 bg-white text-slate-400'}`}>{t.completed?<Check size={16}/>:<Gem size={14}/>}</span>)}
      </div>:<p className="mt-2 text-xs text-slate-500">No reviews due yet. Learn new words today.</p>}
  </div>;
}
function LevelBadge({tier,earned,current}) {
  const Icon=tier.icon;
  return <div className={`rounded-xl border text-center p-2 ${current?'border-indigo-300 bg-indigo-50':'border-slate-200 bg-white'}`}>
    <span className={`mx-auto grid h-11 w-11 place-items-center rounded-xl ${earned?tier.color:'bg-slate-100 text-slate-400'}`}><Icon size={24}/></span>
    <p className="mt-1.5 text-[11px] font-black text-slate-800">{tier.name}</p>
    <p className="text-[10px] font-bold text-slate-500">{earned?'Earned':tier.xp+' XP'}</p>
  </div>;
}
export default function RPGAdventureLeague({data,loading,error,onRefresh,onDaily,bossSlayer=false}) {
  const [tab,setTab]=useState('daily');
  const [starting,setStarting]=useState(false);
  if(!data||data.status!=='ready'){
    const info=data?.status==='unassigned'?'Ask your teacher to approve your Form to join the weekly league.':data?.status==='insufficient_words'?`Form ${data.form_level} needs at least 40 vocabulary items before ranked quests can begin.`:data?.status==='no_profile'?'Set up your player profile to join the league.':error?'League unavailable. Check your connection and try again.':'Loading your adventure league…';
    return <section className="mx-auto mb-4 w-full max-w-3xl rounded-2xl border border-indigo-100 bg-white p-4 text-left shadow-sm"><div className="flex gap-3 items-center"><Trophy size={25} className="shrink-0 text-amber-500"/><div className="flex-1"><h2 className="font-black text-slate-900">Adventure League</h2><p role="status" className="mt-1 text-sm text-slate-600">{info}</p></div>{(error||(!loading&&data?.status!=='ready'))&&<button type="button" aria-label="Refresh league" onClick={onRefresh} className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><RefreshCw size={18}/></button>}</div></section>;
  }
  const tasks=data.tasks||[],xp=data.weekly_xp||0,today=data.today_xp||0;
  const next=TIERS.find(t=>xp<t.xp),current=[...TIERS].reverse().find(t=>xp>=t.xp);
  const badges={...data.badges,boss_slayer:bossSlayer};
  const allAvailable=tasks.length>=3&&tasks.every(t=>t.word&&String(t.meaning||t.mandarin||'').trim());
  const start=async()=>{if(starting)return;setStarting(true);try{await onDaily?.();}finally{setStarting(false);}};
  return <section aria-label="Adventure League" className="mx-auto mb-4 w-full max-w-3xl overflow-hidden rounded-3xl border border-indigo-100 bg-white text-left shadow-lg">
    <div className="bg-gradient-to-r from-indigo-950 via-indigo-900 to-violet-800 p-4 text-white sm:p-5">
      <div className="flex items-center gap-3"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-amber-300 text-amber-950 shadow-lg"><Trophy size={27}/></span><div className="flex-1"><h2 className="text-xl font-black">Adventure League</h2><p className="text-xs font-medium text-indigo-200">Form {data.form_level} · Weekly season</p></div><button type="button" onClick={onRefresh} aria-label="Refresh league" disabled={loading} className="grid h-10 w-10 place-items-center rounded-xl bg-white/10"><RefreshCw size={18} className={loading?'animate-spin':''}/></button></div>
      <div className="mt-4 flex items-end justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-widest text-indigo-200">Weekly Adventure XP</p><p className="mt-1 text-3xl font-black tabular-nums">{xp}<span className="text-base text-indigo-200"> / 200</span></p></div><div className="rounded-xl bg-white/10 px-3 py-2 text-right"><p className="text-xs text-indigo-200">Your rank</p><p className="text-xl font-black tabular-nums">{data.rank?'#'+data.rank:'—'}</p></div></div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-amber-300 transition-all" style={{width:`${xp/2}%`}}/></div>
      <p className="mt-2 text-xs text-indigo-100">{next?`${next.xp-xp} XP to ${next.name}`:'Legend reached! Keep exploring for fun.'} · {Math.min(5,data.active_days||0)}/5 active days</p>
    </div>
    {error&&<p role="status" className="bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800">Connection interrupted. Showing the last verified totals.</p>}
    <div className="p-4 sm:p-5">
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" aria-label="League sections">
        {[['daily','Daily Quest',BookOpen],['rank','Leaderboard',Trophy],['badges','Badges',Gem]].map(([id,label,Icon])=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>setTab(id)} className={`flex min-h-10 items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-black sm:text-sm ${tab===id?'bg-white text-indigo-700 shadow-sm':'text-slate-500'}`}><Icon size={15}/><span>{label}</span></button>)}
      </div>
      {tab==='daily'&&<>
        <div className="flex items-center justify-between"><h3 className="font-black text-slate-900">Today's adventure</h3><p className="text-sm font-black text-indigo-700 tabular-nums">{today}/40 XP</p></div>
        <div className="my-2"><Meter value={today} max={40}/></div>
        <div className="grid gap-2 sm:grid-cols-2"><TaskGroup tasks={tasks} kind="learn"/><TaskGroup tasks={tasks} kind="review"/></div>
        {onDaily&&<button type="button" onClick={start} disabled={starting||!allAvailable} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 font-black text-white shadow-md disabled:opacity-50"><Swords size={20}/>{starting?'Preparing quests…':today===40?'Replay today’s adventure':'Play daily adventure'}</button>}
        {!allAvailable&&<p className="mt-2 text-xs text-amber-700">Some assigned words are unavailable. You can still practise other vocabulary.</p>}
        <p className="mt-3 text-xs leading-relaxed text-slate-500">5 XP per assigned word. Repeated answers and map changes do not earn extra rank XP. Best five days count each week; mistakes cost no Adventure XP. New quests at Malaysia midnight.</p>
      </>}
      {tab==='rank'&&<>
        <div className="flex items-center justify-between"><h3 className="font-black text-slate-900">Top adventurers</h3><span className="text-xs font-bold text-slate-500">Resets Monday</span></div>
        <div className="mt-3 space-y-2">
          {(data.top||[]).map((row,i)=><div key={i} className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${row.is_you?'border-indigo-200 bg-indigo-50':'border-slate-100 bg-slate-50'}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg font-black ${row.rank===1?'bg-amber-200 text-amber-900':'bg-slate-200 text-slate-700'}`}>{row.rank===1?<Crown size={20}/>:row.rank}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-black text-slate-800">{row.name}</p><div className="mt-1"><Meter value={row.xp} max={200} color={row.is_you?'bg-indigo-500':'bg-amber-400'}/></div></div><strong className="text-sm tabular-nums text-slate-800">{row.xp} XP</strong>
          </div>)}
          {!(data.top||[]).length&&<p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">No adventurers have earned XP yet. Be the first!</p>}
          {!(data.top||[]).some(row=>row.is_you)&&<div className="flex justify-between rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm"><b>{data.rank?'#'+data.rank:'Unranked'} · You</b><b>{xp} XP</b></div>}
        </div>
        <p className="mt-3 text-xs text-slate-500">Same Form only. Equal points share the same rank. Player names are private.</p>
      </>}
      {tab==='badges'&&<>
        <h3 className="mb-2 font-black text-slate-900">Your adventure levels</h3>
        <div className="grid grid-cols-4 gap-2">{TIERS.map(tier=><LevelBadge key={tier.key} tier={tier} earned={Boolean(badges[tier.key])} current={current?.key===tier.key}/>)}</div>
        <h3 className="mb-2 mt-5 font-black text-slate-900">Achievements</h3>
        <div className="space-y-2">{BADGES.map(({key,name,icon:Icon,description})=><div key={key} className="flex items-center gap-3 rounded-xl border border-slate-100 p-2.5"><span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${badges[key]?'bg-amber-100 text-amber-700':'bg-slate-100 text-slate-400'}`}><Icon size={20}/></span><div className="flex-1"><p className="text-sm font-black text-slate-800">{name}</p><p className="text-xs text-slate-500">{description}</p></div>{badges[key]?<Check className="text-emerald-600" size={19}/>:<Lock className="text-slate-400" size={17}/>}</div>)}</div>
      </>}
    </div>
  </section>;
}
