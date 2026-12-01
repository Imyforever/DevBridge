// Hook de gestión del tema visual (auto / claro / oscuro) persistido en localStorage.
import { useState, useEffect } from 'react';

export const SHOW_THEME_TOGGLE = false;
const THEME_KEY = 'devbridge_theme';
const NEXT_THEME = { auto: 'dark', dark: 'light', light: 'auto' };

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) || 'auto';
    } catch {
      return 'auto';
    }
  });

  useEffect(() => {
    if (!SHOW_THEME_TOGGLE) {
      document.documentElement.dataset.theme = 'light';
      return;
    }
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* almacenamiento bloqueado */
    }
  }, [theme]);

  const cycleTheme = () => {
    if (!SHOW_THEME_TOGGLE) return;
    setTheme((prev) => NEXT_THEME[prev] || 'auto');
  };

  return [SHOW_THEME_TOGGLE ? theme : 'light', cycleTheme, setTheme];
}
