import React, { useEffect, useState } from 'react';
import { listStudentForms, managePlayerForm } from '../services/formAssignmentService';

const formText = value => value ? `Form ${value}` : '—';

export default function StudentManagement() {
  const [students, setStudents] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const reload = async () => {
    setLoading(true);
    setError('');
    try {
      const rows = await listStudentForms();
      setStudents(rows);
      setDrafts(Object.fromEntries(rows.map(row => [row.user_id, row.requested_form_level || row.approved_form_level || 1])));
    } catch (cause) { setError(cause.message || 'Could not load students.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void reload(); }, []);

  const apply = async () => {
    if (!confirm || busy) return;
    const { student, action, form } = confirm;
    setBusy(student.user_id);
    setError('');
    try {
      const updated = await managePlayerForm(student.user_id, action, action === 'reject' ? null : form);
      setStudents(rows => rows.map(row => row.user_id === student.user_id ? updated : row));
      setNotice(action === 'change'
        ? `${student.display_name} now shows Form ${form}. Their weekly leaderboard group changes next Malaysia Monday.`
        : action === 'approve'
          ? `${student.display_name} was approved for Form ${form}.`
          : `${student.display_name}'s request was rejected.`);
      setConfirm(null);
    } catch (cause) { setError(cause.message || 'Could not update the student Form.'); }
    finally { setBusy(null); }
  };

  return <div className="min-h-full bg-slate-50 p-4 sm:p-8">
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-3xl font-black text-slate-900">Student Management</h1><p className="mt-1 text-sm text-slate-600">Review Form requests and approve the correct school year.</p></div>
        <button type="button" onClick={reload} disabled={loading} className="min-h-11 rounded-xl border-2 border-indigo-100 bg-white px-4 font-bold text-indigo-700 disabled:opacity-50">Refresh</button>
      </div>
      {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 font-bold text-rose-700">{error}</p>}
      {notice && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 font-bold text-emerald-800">{notice}</p>}
      {loading ? <p className="mt-8 font-bold text-indigo-600">Loading students…</p> : !students.length ? <p className="mt-8 rounded-2xl bg-white p-6 text-slate-600">No student profiles yet.</p> :
        <div className="mt-6 grid gap-4">
          {students.map(student => <article key={student.user_id} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="grid gap-3 sm:grid-cols-4 sm:items-center">
              <div><small className="font-bold uppercase text-slate-400">Player Name</small><p className="break-words text-lg font-black text-slate-900">{student.display_name}</p></div>
              <div><small className="font-bold uppercase text-slate-400">Requested</small><p className="font-bold text-slate-700">{formText(student.requested_form_level)}</p></div>
              <div><small className="font-bold uppercase text-slate-400">Approved</small><p className="font-bold text-slate-700">{formText(student.approved_form_level)}</p></div>
              <div><small className="font-bold uppercase text-slate-400">Status</small><p className="font-bold capitalize text-indigo-700">{student.form_status || 'unassigned'}</p></div>
            </div>
            {(student.form_status === 'pending' || student.form_status === 'approved') && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              <label className="text-sm font-bold text-slate-600" htmlFor={`form-${student.user_id}`}>Form</label>
              <select id={`form-${student.user_id}`} value={drafts[student.user_id] || 1} onChange={event => setDrafts(current => ({ ...current, [student.user_id]: Number(event.target.value) }))}
                className="min-h-11 rounded-xl border-2 border-indigo-100 bg-white px-3 font-bold text-indigo-800">
                {[1,2,3,4,5].map(form => <option key={form} value={form}>Form {form}</option>)}
              </select>
              {student.form_status === 'pending' ? <>
                <button type="button" onClick={() => setConfirm({ student, action: 'approve', form: student.requested_form_level })} className="min-h-11 rounded-xl bg-indigo-600 px-4 font-black text-white">Approve</button>
                <button type="button" disabled={drafts[student.user_id] === student.requested_form_level}
                  onClick={() => setConfirm({ student, action: 'approve', form: drafts[student.user_id], override: true })} className="min-h-11 rounded-xl border-2 border-indigo-100 px-4 font-bold text-indigo-700 disabled:opacity-40">Change Form</button>
                <button type="button" onClick={() => setConfirm({ student, action: 'reject', form: null })} className="min-h-11 rounded-xl border-2 border-rose-100 px-4 font-bold text-rose-700">Reject</button>
              </> : <button type="button" disabled={drafts[student.user_id] === student.approved_form_level}
                onClick={() => setConfirm({ student, action: 'change', form: drafts[student.user_id] })} className="min-h-11 rounded-xl bg-indigo-600 px-4 font-black text-white disabled:opacity-40">Change Form</button>}
            </div>}
          </article>)}
        </div>}
    </div>
    {confirm && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-4" role="dialog" aria-modal="true" aria-label="Confirm Form action">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl">
        <h2 className="text-xl font-black text-slate-900">Confirm Form Action</h2>
        <p className="mt-3 text-slate-600">{confirm.action === 'reject' ? `Reject ${confirm.student.display_name}'s Form request?` : `${confirm.override ? 'Approve with a different Form for' : confirm.action === 'approve' ? 'Approve' : 'Change'} ${confirm.student.display_name} to Form ${confirm.form}?`}</p>
        {confirm.action === 'change' && <p className="mt-2 text-sm font-semibold text-amber-700">This week's leaderboard group stays on the previous Form. The change takes effect next Malaysia Monday.</p>}
        <div className="mt-6 flex gap-3"><button type="button" disabled={Boolean(busy)} onClick={() => setConfirm(null)} className="min-h-12 flex-1 rounded-xl border-2 border-slate-200 font-bold">Cancel</button><button type="button" disabled={Boolean(busy)} onClick={apply} className="min-h-12 flex-1 rounded-xl bg-indigo-600 font-black text-white disabled:opacity-50">{busy ? 'Saving…' : 'Confirm'}</button></div>
      </div>
    </div>}
  </div>;
}
