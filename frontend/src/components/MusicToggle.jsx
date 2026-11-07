import { useEffect, useRef, useState } from 'react';

// Background music for the whole site, with an on/off button in the corner.
// Browsers block sound until the visitor clicks something, so music starts on the first click/tap.
const KEY = 'focusparty_music';
const VOLUME = 0.35;
const SRC = `${import.meta.env.BASE_URL}audio/bgm.mp3`;

function loadPref() {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export default function MusicToggle() {
  const audio = useRef(null);
  const [on, setOn] = useState(loadPref);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const a = new Audio(SRC);
    a.loop = true;
    a.volume = VOLUME;
    a.preload = 'none';
    a.addEventListener('play', () => setPlaying(true));
    a.addEventListener('pause', () => setPlaying(false));
    audio.current = a;
    return () => a.pause();
  }, []);

  // start on the first interaction anywhere on the page
  useEffect(() => {
    if (!on || playing) return undefined;
    const start = () => audio.current?.play().catch(() => {});
    start(); // works right away if the browser already allows it
    window.addEventListener('pointerdown', start, { once: true });
    window.addEventListener('keydown', start, { once: true });
    return () => {
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
    };
  }, [on, playing]);

  function toggle(e) {
    e.stopPropagation();
    const next = !on;
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? 'on' : 'off');
    } catch {
      /* ignore */
    }
    if (next) audio.current?.play().catch(() => {});
    else audio.current?.pause();
  }

  return (
    <button
      type="button"
      className={`music-toggle btn small ${on ? 'gold' : 'ghost'}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? 'Turn music off' : 'Turn music on'}
      title={on ? 'Music on' : 'Music off'}
    >
      {on ? '♪ ON' : '♪ OFF'}
    </button>
  );
}
