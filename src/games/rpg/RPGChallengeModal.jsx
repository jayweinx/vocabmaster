import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Volume2, XCircle } from 'lucide-react';
import SentenceBuilderQuestion from '../../components/SentenceBuilderQuestion';
import { getSentenceBuilderMeaningLines } from '../../quiz/sentenceBuilderHelpers';
import { correctAnswerText } from './rpgHelpers';
import RPGSprite from './RPGSprite';
import { optionCorrectForWord } from '../../services/verifiedChallengeHelpers';
import { questCharacter } from './questCharacters';
import { answerShortcutIndex, focusDialog, handleRpgDialogKeyDown, moveRpgAnswerFocus } from './rpgKeyboard';

const shuffle = (items) => [...items].sort(() => Math.random() - 0.5);

export default function RPGChallengeModal({ challenge, words, onDone, onListen, verifiedChallenge, challengeLoading, learningEnabled, onFeedback, theme }) {
  const [selected, setSelected] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [matches, setMatches] = useState({});
  const [finished, setFinished] = useState(false);
  const timerRef = useRef(null);
  const dialogRef = useRef(null);
  const finishedRef = useRef(false);
  const target = challenge.word;
  const lines = getSentenceBuilderMeaningLines(target);
  const presentation = questCharacter(challenge,theme);
  const options = useMemo(() => shuffle([target, ...shuffle(words.filter((word) => word.id !== target.id)).slice(0, 3)]), [target, words]);
  const matchMeanings = useMemo(() => shuffle(challenge.pairs || words.slice(0, 3)), [challenge.id, challenge.attempt, challenge.pairs, words]);
  const pairWords = challenge.pairs || words.slice(0, 3);
  const shownOptions = verifiedChallenge?.options || options;
  const shownMatchMeanings = verifiedChallenge?.options || matchMeanings;
  const shownLines = verifiedChallenge?.prompt ? getSentenceBuilderMeaningLines(verifiedChallenge.prompt) : lines;

  useEffect(() => {
    focusDialog(dialogRef.current, challengeLoading ? null : '[data-rpg-answer], select, [data-sentence-bank-tile]');
  }, [challengeLoading]);

  useEffect(() => {
    const audioTimer = challenge.mode === 'AUDIO_TO_MEANING' ? setTimeout(() => onListen(target.word), 250) : null;
    return () => {
      if (audioTimer) clearTimeout(audioTimer);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [challenge.mode, onListen, target.word]);

  const finish = (correct, answerDetails, actualAnswer) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    focusDialog(dialogRef.current);
    setFinished(true);
    setFeedback(correct);
    onFeedback?.(correct);
    timerRef.current = setTimeout(() => onDone(correct, answerDetails, actualAnswer), correct ? 1100 : 1900);
  };
  const optionText = (word) => challenge.mode === 'MEANING_TO_WORD' ? word.word : [word.meaning, word.mandarin].filter(Boolean).join(' · ');
  const optionIsCorrect = (option) => verifiedChallenge
    ? optionCorrectForWord(option, target, verifiedChallenge.question_type)
    : option.id === target.id;

  const multipleChoice = challenge.mode !== 'MATCH' && challenge.mode !== 'SENTENCE_BUILDER';
  const onDialogKeyDown = event => {
    if (handleRpgDialogKeyDown(event, dialogRef.current) || challengeLoading || finishedRef.current || !multipleChoice) return;
    if (moveRpgAnswerFocus(event, dialogRef.current)) return;
    const index = answerShortcutIndex(event, shownOptions.length);
    if (index < 0) return;
    const button = dialogRef.current?.querySelectorAll('[data-rpg-answer]')[index];
    if (button && !button.disabled) { event.preventDefault(); button.click(); }
  };

  return <div ref={dialogRef} tabIndex={-1} onKeyDown={onDialogKeyDown} role="dialog" aria-modal="true" aria-label={presentation.type} className="absolute inset-0 z-50 flex items-end justify-center overflow-hidden bg-slate-950/70 p-3 backdrop-blur-sm sm:items-center sm:p-5">
    <div className="max-h-[92%] w-full max-w-3xl overflow-y-auto rounded-[1.75rem] border-4 border-amber-200 bg-amber-50 p-4 shadow-2xl sm:p-7">
      <header className="flex items-center gap-3 border-b border-amber-200 pb-4">
        <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl border-2 border-amber-200 bg-white shadow-inner">
          <RPGSprite name={presentation.sprite} size={76} label={presentation.title} />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-indigo-600">{presentation.type}</p>
          <h2 className="mt-1 truncate text-xl font-black text-slate-900 sm:text-2xl">{presentation.title}</h2>
          <p className="mt-1 text-xs font-semibold text-slate-500">Answer to continue your adventure.</p>
          <p className="mt-1 hidden text-xs text-slate-500 sm:block">{challenge.mode === 'MATCH' || challenge.mode === 'SENTENCE_BUILDER' ? 'Tab to choose · Enter to activate' : '↑ ↓ ← → to move · Enter / Space to confirm · 1–4 shortcuts'}</p>
        </div>
      </header>

      {learningEnabled && <p role="status" className="mt-3 text-center text-xs font-bold text-indigo-600">{challengeLoading ? 'Preparing verified XP…' : verifiedChallenge ? 'Verified XP challenge' : 'Practice only · verified XP unavailable'}</p>}

      <div className="mt-5">
        {challengeLoading ? <p className="rounded-xl bg-indigo-50 p-6 text-center font-bold text-indigo-600">Preparing question…</p> : challenge.mode === 'SENTENCE_BUILDER' ? <SentenceBuilderQuestion word={target} feedback={feedback} onListen={() => onListen(target.word)} onCheck={(correct, text) => finish(correct, null, text)} challengeTiles={verifiedChallenge?.options} keyboardNavigation /> : <>
          {challenge.mode === 'AUDIO_TO_MEANING' ? <div className="text-center">
            <p className="text-sm font-bold text-slate-600">Listen carefully, then choose the meaning.</p>
            <button type="button" onClick={() => onListen(target.word)} aria-label="Play vocabulary audio" className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3 font-black text-white shadow-lg hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300">
              <Volume2 size={24} aria-hidden="true" /> Listen again
            </button>
          </div> : challenge.mode === 'MEANING_TO_WORD' ? <div className="rounded-2xl border border-indigo-100 bg-white p-4 text-center shadow-sm">
            {shownLines.map((line) => <p key={line.label} className="break-words text-lg font-bold leading-relaxed text-slate-700">{line.value}</p>)}
          </div> : <div className="rounded-2xl border border-indigo-100 bg-white p-4 text-center shadow-sm">
            <p className="break-words text-2xl font-black text-slate-900 sm:text-4xl">{verifiedChallenge?.prompt?.word ?? target.word}</p>
          </div>}

          {challenge.mode === 'MATCH' ? <div className="mt-5 space-y-3">
            {pairWords.map((word) => <label key={word.id} className="flex flex-col gap-2 rounded-2xl border border-indigo-100 bg-white p-3 font-bold text-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <span className="break-words">{word.word}</span>
              <select disabled={finished} value={matches[word.id] || ''} onChange={(event) => setMatches((current) => ({ ...current, [word.id]: event.target.value }))} className="min-h-11 min-w-0 rounded-xl border-2 border-indigo-100 bg-white px-3 py-2 focus:border-indigo-500 focus:outline-none sm:max-w-sm">
                <option value="">Choose meaning</option>
                {shownMatchMeanings.map((meaning) => <option key={meaning.token || meaning.id} value={meaning.token || meaning.id}>{meaning.meaning} {meaning.mandarin && `· ${meaning.mandarin}`}</option>)}
              </select>
            </label>)}
            <button type="button" disabled={finished || Object.keys(matches).length !== pairWords.length} onClick={() => { const details = pairWords.map(word => { const option = shownMatchMeanings.find(item => (item.token || item.id) === matches[word.id]); return { wordId: word.id, correct: verifiedChallenge ? optionCorrectForWord(option, word, 'WORD_TO_MEANING') : matches[word.id] === word.id }; }); finish(details.every(item => item.correct), details, matches); }} className="min-h-12 w-full rounded-2xl bg-indigo-600 p-3 font-black text-white shadow-lg hover:bg-indigo-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300 disabled:cursor-not-allowed disabled:opacity-40">Check matches</button>
          </div> : <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {shownOptions.map((word, index) => {
              const token = word.token || word.id;
              const chosen = selected === token;
              const answerClass = chosen ? (optionIsCorrect(word) ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-rose-400 bg-rose-50 text-rose-900') : 'border-indigo-100 bg-white text-slate-800 hover:border-indigo-400';
              return <button key={token} data-rpg-answer type="button" disabled={Boolean(selected) || feedback !== null} onClick={() => { setSelected(token); finish(optionIsCorrect(word), null, token); }} className={`min-h-14 break-words rounded-2xl border-2 p-3 font-bold leading-snug shadow-sm focus:outline-none focus-visible:border-indigo-600 focus-visible:bg-indigo-50 focus-visible:ring-4 focus-visible:ring-indigo-400 disabled:cursor-default ${answerClass}`}><kbd className="mr-2 hidden rounded bg-indigo-100 px-1.5 py-0.5 text-xs text-indigo-700 sm:inline">{index + 1}</kbd>{optionText(word)}</button>;
            })}
          </div>}

          {feedback !== null && <div role="status" className={`mt-5 flex items-start gap-3 rounded-2xl border p-4 ${feedback ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
            {feedback ? <CheckCircle2 size={24} className="shrink-0" aria-hidden="true" /> : <XCircle size={24} className="shrink-0" aria-hidden="true" />}
            <div>
              <p className="font-black">{feedback ? 'Correct! Reward earned.' : 'Not quite.'}</p>
              {!feedback && <p className="mt-1 whitespace-pre-line break-words text-sm"><span className="font-bold">Correct answer:</span> {correctAnswerText(challenge.mode, target, pairWords)}</p>}
            </div>
          </div>}
        </>}
      </div>
    </div>
  </div>;
}

