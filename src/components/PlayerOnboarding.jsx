import React, { useState } from 'react';
import { Check, ChevronLeft, LockKeyhole, UserRound } from 'lucide-react';
import { legacyPlayerNamePrefill, normalizePlayerName, playerNameError } from '../services/playerIdentity';

const initialName = () => {
  try { return legacyPlayerNamePrefill(localStorage.getItem('evm_user')); }
  catch { return ''; }
};

export default function PlayerOnboarding({ onCreate, onTeacherLogin, blockedByAccount, onSwitchToStudent }) {
  const [name, setName] = useState(initialName);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const cleaned = normalizePlayerName(name);

  const continueToConfirmation = (event) => {
    event.preventDefault();
    const problem = playerNameError(name);
    if (problem) { setError(problem); return; }
    setError('');
    setConfirming(true);
  };

  const create = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      await onCreate(cleaned);
    } catch (createError) {
      setError(createError.message || 'Could not create your player profile. Please retry.');
      if (createError.code === '23505' || /already taken/i.test(createError.message || '')) setConfirming(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-[100dvh] w-full overflow-y-auto bg-gradient-to-br from-indigo-50 via-white to-violet-50 px-4 py-8 text-gray-800 sm:py-12">
      <section className="mx-auto w-full max-w-md rounded-[2rem] border border-indigo-100 bg-white p-6 shadow-2xl shadow-indigo-100 sm:p-9">
        <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-200">
          {confirming ? <LockKeyhole size={30} /> : <UserRound size={30} />}
        </div>
        <p className="mb-2 text-xs font-black uppercase tracking-[0.2em] text-indigo-500">Vocab Master Player</p>
        <h1 className="mb-3 text-3xl font-black leading-tight">{confirming ? 'Confirm your player name' : 'Choose your player name'}</h1>
        {blockedByAccount && <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-900"><p className="font-bold">This signed-in account is not in the teacher allowlist.</p><p className="mt-1">Sign out of it to create an anonymous student player.</p><button type="button" onClick={onSwitchToStudent} className="mt-3 rounded-xl bg-white px-4 py-3 font-black text-amber-800 shadow-sm">Switch to Student</button></div>}
        {!confirming ? (
          <form onSubmit={continueToConfirmation}>
            <p className="mb-6 text-sm leading-relaxed text-gray-600">Your name will appear in games and results. You can choose it once. Changing it later will require a Name Change Card.</p>
            <label htmlFor="player-name" className="mb-2 block text-sm font-bold">Player name</label>
            <input id="player-name" autoFocus maxLength={30} autoComplete="nickname" value={name}
              onChange={event => { setName(event.target.value); setError(''); }}
              placeholder="2–20 characters" className="mb-2 w-full rounded-2xl border-2 border-gray-200 bg-gray-50 px-4 py-4 text-lg font-bold outline-none focus:border-indigo-500" />
            <p className="mb-6 text-xs text-gray-500">Names are unique, ignoring case and extra spaces.</p>
            {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p>}
            <button type="submit" disabled={blockedByAccount} className="w-full rounded-2xl bg-indigo-600 px-5 py-4 font-black text-white shadow-lg shadow-indigo-100 hover:bg-indigo-700 disabled:opacity-50">Continue</button>
          </form>
        ) : (
          <div>
            <p className="mb-4 text-sm leading-relaxed text-gray-600">Please check the spelling. Once saved, this name is locked to this browser's anonymous player account.</p>
            <div className="mb-5 break-words rounded-2xl border-2 border-indigo-100 bg-indigo-50 px-5 py-5 text-center text-2xl font-black text-indigo-700">{cleaned}</div>
            <p className="mb-6 text-xs leading-relaxed text-gray-500">Keep using this browser to retain your player profile. Clearing browser data or using another device may create a different anonymous account.</p>
            {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p>}
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={submitting} onClick={() => setConfirming(false)} className="flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl bg-gray-100 px-4 font-bold text-gray-700 disabled:opacity-50"><ChevronLeft size={18} /> Go Back</button>
              <button type="button" disabled={submitting || blockedByAccount} onClick={create} className="flex min-h-12 flex-[2] items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 font-black text-white shadow-lg shadow-indigo-100 hover:bg-indigo-700 disabled:opacity-50"><Check size={18} /> {submitting ? 'Saving…' : 'Confirm Name'}</button>
            </div>
          </div>
        )}
        <div className="mt-7 border-t border-gray-100 pt-5 text-center">
          <button type="button" onClick={onTeacherLogin} className="rounded-xl px-4 py-3 text-sm font-bold text-indigo-600 hover:bg-indigo-50">Teacher Login</button>
        </div>
      </section>
    </main>
  );
}
