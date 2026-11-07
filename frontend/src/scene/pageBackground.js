import { useEffect } from 'react';

// Full-page backgrounds (public/bg). 'forest' = light Background.png, 'dark' = Background-2.png
export const PAGE_BACKGROUNDS = {
  forest: { name: 'Sunny forest', file: 'web' },
  dark: { name: 'Deep forest', file: 'web-2' },
};

const BASE = import.meta.env?.BASE_URL ?? '/';

/** Switch the fixed page background while this page is open. */
export function usePageBackground(key = 'forest') {
  useEffect(() => {
    const bg = PAGE_BACKGROUNDS[key] ?? PAGE_BACKGROUNDS.forest;
    const root = document.documentElement.style;
    root.setProperty('--page-bg', `url(${BASE}bg/${bg.file}.webp)`);
    root.setProperty('--page-bg-sm', `url(${BASE}bg/${bg.file}-sm.webp)`);
  }, [key]);
}

// Garden background choice is a per-browser preference
const GARDEN_KEY = 'focusparty_garden_bg';

export function loadGardenBackground() {
  try {
    const v = localStorage.getItem(GARDEN_KEY);
    return v in PAGE_BACKGROUNDS ? v : 'forest';
  } catch {
    return 'forest';
  }
}

export function saveGardenBackground(key) {
  try {
    localStorage.setItem(GARDEN_KEY, key);
  } catch {
    /* ignore */
  }
}

// preload the other one so switching is instant
if (typeof Image !== 'undefined') {
  Object.values(PAGE_BACKGROUNDS).forEach(({ file }) => {
    const img = new Image();
    img.src = `${BASE}bg/${file}.webp`;
  });
}
