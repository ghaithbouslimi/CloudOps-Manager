'use client';
import { useEffect, useState } from 'react';
import { Icon } from './icons';
type Theme = 'dark' | 'light';
// Switches <html data-theme> and remembers the choice; the inline script in app/layout.tsx restores it on load.
export function ThemeToggle({ className = '' }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>('dark');
  useEffect(() => { setTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'); }, []);
  function toggle() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('cloudops-theme', next); } catch { /* storage unavailable: still switch for this visit */ }
    setTheme(next);
  }
  const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  return <button type="button" className={`theme-toggle ${className}`} onClick={toggle} aria-label={label} title={label}>
    <span className="theme-toggle-track"><span className="theme-toggle-thumb"><Icon name={theme === 'dark' ? 'moon' : 'sun'} size={13} /></span></span>
  </button>;
}
