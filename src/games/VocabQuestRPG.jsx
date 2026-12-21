import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { isSentenceBuilderEligible } from '../quiz/sentenceBuilderHelpers';
import RPGChallengeModal from './rpg/RPGChallengeModal';
import { RPGHud, RPGInteractionButton, RPGNotice } from './rpg/RPGHud';
import RPGMap from './rpg/RPGMap';
import RPGMapSelector from './rpg/RPGMapSelector';
import RPGResultScreen from './rpg/RPGResultScreen';
import { LearningXpToast } from '../components/LearningXpBadge';
import useLearningXp from '../hooks/useLearningXp';
import { challengeMatchesWord } from '../services/verifiedChallengeHelpers';
import VirtualJoystick from './rpg/VirtualJoystick';
import { advanceRunDistance, facingForMovement, runFrameForDistance } from './rpg/runAnimation';
import { FOREST_STAGES, forestCanInteract, forestEncounters, forestStage, moveForestPlayer } from './rpg/forestQuest';
import ForestQuestHud from './rpg/ForestQuestHud';
import {
  cameraFor,
  createRpgResult,
  isBossUnlocked,
  isUsableRpgWord,
  movePlayer,
  nextRpgStats,
  rpgQuestionMode,
  selectDistinctMeaningWords,
  shouldOfferRetry,
} from './rpg/rpgHelpers';
import {
  getRpgMapTheme,
  persistRpgMapTheme,
  readRpgMapTheme,
} from './rpg/mapThemes';

const VOCAB_QUEST_RANDOM_SELECTION = {
  counts: [10, 15, 20],
  isEligible: isUsableRpgWord,
};

const INITIAL_STATS = {
  score: 0,
  coins: 0,
  hearts: 3,
  correct: 0,
  wrong: 0,
  recovered: 0,
  combo: 0,
  bestCombo: 0,
  encounters: 0,
};

const play = (text) => {
  if (!window.speechSynthesis || !text) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  window.speechSynthesis.speak(utterance);
};

export default function VocabQuestRPG({
  words,
  folders,
  username,
  playerId,
  setIsDirty,
  onBackToGames,
  CategorySelectionScreen,
  WordSelectionScreen,
}) {
  const [phase, setPhase] = useState('category');
  const [folderIds, setFolderIds] = useState([]);
  const [selectedWords, setSelectedWords] = useState([]);
  const [error, setError] = useState('');
  const [mapThemeId, setMapThemeId] = useState(() => readRpgMapTheme(typeof window === 'undefined' ? null : window.localStorage).id);
  const [player, setPlayer] = useState({ x: 500, y: 560 });
  const [moving, setMoving] = useState(false);
  const [runFrame, setRunFrame] = useState(0);
  const [facing, setFacing] = useState('down');
  const [input, setInput] = useState({ x: 0, y: 0 });
  const [viewport, setViewport] = useState({ width: 800, height: 560 });
  const [encounters, setEncounters] = useState([]);
  const [challenge, setChallenge] = useState(null);
  const [stats, setStats] = useState(INITIAL_STATS);
  const [finalStats, setFinalStats] = useState(null);
  const [startedAt, setStartedAt] = useState(Date.now());
  const [notice, setNotice] = useState(null);
  const areaRef = useRef(null);
  const positionRef = useRef(player);
  const runDistanceRef = useRef(0);
  const keys = useRef(new Set());
  const interactRef = useRef(() => {});
  const answeredChallenge = useRef(null);
  const { sessionXp, feedback: xpFeedback, prepareChallenge, recordAnswer, resetSessionXp } = useLearningXp(playerId, 'rpg');
  const [verifiedState, setVerifiedState] = useState({ localChallenge: null, loading: true, challenge: null });
  const challengeReady = verifiedState.localChallenge === challenge && !verifiedState.loading;
  const verifiedQuestion = challengeReady ? verifiedState.challenge : null;
  const challengeLoading = Boolean(challenge && !challengeReady);

  useEffect(() => {
    if (phase !== 'playing' || !challenge) return undefined;
    let active = true;
    setVerifiedState({ localChallenge: challenge, loading: true, challenge: null });
    const pairIds = challenge.mode === 'MATCH' ? challenge.pairs?.map(item => item.id) : null;
    void prepareChallenge(challenge.word.id, challenge.mode, pairIds).then(prepared => {
      if (!active) return;
      setVerifiedState({ localChallenge: challenge, loading: false,
        challenge: challengeMatchesWord(prepared, challenge.word, challenge.pairs) ? prepared : null });
    });
    return () => { active = false; };
  }, [phase, challenge, prepareChallenge]);

  const mapTheme = getRpgMapTheme(mapThemeId);
  const normal = encounters.filter((item) => !item.special);
  const specials = encounters.filter((item) => item.special);
  const clearedCount = normal.filter((item) => item.cleared).length;
  const isForest = mapTheme.id === 'forest';
  const stage = isForest ? forestStage(encounters) : 0;
  const bossUnlocked = isForest ? stage === 3 : isBossUnlocked({
    normalCleared: clearedCount,
    normalTotal: normal.length,
    specialsCleared: specials.filter((item) => item.cleared).length,
    specialsTotal: specials.length,
  });
  const usable = (items) => items.filter(isUsableRpgWord);

  useEffect(() => {
    if (setIsDirty) setIsDirty(phase === 'playing');
  }, [phase, setIsDirty]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(null), 2200);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const resize = () => {
      const bounds = areaRef.current?.getBoundingClientRect();
      if (bounds) setViewport({ width: bounds.width, height: bounds.height });
    };
    resize();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (areaRef.current) observer?.observe(areaRef.current);
    window.addEventListener('resize', resize);
    return () => { observer?.disconnect(); window.removeEventListener('resize', resize); };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'result' || !finalStats) return;
    try {
      localStorage.setItem('evm_rpg_best_score', String(Math.max(Number(localStorage.getItem('evm_rpg_best_score') || 0), finalStats.score)));
    } catch {
      // Results still display if browser storage is unavailable.
    }
  }, [phase, finalStats]);

  useEffect(() => {
    if (phase !== 'playing' || challenge) return undefined;
    const update = () => {
      const held = keys.current;
      setInput({
        x: (held.has('ArrowRight') || held.has('d') ? 1 : 0) - (held.has('ArrowLeft') || held.has('a') ? 1 : 0),
        y: (held.has('ArrowDown') || held.has('s') ? 1 : 0) - (held.has('ArrowUp') || held.has('w') ? 1 : 0),
      });
    };
    const stop = () => {
      keys.current.clear();
      setInput({ x: 0, y: 0 });
    };
    const down = (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(key)) {
        event.preventDefault();
        keys.current.add(key);
        update();
      }
      if (key === ' ' || key === 'e') {
        event.preventDefault();
        interactRef.current();
      }
    };
    const up = (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      keys.current.delete(key);
      update();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', stop);
    return () => {
      stop();
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', stop);
    };
  }, [phase, challenge]);

  useEffect(() => {
    if (phase !== 'playing' || challenge || (!input.x && !input.y)) {
      setMoving(false);
      setRunFrame(0);
      runDistanceRef.current = 0;
      return undefined;
    }
    let frame;
    let last = performance.now();
    const loop = (now) => {
      const step = Math.min(2.5, (now - last) / 16) * (isForest ? 5.2 : 4);
      last = now;
      const obstacles = bossUnlocked ? mapTheme.obstacles : [...mapTheme.obstacles, mapTheme.bossArea.gate];
      const position = positionRef.current;
      const next = isForest ? moveForestPlayer(position, input, step, stage) : movePlayer(position, input, step, obstacles, mapTheme.world);
      const dx = next.x - position.x;
      const dy = next.y - position.y;
      const changed = dx !== 0 || dy !== 0;
      if (changed) {
        positionRef.current = next;
        setPlayer(next);
        runDistanceRef.current = advanceRunDistance(runDistanceRef.current, position, next);
        setRunFrame(runFrameForDistance(runDistanceRef.current));
        setFacing(previous => facingForMovement(dx, dy, previous));
      } else {
        setFacing(previous => facingForMovement(input.x, input.y, previous));
      }
      setMoving(changed);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [phase, challenge, input, bossUnlocked, mapTheme, isForest, stage]);

  const begin = (items) => {
    const selected = usable(items);
    if (selected.length < 3) {
      setError('Select at least 3 vocabulary items to start Vocab Quest.');
      return;
    }
    if (selected.length > 20) {
      setError('Choose up to 20 vocabulary items for Vocab Quest.');
      return;
    }
    setSelectedWords(selected);
    setError('');
    setPhase('map');
  };

  const chooseMap = (id) => {
    const theme = persistRpgMapTheme(id, typeof window === 'undefined' ? null : window.localStorage);
    setMapThemeId(theme.id);
  };

  const startAdventure = (id = mapThemeId, items = selectedWords) => {
    resetSessionXp();
    setVerifiedState({ localChallenge: null, loading: true, challenge: null });
    answeredChallenge.current = null;
    const theme = persistRpgMapTheme(id, typeof window === 'undefined' ? null : window.localStorage);
    const selected = usable(items);
    const levelNormals = theme.id === 'forest' ? forestEncounters(selected, rpgQuestionMode) : selected.slice(0, Math.min(12, selected.length)).map((word, index) => ({
      id: `npc-${index}`,
      word,
      ...theme.npcZones[index],
      special: false,
      cleared: false,
      retry: null,
      mode: rpgQuestionMode(word, index),
    }));
    const phrase = selected.find(isSentenceBuilderEligible);
    const chestPairs = selectDistinctMeaningWords(selected);
    const chest = chestPairs.length === 3 ? [{
      id: 'chest',
      word: chestPairs[0],
      pairs: chestPairs,
      ...theme.specialZones.chest,
      stage: 0,
      special: true,
      cleared: false,
      mode: 'MATCH',
    }] : [];
    const phraseChallenge = phrase ? [{
      id: 'phrase',
      word: phrase,
      ...theme.specialZones.phrase,
      stage: theme.id === 'forest' ? 1 : 0,
      special: true,
      cleared: false,
      mode: 'SENTENCE_BUILDER',
    }] : [];

    setMapThemeId(theme.id);
    setSelectedWords(selected);
    setEncounters([...levelNormals, ...phraseChallenge, ...chest]);
    positionRef.current = { ...theme.spawn };
    setPlayer(positionRef.current);
    setMoving(false);
    setRunFrame(0);
    runDistanceRef.current = 0;
    keys.current.clear();
    setFacing('up');
    setInput({ x: 0, y: 0 });
    setStats(INITIAL_STATS);
    setFinalStats(null);
    setNotice(null);
    setStartedAt(Date.now());
    setError('');
    setPhase('playing');
  };

  const availableEncounters = useMemo(() => encounters.filter(item =>
    !item.cleared && (!isForest || item.stage === stage || (item.special && item.stage <= stage))
    && (!item.retry || shouldOfferRetry(item.retry, stats.encounters))
  ), [encounters, isForest, stage, stats.encounters]);
  const nearest = useMemo(() => availableEncounters
    .map(item => ({ item, distance: Math.hypot(item.x - player.x, item.y - player.y) }))
    .filter(item => item.distance < (isForest ? 58 : 78) && (!isForest || forestCanInteract(player, item.item, stage)))
    .sort((a,b) => a.distance - b.distance)[0]?.item, [availableEncounters, player, isForest, stage]);
  const target = useMemo(() => availableEncounters
    .filter(item => !item.special)
    .sort((a,b) => Math.hypot(a.x-player.x,a.y-player.y) - Math.hypot(b.x-player.x,b.y-player.y))[0],
    [availableEncounters, player]);
  const bossNear = bossUnlocked && Math.hypot(player.x - mapTheme.bossArea.boss.x, player.y - mapTheme.bossArea.boss.y) < (isForest ? 63 : 110) && (!isForest || forestCanInteract(player, mapTheme.bossArea.boss, stage));

  const interact = useCallback(() => {
    if (challenge) return;
    if (nearest) setChallenge(nearest);
    else if (bossNear) setChallenge({
      id: 'boss',
      word: encounters.find((item) => item.retry)?.word || selectedWords[0],
      boss: true,
      bossIndex: 0,
      mode: 'WORD_TO_MEANING',
    });
  }, [challenge, nearest, bossNear, encounters, selectedWords]);
  interactRef.current = interact;

  const onChallengeDone = (correct, answerDetails, actualAnswer) => {
    const current = challenge;
    if (!current || challengeLoading || answeredChallenge.current === current) return;
    answeredChallenge.current = current;
    if (verifiedQuestion) void recordAnswer(verifiedQuestion, actualAnswer);
    const scored = nextRpgStats(stats, {
      correct,
      recovered: Boolean(current.retry),
      special: current.special,
      boss: current.boss,
    });
    // In the forest, practice mistakes reset combos but do not end the
    // adventure. Three hearts remain meaningful in the final guardian fight.
    const nextStats = isForest && !current.boss ? { ...scored, hearts: stats.hearts } : scored;
    setStats(nextStats);

    if (current.boss) {
      if (!correct) {
        if (nextStats.hearts === 0) {
          setFinalStats(nextStats);
          setChallenge(null);
          setPhase('gameover');
        } else {
          setChallenge({ ...current, attempt: (current.attempt || 0) + 1 });
        }
        return;
      }
      if (current.bossIndex < 2) {
        const nextWord = selectedWords[(current.bossIndex + 1) % selectedWords.length];
        setChallenge({
          ...current,
          word: nextWord,
          bossIndex: current.bossIndex + 1,
          mode: rpgQuestionMode(nextWord, current.bossIndex + 1),
          attempt: 0,
        });
        return;
      }
      setFinalStats(nextStats);
      setChallenge(null);
      setPhase('result');
      return;
    }

    const recovered = Boolean(current.retry);
    const updated = encounters.map(item => item.id !== current.id ? item
      : correct ? { ...item, cleared: true, retry: null }
      : { ...item, retry: { availableAfter: isForest ? nextStats.encounters : stats.encounters + 3 } });
    const newStage = isForest ? forestStage(updated) : 0;
    const becomesUnlocked = !bossUnlocked && (isForest ? newStage === 3 : isBossUnlocked({
      normalCleared: updated.filter(item => !item.special && item.cleared).length,
      normalTotal: normal.length,
      specialsCleared: updated.filter(item => item.special && item.cleared).length,
      specialsTotal: specials.length,
    }));
    setEncounters(updated);
    setChallenge(null);

    if (!correct && nextStats.hearts === 0) {
      setFinalStats(nextStats);
      setPhase('gameover');
      return;
    }
    if (!correct) setNotice({ tone: 'wrong', message: isForest ? 'Not quite — try again when ready.' : 'Not quite — try another challenge.' });
    else if (isForest && newStage > stage) setNotice({ tone: 'success', message: FOREST_STAGES[stage].crystal + ' collected! ' + FOREST_STAGES[stage].next + ' unlocked.' });
    else if (recovered) setNotice({ tone: 'success', message: 'Recovered! +60 score' });
    else if (becomesUnlocked) setNotice({ tone: 'success', message: 'BOSS UNLOCKED!' });
    else setNotice({ tone: 'success', message: `Correct! +${nextStats.score - stats.score} score · +${nextStats.coins - stats.coins} coins` });
  };

  if (phase === 'category') return <div className="min-h-full">
    <div className="p-4">
      <button type="button" onClick={onBackToGames} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-bold text-indigo-600 hover:bg-indigo-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300">
        <ArrowLeft size={18} aria-hidden="true" /> Back to Games
      </button>
    </div>
    <CategorySelectionScreen words={words} folders={folders} title="Vocab Quest: Category" onSelect={(ids) => { setFolderIds(ids); setPhase('setup'); }} />
  </div>;

  if (phase === 'setup') return <div className="min-h-full">
    <div className="p-4">
      <button type="button" onClick={onBackToGames} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-bold text-indigo-600 hover:bg-indigo-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300">
        <ArrowLeft size={18} aria-hidden="true" /> Back to Games
      </button>
      {error && <p className="mt-3 rounded-xl bg-red-50 p-3 font-bold text-red-600">{error}</p>}
    </div>
    <WordSelectionScreen
      words={words}
      folders={folders}
      selectedFolderIds={folderIds}
      title="Choose 10–20 words for Vocab Quest"
      randomSelection={VOCAB_QUEST_RANDOM_SELECTION}
      onBack={() => setPhase('category')}
      onStart={begin}
    />
  </div>;

  if (phase === 'map') return <RPGMapSelector
    selectedId={mapThemeId}
    onSelect={chooseMap}
    onStart={() => startAdventure()}
    onBack={() => setPhase('setup')}
  />;

  if (phase === 'result' || phase === 'gameover') {
    const result = createRpgResult({
      username,
      folderId: folderIds[0],
      selectedWords,
      stats: finalStats || stats,
      startedAt,
    });
    return <><LearningXpToast feedback={xpFeedback} /><RPGResultScreen
      phase={phase}
      result={result}
      sessionXp={sessionXp}
      learningEnabled={Boolean(playerId)}
      mapName={mapTheme.name}
      onPlayAgain={() => startAdventure(mapTheme.id, selectedWords)}
      onChangeWords={() => setPhase('setup')}
      onBack={onBackToGames}
    /></>;
  }

  const camera = cameraFor(player, viewport, mapTheme.world);
  return <div ref={areaRef} className={isForest ? "fixed inset-0 z-[90] h-[100dvh] w-full overflow-hidden bg-emerald-900" : "relative h-full min-h-[520px] w-full max-w-full touch-none overflow-hidden bg-emerald-900"}>
    <LearningXpToast feedback={xpFeedback} />
    <RPGMap
      mapTheme={mapTheme}
      camera={camera}
      player={player}
      facing={facing}
      encounters={isForest ? encounters.filter(item => item.stage === stage || item.cleared || (item.special && item.stage <= stage)) : encounters}
      bossUnlocked={bossUnlocked}
      stage={stage}
      target={target}
      moving={moving && !challenge && Boolean(input.x || input.y)}
      runFrame={runFrame}
      onEncounter={id => { if (nearest?.id === id && !challenge) interact(); }}
    />
    <RPGHud
      mapName={mapTheme.name}
      stats={stats}
      cleared={clearedCount}
      total={normal.length}
      bossUnlocked={bossUnlocked}
      hideQuest={isForest}
      onExit={isForest ? () => {
        if (!window.confirm('Leave this adventure? Your current quest progress will be lost. Vocabulary XP already earned is kept.')) return;
        setChallenge(null); setInput({ x: 0, y: 0 }); setPhase('map');
      } : undefined}
    />
    {isForest && <ForestQuestHud stage={stage} encounters={encounters} player={player} target={target || (bossUnlocked ? mapTheme.bossArea.boss : null)} mapTheme={mapTheme} />}
    {nearest && <RPGInteractionButton kind={nearest.special ? 'challenge' : 'talk'} onClick={interact} />}
    {bossNear && !nearest && <RPGInteractionButton kind="boss" onClick={interact} />}
    <VirtualJoystick onInput={challenge ? () => {} : setInput} />
    <RPGNotice notice={notice} />
    {challenge && <RPGChallengeModal
      key={`${challenge.id}-${challenge.bossIndex || 0}-${challenge.attempt || 0}`}
      challenge={challenge}
      words={selectedWords}
      onDone={onChallengeDone}
      onListen={play}
      verifiedChallenge={verifiedQuestion} challengeLoading={challengeLoading} learningEnabled={Boolean(playerId)}
    />}
  </div>;
}

