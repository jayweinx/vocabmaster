import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { isSentenceBuilderEligible } from '../quiz/sentenceBuilderHelpers';
import RPGChallengeModal from './rpg/RPGChallengeModal';
import { RPGHud, RPGInteractionButton, RPGNotice, RPGSoundButton } from './rpg/RPGHud';
import RPGDialogueModal from './rpg/RPGDialogueModal';
import { createQuestAudio, isFootfall, persistQuestSound, readQuestSound } from './rpg/questAudio';
import { questCharacter } from './rpg/questCharacters';
import RPGMap from './rpg/RPGMap';
import RPGMapSelector from './rpg/RPGMapSelector';
import RPGResultScreen from './rpg/RPGResultScreen';
import RPGAdventureLeague from './rpg/RPGAdventureLeague';
import useRpgAdventureLeague from '../hooks/useRpgAdventureLeague';
import { LearningXpToast } from '../components/LearningXpBadge';
import useLearningXp from '../hooks/useLearningXp';
import { challengeMatchesWord } from '../services/verifiedChallengeHelpers';
import VirtualJoystick from './rpg/VirtualJoystick';
import { isActivationKey, isNativeActivationTarget, isTextEntry } from './rpg/rpgKeyboard';
import { advanceRunDistance, facingForMovement, runFrameForDistance } from './rpg/runAnimation';
import { questEncounters, questStage } from './rpg/questTerrain';
import ForestQuestHud from './rpg/ForestQuestHud';
import {
  cameraFor,
  createRpgResult,
  isUsableRpgWord,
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
  const [dailyAdventure,setDailyAdventure]=useState(false);
  const league=useRpgAdventureLeague(playerId,phase);
  const bossBadgeKey=playerId?'evm_rpg_boss_slayer_'+playerId:null;
  const [bossSlayer,setBossSlayer]=useState(false);
  useEffect(()=>{try{setBossSlayer(Boolean(bossBadgeKey&&localStorage.getItem(bossBadgeKey)));}catch{setBossSlayer(false);}},[bossBadgeKey]);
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
  const [dialogue, setDialogue] = useState(null);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [pinnedTargetId, setPinnedTargetId] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(() => readQuestSound(typeof window === 'undefined' ? null : window.localStorage));
  const [stats, setStats] = useState(INITIAL_STATS);
  const [finalStats, setFinalStats] = useState(null);
  const [startedAt, setStartedAt] = useState(Date.now());
  const [notice, setNotice] = useState(null);
  const areaRef = useRef(null);
  const positionRef = useRef(player);
  const runDistanceRef = useRef(0);
  const audioRef = useRef(null);
  if (!audioRef.current) audioRef.current = createQuestAudio(soundEnabled);
  const nearSoundRef = useRef({id:null, time:-Infinity});
  const speechRef = useRef({ token:0, timer:null });
  const keys = useRef(new Set());
  const interactRef = useRef(() => {});
  const answeredChallenge = useRef(null);
  const { sessionXp, feedback: xpFeedback, prepareChallenge, recordAnswer, resetSessionXp } = useLearningXp(playerId, 'rpg');
  const [verifiedState, setVerifiedState] = useState({ localChallenge: null, loading: true, challenge: null });
  const challengeReady = verifiedState.localChallenge === challenge && !verifiedState.loading;
  const verifiedQuestion = challengeReady ? verifiedState.challenge : null;
  const challengeLoading = Boolean(challenge && !challengeReady);
  const paused = Boolean(challenge || dialogue || mapExpanded);
  const stopSpeech = useCallback(() => {
    speechRef.current.token += 1;
    clearTimeout(speechRef.current.timer);
    if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
    audioRef.current.setSpeaking(false);
  }, []);
  const listen = useCallback(text => {
    if (!window.speechSynthesis || !text || !window.SpeechSynthesisUtterance) return;
    stopSpeech();
    const token = speechRef.current.token;
    const finish = () => {
      if (speechRef.current.token !== token) return;
      clearTimeout(speechRef.current.timer);
      audioRef.current.setSpeaking(false);
    };
    audioRef.current.setSpeaking(true);
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.onend = finish;
      utterance.onerror = finish;
      speechRef.current.timer=setTimeout(finish,Math.max(5000,text.length*130));
      window.speechSynthesis.speak(utterance);
    } catch { finish(); }
  }, [stopSpeech]);
  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    persistQuestSound(window.localStorage,next);
    audioRef.current.setEnabled(next);
  };
  useEffect(() => {
    const visibility = () => audioRef.current.setHidden(document.hidden);
    document.addEventListener('visibilitychange', visibility);
    visibility();
    return () => { document.removeEventListener('visibilitychange',visibility); stopSpeech(); audioRef.current.dispose(); };
  }, [stopSpeech]);
  useEffect(() => {
    if (phase === 'playing') return undefined;
    if (phase === 'result' || phase === 'gameover') {
      const timer = setTimeout(()=>audioRef.current.stop(),900);
      return ()=>clearTimeout(timer);
    }
    audioRef.current.stop();
  }, [phase]);
  useEffect(() => { audioRef.current.setQuiet(paused); }, [paused]);
  const expandMap = useCallback(value => {
    if (value) { keys.current.clear(); setInput({x:0,y:0}); setMoving(false); }
    setMapExpanded(value);
  }, []);
  const trackTarget = useCallback(id => {
    setPinnedTargetId(id);
    expandMap(false);
    audioRef.current.play('talk');
  }, [expandMap]);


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
  const clearedCount = normal.filter((item) => item.cleared).length;
  const quest = mapTheme.quest;
  const stage = questStage(encounters);
  const bossUnlocked = stage === 3;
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
    if (phase === 'playing' && !paused) areaRef.current?.focus({ preventScroll: true });
  }, [phase, paused]);

  useEffect(() => {
    if (phase !== 'playing' || paused) return undefined;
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
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isTextEntry(event.target)) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(key)) {
        event.preventDefault();
        audioRef.current.unlock();
        if (document.activeElement !== areaRef.current) areaRef.current?.focus({ preventScroll: true });
        keys.current.add(key);
        update();
      }
      if (key === 'e' || (isActivationKey(key) && !isNativeActivationTarget(event.target))) {
        event.preventDefault();
        if (!event.repeat) interactRef.current();
      }
      if (key === 'm' && !event.repeat) {
        event.preventDefault();
        expandMap(true);
      }
    };
    const up = (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (keys.current.delete(key)) update();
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
  }, [phase, paused, expandMap]);

  useEffect(() => {
    if (phase !== 'playing' || paused || (!input.x && !input.y)) {
      setMoving(false);
      setRunFrame(0);
      runDistanceRef.current = 0;
      return undefined;
    }
    let frame;
    let last = performance.now();
    const loop = (now) => {
      const step = Math.min(2.5, (now - last) / 16) * 5.2;
      last = now;
      const position = positionRef.current;
      const next = quest.terrain.move(position,input,step,stage);
      const dx = next.x - position.x;
      const dy = next.y - position.y;
      const changed = dx !== 0 || dy !== 0;
      if (changed) {
        positionRef.current = next;
        setPlayer(next);
        const priorFrame = runFrameForDistance(runDistanceRef.current);
        runDistanceRef.current = advanceRunDistance(runDistanceRef.current, position, next);
        const nextFrame = runFrameForDistance(runDistanceRef.current);
        setRunFrame(nextFrame);
        if (isFootfall(priorFrame,nextFrame)) audioRef.current.step();
        setFacing(previous => facingForMovement(dx, dy, previous));
      } else {
        setFacing(previous => facingForMovement(input.x, input.y, previous));
      }
      setMoving(changed);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [phase, paused, input, quest, stage]);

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
    setDailyAdventure(false);
    setSelectedWords(selected);
    setError('');
    setPhase('map');
  };

  const beginDailyAdventure=async()=>{
    const fresh=await league.refresh();
    if(fresh?.status!=='ready')return;
    const selected=fresh.tasks.map(t=>({id:t.word_id,word:t.word,meaning:t.meaning||'',mandarin:t.mandarin||''}));
    if(selected.length<3||selected.some(w=>!isUsableRpgWord(w))){
      setError('Some assigned words are unavailable. Please try again later.');return;
    }
    setDailyAdventure(true);setFolderIds([]);setSelectedWords(selected);setError('');setPhase('map');
  };

  const chooseMap = (id) => {
    const theme = persistRpgMapTheme(id, typeof window === 'undefined' ? null : window.localStorage);
    setMapThemeId(theme.id);
  };

  const startAdventure = (id = mapThemeId, items = selectedWords) => {
    stopSpeech();
    audioRef.current.start();
    setDialogue(null);
    setChallenge(null);
    setMapExpanded(false);
    setPinnedTargetId(null);
    nearSoundRef.current = {id:null,time:-Infinity};
    resetSessionXp();
    setVerifiedState({ localChallenge: null, loading: true, challenge: null });
    answeredChallenge.current = null;
    const theme = persistRpgMapTheme(id, typeof window === 'undefined' ? null : window.localStorage);
    const selected = usable(items);
    const levelNormals = questEncounters(selected, rpgQuestionMode, theme.quest.stages);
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
      stage: 1,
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
    !item.cleared && (item.stage === stage || (item.special && item.stage <= stage))
    && (!item.retry || shouldOfferRetry(item.retry, stats.encounters))
  ), [encounters, stage, stats.encounters]);
  const nearest = useMemo(() => availableEncounters
    .map(item => ({ item, distance: Math.hypot(item.x - player.x, item.y - player.y) }))
    .filter(item => item.distance < 58 && quest.terrain.canInteract(player, item.item, stage))
    .sort((a,b) => a.distance - b.distance)[0]?.item, [availableEncounters, player, quest, stage]);
  const bossTarget = useMemo(() => ({id:'boss', ...mapTheme.bossArea.boss}), [mapTheme]);
  const target = useMemo(() => {
    const pinned=availableEncounters.find(item=>item.id===pinnedTargetId);
    if(pinned)return pinned;
    if(bossUnlocked && pinnedTargetId==='boss')return bossTarget;
    return [...availableEncounters].filter(item=>!item.special)
      .sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0]
      || (bossUnlocked ? bossTarget : availableEncounters[0]);
  }, [availableEncounters, player, pinnedTargetId, bossUnlocked, bossTarget]);
  const bossNear = bossUnlocked && Math.hypot(player.x - mapTheme.bossArea.boss.x, player.y - mapTheme.bossArea.boss.y) < 63 && quest.terrain.canInteract(player, mapTheme.bossArea.boss, stage);
  const nearId = nearest?.id || (bossNear ? 'boss' : null);
  useEffect(() => {
    if (phase !== 'playing') return;
    const previous=nearSoundRef.current;
    if (!paused && nearId && nearId !== previous.id && performance.now()-previous.time>500) {
      audioRef.current.play('nearby');
      nearSoundRef.current={id:nearId,time:performance.now()};
    } else if (!paused && nearId !== previous.id) nearSoundRef.current={...previous,id:nearId};
  }, [phase, paused, nearId]);

  const interact = useCallback((id) => {
    if (paused) return;
    audioRef.current.unlock();
    let selected = nearest;
    if (typeof id === 'string') {
      selected = availableEncounters.find(item => item.id===id
        && Math.hypot(item.x-player.x,item.y-player.y)<58
        && quest.terrain.canInteract(player,item,stage));
      if (!selected) { if(availableEncounters.some(item=>item.id===id)) setPinnedTargetId(id); return; }
    }
    const encounter = selected || (bossNear ? {
      id: 'boss', word: encounters.find(item=>item.retry)?.word || selectedWords[0],
      boss: true, bossIndex: 0, mode: 'WORD_TO_MEANING',
    } : null);
    if (!encounter) return;
    keys.current.clear();
    setInput({x:0,y:0}); setMoving(false);
    audioRef.current.play('talk');
    setDialogue(encounter);
  }, [paused, nearest, bossNear, encounters, selectedWords, availableEncounters, player, quest, stage]);
  interactRef.current = interact;
  const closeDialogue = () => { stopSpeech(); setDialogue(null); };
  const beginDialogueChallenge = () => {
    if(!dialogue)return;
    stopSpeech(); audioRef.current.play('talk');
    setChallenge(dialogue); setDialogue(null);
  };
  const onAnswerFeedback = useCallback(correct => {
    stopSpeech(); audioRef.current.play(correct?'correct':'wrong');
  }, [stopSpeech]);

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
    // Practice mistakes reset combos but do not end the
    // adventure. Three hearts remain meaningful in the final guardian fight.
    const nextStats = !current.boss ? { ...scored, hearts: stats.hearts } : scored;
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
      audioRef.current.play('win');
      setBossSlayer(true);
      try{if(bossBadgeKey)localStorage.setItem(bossBadgeKey,'1');}catch{/* device storage unavailable */}
      setFinalStats(nextStats);
      setChallenge(null);
      setPhase('result');
      return;
    }

    const recovered = Boolean(current.retry);
    const updated = encounters.map(item => item.id !== current.id ? item
      : correct ? { ...item, cleared: true, retry: null }
      : { ...item, retry: { availableAfter: nextStats.encounters } });
    const newStage = questStage(updated);
    setEncounters(updated);
    if(correct && pinnedTargetId===current.id) setPinnedTargetId(null);
    setChallenge(null);

    if (!correct && nextStats.hearts === 0) {
      setFinalStats(nextStats);
      setPhase('gameover');
      return;
    }
    if (!correct) setNotice({ tone: 'wrong', message: 'Not quite — try again when ready.' });
    else if (newStage > stage) { audioRef.current.play('unlock'); setNotice({ tone: 'success', message: quest.stages[stage].crystal + ' collected! ' + quest.stages[stage].next + ' unlocked.' }); }
    else if (recovered) setNotice({ tone: 'success', message: 'Recovered! +60 score' });
    else setNotice({ tone: 'success', message: `${questCharacter(current,mapTheme.id).title}: Well done! +${nextStats.score - stats.score} score · +${nextStats.coins - stats.coins} coins` });
  };

  if (phase === 'category') return <div className="min-h-full">
    <div className="p-4">
      <button type="button" onClick={onBackToGames} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-bold text-indigo-600 hover:bg-indigo-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300">
        <ArrowLeft size={18} aria-hidden="true" /> Back to Games
      </button>
    </div>
    {playerId && <div className="px-4"><RPGAdventureLeague {...league} onRefresh={league.refresh} onDaily={beginDailyAdventure} bossSlayer={bossSlayer}/>{error&&<p role="alert" className="mb-3 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-800">{error}</p>}<h2 className="mx-auto mb-3 max-w-3xl text-lg font-black text-slate-800">Free practice</h2></div>}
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
    onBack={() => setPhase(dailyAdventure?'category':'setup')}
    dailyAdventure={dailyAdventure}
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
      leaguePanel={playerId?<RPGAdventureLeague {...league} onRefresh={league.refresh} bossSlayer={bossSlayer}/>:null}
      onChangeWords={() => setPhase(dailyAdventure?'category':'setup')}
      onBack={onBackToGames}
    /></>;
  }

  const camera = cameraFor(player, viewport, mapTheme.world);
  return <div ref={areaRef} tabIndex={-1} className="fixed inset-0 z-[90] h-[100dvh] w-full touch-none overflow-hidden bg-emerald-900 outline-none">
    <LearningXpToast feedback={xpFeedback} />
    <RPGMap
      mapTheme={mapTheme}
      camera={camera}
      player={player}
      facing={facing}
      encounters={encounters.filter(item => item.stage === stage || item.cleared || (item.special && item.stage <= stage))}
      bossUnlocked={bossUnlocked}
      stage={stage}
      target={target}
      moving={moving && !paused && Boolean(input.x || input.y)}
      runFrame={runFrame}
      onEncounter={interact}
    />
    <RPGHud
      mapName={mapTheme.name}
      stats={stats}
      cleared={clearedCount}
      total={normal.length}
      bossUnlocked={bossUnlocked}
      hideQuest
      onExit={() => {
        if (!window.confirm('Leave this adventure? Your current quest progress will be lost. Vocabulary XP already earned is kept.')) return;
        stopSpeech(); audioRef.current.stop(); setDialogue(null); setMapExpanded(false);
        setChallenge(null); setInput({ x: 0, y: 0 }); setPhase('map');
      }}
    />
    <ForestQuestHud dailyXp={dailyAdventure&&league.data?.status==='ready'?league.data.today_xp:null} compact={player.y-camera.y < 250} stage={stage} encounters={encounters} available={availableEncounters} player={player} target={target} mapTheme={mapTheme} bossUnlocked={bossUnlocked} expanded={mapExpanded} onExpand={expandMap} onSelect={trackTarget} />
    {!paused && nearest && <RPGInteractionButton kind={nearest.special ? 'challenge' : 'talk'} onClick={interact} />}
    {!paused && bossNear && !nearest && <RPGInteractionButton kind="boss" onClick={interact} />}
    {!paused && <RPGSoundButton enabled={soundEnabled} onToggle={toggleSound} />}
    {!paused && <VirtualJoystick onInput={value=>{ if(value.x||value.y)audioRef.current.unlock(); setInput(value); }} />}
    <RPGNotice notice={notice} />
    {dialogue && <RPGDialogueModal encounter={dialogue} theme={mapTheme.id} onReady={beginDialogueChallenge} onClose={closeDialogue} onListen={listen}/> }
    {challenge && <RPGChallengeModal
      key={`${challenge.id}-${challenge.bossIndex || 0}-${challenge.attempt || 0}`}
      challenge={challenge}
      words={selectedWords}
      onDone={onChallengeDone}
      onListen={listen}
      onFeedback={onAnswerFeedback}
      theme={mapTheme.id}
      verifiedChallenge={verifiedQuestion} challengeLoading={challengeLoading} learningEnabled={Boolean(playerId)}
    />}
  </div>;
}

