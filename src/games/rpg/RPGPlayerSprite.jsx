import React, { useEffect, useState } from 'react';
import RPGSprite, { playerSprite } from './RPGSprite';
import { PLAYER_FOOT_Y, PLAYER_SIZE, RUN_ART_SIZE, runPose } from './runAnimation';

const RUN_SHEET = `${import.meta.env.BASE_URL}games/rpg/art/sprites/player-run-cycle.webp`;

// Load and decode the atlas as soon as the map mounts. If a slow connection
// cannot load it yet, keep the still pose instead of showing a blank avatar.
let atlasPromise;
function loadAtlas() {
  if (!atlasPromise) {
    atlasPromise = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Run sprite atlas unavailable'));
      image.src = RUN_SHEET;
    }).catch(error => { atlasPromise = null; throw error; });
  }
  return atlasPromise;
}

function RPGPlayerSprite({ facing = 'down', moving = false, frame = 0 }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void loadAtlas().then(() => { if (active) setReady(true); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const running = moving && ready;
  const pose = runPose(facing, frame);
  return <div
    role="img"
    aria-label={`Player facing ${facing}`}
    data-run-frame={running ? String(pose.column) : 'idle'}
    data-run-direction={facing}
    className="relative"
    style={{ width: PLAYER_SIZE, height: PLAYER_SIZE }}
  >
    {running ? <>
      <span aria-hidden="true" className="pointer-events-none absolute rounded-[50%] bg-black/30 blur-[1px]" style={{ left: '50%', top: PLAYER_FOOT_Y, width: 36, height: 9, transform: 'translate(-50%,-50%)' }} />
      <span aria-hidden="true" className="absolute block bg-no-repeat drop-shadow-sm" style={{
        width: RUN_ART_SIZE,
        height: RUN_ART_SIZE,
        left: pose.left,
        top: pose.top,
        backgroundImage: `url(${RUN_SHEET})`,
        backgroundSize: `${RUN_ART_SIZE * 4}px ${RUN_ART_SIZE * 3}px`,
        backgroundPosition: `${-pose.column * RUN_ART_SIZE}px ${-pose.row * RUN_ART_SIZE}px`,
        transformOrigin: `${pose.anchor}px 50%`,
        transform: pose.mirror ? 'scaleX(-1)' : undefined,
      }} />
    </> : <RPGSprite name={playerSprite(facing)} size={PLAYER_SIZE} className="relative drop-shadow-sm" />}
  </div>;
}

export default React.memo(RPGPlayerSprite);
