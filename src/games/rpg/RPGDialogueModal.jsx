import React, { useEffect, useRef } from 'react';
import { ArrowRight, Volume2, X } from 'lucide-react';
import RPGSprite from './RPGSprite';
import { questCharacter } from './questCharacters';
import { focusDialog, handleRpgDialogKeyDown, isNativeActivationTarget } from './rpgKeyboard';

export default function RPGDialogueModal({ encounter, theme, onReady, onClose, onListen }) {
  const npc = questCharacter(encounter, theme);
  const dialogRef = useRef(null);
  useEffect(() => focusDialog(dialogRef.current, '[data-rpg-primary]'), []);
  const onDialogKeyDown = event => {
    if (handleRpgDialogKeyDown(event, dialogRef.current, onClose)) return;
    if (event.key === 'Enter' && !isNativeActivationTarget(event.target)) {
      event.preventDefault();
      onReady();
    }
  };
  return <div ref={dialogRef} tabIndex={-1} onKeyDown={onDialogKeyDown} role="dialog" aria-modal="true" aria-label={`Talk to ${npc.title}`} className="absolute inset-0 z-50 flex items-end justify-center bg-slate-950/45 px-3 pb-5 pt-28 backdrop-blur-[2px] sm:items-center sm:p-5">
    <section className="w-full max-w-xl overflow-y-auto rounded-[1.6rem] border-2 border-amber-200 bg-[#fffbeb] p-4 text-slate-900 shadow-2xl sm:p-6">
      <div className="flex items-center gap-3">
        <div className="grid h-[76px] w-[76px] shrink-0 place-items-center rounded-2xl border border-amber-200 bg-amber-100"><RPGSprite name={npc.sprite} size={76} /></div>
        <div className="flex-1"><p className="text-[10px] font-black uppercase tracking-widest text-amber-800">{npc.type}</p><h2 className="text-lg font-black">{npc.title}</h2></div>
        <button type="button" aria-label="Close dialogue" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-amber-100 text-amber-900"><X size={20}/></button>
      </div>
      <div className="mt-3 rounded-2xl border border-amber-200 bg-white px-4 py-4">
        <p className="text-sm font-semibold leading-relaxed sm:text-base">“{npc.intro}”</p>
        <button type="button" onClick={()=>onListen(npc.intro)} aria-label="Listen to NPC" className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700"><Volume2 size={16}/> Listen</button>
      </div>
      <div className="mt-4 grid grid-cols-[1fr_1.5fr] gap-2">
        <button type="button" onClick={onClose} className="min-h-12 rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm font-extrabold text-slate-700">Not yet <kbd className="ml-1 hidden rounded bg-slate-100 px-1.5 py-0.5 text-[10px] sm:inline">Esc</kbd></button>
        <button type="button" data-rpg-primary onClick={onReady} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 py-2 text-sm font-black text-white shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"><span>I'm ready!</span><kbd className="hidden rounded bg-white/20 px-1.5 py-0.5 text-[10px] sm:inline">Enter</kbd><ArrowRight size={17}/></button>
      </div>
    </section>
  </div>;
}
