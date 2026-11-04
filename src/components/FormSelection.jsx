import React, { useState } from 'react';

export default function FormSelection({ playerName, onConfirm, onTeacherLogin }) {
  const [selected, setSelected] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (!selected || saving) return;
    setSaving(true);
    setError('');
    try { await onConfirm(selected); }
    catch (cause) { setError(cause.message || 'Could not save your Form. Please try again.'); setSaving(false); }
  };

  return <main className="flex min-h-[100dvh] items-center justify-center bg-gradient-to-br from-indigo-100 via-white to-amber-100 p-4 sm:p-8">
    <section className="w-full max-w-lg rounded-3xl border border-indigo-100 bg-white p-5 text-center shadow-xl sm:p-9">
      <span className="text-4xl" aria-hidden="true">🎓</span>
      <h1 className="mt-3 text-3xl font-black text-slate-900">Choose Your Form</h1>
      <p className="mt-2 text-slate-600">Hi {playerName}. Which school year are you in?</p>
      {!confirming ? <>
        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[1,2,3,4,5].map(form => <button key={form} type="button" aria-pressed={selected === form}
            onClick={() => { setSelected(form); setError(''); }}
            className={`min-h-14 rounded-2xl border-2 px-3 font-black focus-visible:outline-4 focus-visible:outline-indigo-300 ${selected === form ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-indigo-100 bg-indigo-50 text-indigo-700 hover:border-indigo-300'}`}>Form {form}</button>)}
        </div>
        <button type="button" disabled={!selected} onClick={() => setConfirming(true)}
          className="mt-7 min-h-12 w-full rounded-2xl bg-indigo-600 px-5 py-3 font-black text-white disabled:opacity-40">Confirm</button>
      </> : <>
        <p className="mt-7 rounded-2xl bg-indigo-50 p-5 text-lg font-bold text-indigo-900">You selected <strong>Form {selected}</strong>.</p>
        <p className="mt-3 text-sm text-slate-600">Your teacher will check and approve your Form. You can keep practising and earning personal XP while you wait.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" disabled={saving} onClick={() => setConfirming(false)} className="min-h-12 flex-1 rounded-2xl border-2 border-indigo-100 px-4 font-bold text-indigo-700">Change</button>
          <button type="button" disabled={saving} onClick={save} className="min-h-12 flex-1 rounded-2xl bg-indigo-600 px-4 font-black text-white disabled:opacity-50">{saving ? 'Saving…' : 'Request Form'}</button>
        </div>
      </>}
      {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-700">{error}</p>}
      <button type="button" onClick={onTeacherLogin} className="mt-6 text-sm font-bold text-indigo-600 underline">Teacher Login</button>
    </section>
  </main>;
}
