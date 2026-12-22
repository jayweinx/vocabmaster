// Original game music / synthesis. No third-party recordings or samples.
export const QUEST_SOUND_KEY = 'evm_rpg_sound_v1';
export function readQuestSound(storage) {
  try { return storage?.getItem(QUEST_SOUND_KEY) !== 'off'; } catch { return true; }
}
export function persistQuestSound(storage, enabled) {
  try { storage?.setItem(QUEST_SOUND_KEY, enabled ? 'on' : 'off'); } catch { /* preference is still usable */ }
}

// Two footfalls per four-pose stride, based on actual displacement.
export function isFootfall(previousFrame, nextFrame) {
  return previousFrame !== nextFrame && (nextFrame === 0 || nextFrame === 2);
}

const AudioContextClass = () => typeof window === 'undefined' ? null : (window.AudioContext || window.webkitAudioContext);
const MUSIC_URL = `${import.meta.env?.BASE_URL || '/'}games/rpg/audio/woodland-theme.mp3`;
const safe = fn => { try { return fn(); } catch { return undefined; } };

export function createQuestAudio(enabled = true) {
  let context, master, musicGain, effectGain, musicBuffer, musicLoading, musicSource, footBuffer;
  let active = false, hidden = false, quiet = false, speaking = false, lastStep = -Infinity;
  const setLevel = (node, value) => {
    if (!context || !node) return;
    safe(() => { node.gain.cancelScheduledValues(context.currentTime); node.gain.setTargetAtTime(value,context.currentTime,.055); });
  };
  const updateLevel = () => {
    setLevel(master, enabled && active && !hidden ? .8 : 0);
    setLevel(musicGain, speaking ? 0 : quiet ? .07 : .65);
    setLevel(effectGain, speaking ? .14 : .65);
  };
  const initialize = () => {
    if (context) return true;
    const Ctx = AudioContextClass();
    if (!Ctx) return false;
    try {
      context = new Ctx();
      master = context.createGain();
      musicGain = context.createGain();
      effectGain = context.createGain();
      musicGain.connect(master);
      effectGain.connect(master);
      master.connect(context.destination);
      master.gain.value = 0;
      musicGain.gain.value = .65;
      effectGain.gain.value = .65;
      const size = Math.round(context.sampleRate * .09);
      footBuffer = context.createBuffer(1,size,context.sampleRate);
      const samples=footBuffer.getChannelData(0);
      let smooth=0;
      for(let i=0;i<size;i++){
        smooth=.72*smooth+.28*(Math.random()*2-1);
        samples[i]=(smooth*.75+(Math.random()*2-1)*.12)*(1-i/size)**2;
      }
      return true;
    } catch { context = null; return false; }
  };
  const stopMusic = () => {
    if (musicSource) { safe(() => musicSource.stop()); safe(() => musicSource.disconnect()); musicSource = null; }
  };
  const playMusic = () => {
    if (!context || !musicBuffer || musicSource || !active || !enabled || hidden || context.state !== 'running') return;
    safe(() => {
      musicSource = context.createBufferSource();
      musicSource.buffer = musicBuffer;
      musicSource.loop = true;
      musicSource.connect(musicGain);
      musicSource.start();
    });
  };
  const loadMusic = () => {
    if (!context || musicBuffer || musicLoading) { playMusic(); return; }
    const current = context;
    musicLoading = fetch(MUSIC_URL)
      .then(response => { if (!response.ok) throw Error('Music file unavailable'); return response.arrayBuffer(); })
      .then(bytes => current.decodeAudioData(bytes))
      .then(buffer => { if (context !== current) return; musicBuffer = buffer; playMusic(); })
      .catch(() => { /* Game is still playable with synth sound effects. */ })
      .finally(() => { musicLoading = null; });
  };
  const unlock = () => {
    if (!active || !enabled || hidden || !initialize()) return;
    updateLevel();
    // This call runs synchronously inside Begin / sound toggle / user input,
    // satisfying browser autoplay restrictions on phones and desktops.
    if (context.state === 'running') { loadMusic(); playMusic(); return; }
    safe(() => { void context.resume().then(() => { updateLevel(); loadMusic(); playMusic(); }).catch(() => {}); });
    loadMusic();
  };
  const audible = () => context?.state === 'running' && enabled && active && !hidden;
  const tone = (midi, delay, duration, volume, type = 'sine') => {
    if (!audible()) return;
    safe(() => {
      const start = context.currentTime + .008 + delay;
      const osc = context.createOscillator(), gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(440 * 2 ** ((midi - 69)/12),start);
      gain.gain.setValueAtTime(.0001,start);
      gain.gain.exponentialRampToValueAtTime(volume,start+.016);
      gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
      osc.connect(gain);gain.connect(effectGain);
      osc.onended = () => { safe(() => osc.disconnect()); safe(() => gain.disconnect()); };
      osc.start(start);osc.stop(start+duration+.015);
    });
  };
  const effects = {
    nearby: [[79,0,.19,.075],[83,.09,.26,.065]],
    talk: [[74,0,.14,.055],[78,.06,.16,.04]],
    correct: [[72,0,.2,.075],[76,.075,.22,.065],[79,.15,.34,.065]],
    wrong: [[59,0,.21,.055],[55,.11,.25,.04]],
    unlock: [[67,0,.35,.075],[71,.09,.35,.06],[74,.18,.35,.065],[79,.27,.47,.075],[83,.37,.43,.045]],
    win: [[72,0,.3,.077],[76,.12,.3,.065],[79,.24,.35,.07],[84,.38,.7,.085]],
  };
  return {
    start() { active = true; quiet = false; speaking = false; unlock(); },
    unlock,
    stop() { active = false; stopMusic(); updateLevel(); },
    setEnabled(value) { enabled = Boolean(value); if (!enabled) stopMusic(); updateLevel(); if (enabled) unlock(); },
    setQuiet(value) { quiet = Boolean(value); updateLevel(); },
    setSpeaking(value) { speaking = Boolean(value); updateLevel(); },
    setHidden(value) {
      hidden = Boolean(value); updateLevel();
      if (hidden) { stopMusic(); if (context?.state === 'running') safe(() => { void context.suspend().catch(()=>{}); }); }
      else unlock();
    },
    play(name) { for (const [midi,delay,duration,volume] of effects[name] || []) tone(midi,delay,duration,volume*1.35,'sine'); },
    step() {
      if (!audible() || speaking || !footBuffer || context.currentTime-lastStep < .095) return;
      lastStep=context.currentTime;
      safe(() => {
        const source = context.createBufferSource(), filter=context.createBiquadFilter(), gain=context.createGain();
        source.buffer=footBuffer; source.playbackRate.value=.88+Math.random()*.23;
        filter.type='lowpass';filter.frequency.value=740;
        gain.gain.value=.25;
        source.connect(filter);filter.connect(gain);gain.connect(effectGain);
        source.onended=()=>{safe(()=>source.disconnect());safe(()=>filter.disconnect());safe(()=>gain.disconnect());};
        source.start();
        tone(29,0,.075,.032,'sine');
      });
    },
    dispose() { active = false; stopMusic(); if(context) safe(() => { void context.close().catch(()=>{}); }); context=null; musicBuffer=null; },
  };
}
