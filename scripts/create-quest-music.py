"""Generate an original seamless woodland theme (no external samples)."""
import numpy as np
import wave
from pathlib import Path
import subprocess
import tempfile

SR = 32000
BEAT = 60 / 92
BARS = 16
LENGTH = int(round(BARS * 4 * BEAT * SR))
mix = np.zeros((LENGTH, 2), dtype=np.float64)
rng = np.random.default_rng(71204)
def freq(midi): return 440 * 2 ** ((midi - 69) / 12)
def add(signal, beat, pan=0):
    index = (np.arange(len(signal)) + round(beat * BEAT * SR)) % LENGTH
    mix[index,0] += signal * np.sqrt((1-pan)/2)
    mix[index,1] += signal * np.sqrt((1+pan)/2)
def voice(note, start, beats, amp, kind, pan):
    t=np.arange(max(1,int(beats*BEAT*SR)))/SR
    d=t[-1]+1/SR
    f=freq(note)
    if kind=="pluck":
        e=(1-np.exp(-t*190))*np.exp(-t*5.1)*np.minimum(1,(d-t)/.075)
        s=np.sin(2*np.pi*f*t)+.30*np.sin(2*np.pi*2*f*t)+.13*np.sin(2*np.pi*3.01*f*t)
        s+=.055*np.sin(2*np.pi*4.02*f*t)
    elif kind=="flute":
        e=np.minimum(1,t/.075)*np.minimum(1,(d-t)/.13)
        phase=2*np.pi*f*t+.22*np.sin(2*np.pi*4.5*t)
        s=np.sin(phase)+.17*np.sin(phase*2)+.045*np.sin(phase*3)
    elif kind=="pad":
        e=np.minimum(1,t/.4)*np.minimum(1,(d-t)/.55)
        s=np.sin(2*np.pi*f*t)+.5*np.sin(2*np.pi*f*1.002*t)+.14*np.sin(2*np.pi*2*f*t)
    else:
        e=np.minimum(1,t/.009)*np.exp(-t*4.5)*np.minimum(1,(d-t)/.07)
        s=np.sin(2*np.pi*f*t)+.22*np.sin(2*np.pi*f*2.76*t)+.10*np.sin(2*np.pi*f*4.1*t)
    add(amp*s*e,start,pan)
    if kind in ("flute","bell"):
        add(amp*s*e*.14,start+.19, -pan*.6)

# Harmony, bass and lightly varied fingerpicked arpeggios.
chords=[(55,59,62,67),(50,57,62,66),(52,59,64,67),(48,55,60,64),
        (55,59,62,69),(50,57,62,66),(52,59,64,67),(48,55,60,67),
        (48,55,60,64),(55,59,62,67),(52,59,64,67),(50,57,62,66),
        (48,55,60,64),(55,59,62,67),(50,57,62,66),(55,59,62,67)]
patterns=[[0,2,1,3,2,1,2,3],[0,1,2,3,1,2,3,2],[0,2,3,1,2,3,1,2],[0,1,3,2,1,2,3,2]]
for i,chord in enumerate(chords):
    b=i*4
    for j,k in enumerate(patterns[i%4]):
        voice(chord[k]+12,b+j*.5,.72,.055 if j%2 else .07,"pluck",-.27 if j%2 else .27)
    voice(chord[0]-12,b,2.3,.045,"pluck",0)
    voice(chord[2]-12,b+2,1.9,.027,"pluck",0)
    for note in chord[:3]: voice(note,b-.19,4.35,.011,"pad",(-.28 if note==chord[0] else .25))
# Original, sparse melodic phrases. Each tuple is (beat, pitch, duration).
melody=[
(0.5,74,1),(1.8,71,.65),(2.7,69,1.1),(4.4,69,1.2),(6,74,.65),(7,76,.8),
(8,76,1.35),(9.6,74,.65),(10.5,71,1.15),(12.5,67,.85),(13.7,69,.75),(14.7,71,1.05),
(16.5,74,.75),(17.5,79,.9),(18.8,76,.9),(20.25,74,1.35),(22,69,.75),(23,71,.7),
(24.5,76,1.1),(25.9,74,.8),(27,71,.75),(28.5,72,.9),(30,67,1.55),
(32.25,72,.85),(33.5,76,.75),(34.6,79,1.05),(36.2,79,.7),(37.1,76,.75),(38.3,74,1.25),
(40.5,71,.75),(41.55,76,.9),(42.8,74,.65),(43.5,71,.4),(44.5,69,1.6),(47,74,.75),
(48.4,72,1.25),(50,76,.7),(51,79,.7),(52.4,78,.75),(53.4,74,.8),(54.6,71,1.1),
(56,69,.95),(57.3,71,.72),(58.3,74,1.35),(60.35,71,.85),(61.6,69,.7),(62.5,67,1.15)]
for b,n,d in melody: voice(n,b,d,.042,"flute",.12)
for b,n in [(3.7,86),(11.7,83),(15.5,86),(27.7,88),(31.6,84),(43.7,86),(55.7,83),(63.4,79)]:
    voice(n,b,1.25,.019,"bell",.35)

# Quiet forest breeze and occasional abstract birdsong (all synthesized).
noise=rng.normal(size=LENGTH)
# FFT filtering creates a loop-safe gentle low / mid frequency breeze.
spectrum=np.fft.rfft(noise)
f=np.fft.rfftfreq(LENGTH,1/SR)
spectrum *= (f/220)**2*np.exp(-f/110)
breeze=np.fft.irfft(spectrum,LENGTH)
breeze=breeze/(np.std(breeze)+1e-8)*.0021
t=np.arange(LENGTH)/SR
breeze*=.75+.25*np.sin(2*np.pi*t/(LENGTH/SR)*4)
mix[:,0]+=breeze
mix[:,1]+=np.roll(breeze,240)
for beat,base in [(6.5,1730),(18.25,2100),(35,1830),(51,1980)]:
    tt=np.arange(int(.35*SR))/SR
    chirp=np.sin(2*np.pi*(base*tt+600*tt**2))*(np.sin(np.pi*tt/.35)**2)*.008
    add(chirp,beat,.55)
# Preserve headroom; volume is managed independently in the running game.
mix=np.tanh(mix*3.25)
dst=Path(__file__).resolve().parents[1]/'public/games/rpg/audio/woodland-theme.mp3'
dst.parent.mkdir(parents=True,exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    wav=Path(tmp)/'woodland.wav'
    with wave.open(str(wav),'wb') as out:
        out.setnchannels(2); out.setsampwidth(2); out.setframerate(SR)
        out.writeframes((mix*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-y','-v','error','-i',str(wav),'-codec:a','libmp3lame','-q:a','5',str(dst)],check=True)
print(dst, round(LENGTH/SR,1), 'seconds')
