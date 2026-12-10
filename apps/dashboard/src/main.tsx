import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { theme } from '@broomup/shared';
import App from './App';
import './styles.css';

// Expose design tokens as CSS variables so styles.css never hardcodes colours.
const root = document.documentElement.style;
for (const [k, v] of Object.entries(theme.colors)) root.setProperty(`--${k}`, v);
for (const [k, v] of Object.entries(theme.severity)) {
  root.setProperty(`--sev-${k}`, v.fill);
  root.setProperty(`--sev-${k}-tint`, v.tint);
}
root.setProperty('--font-body', theme.fontFamilies.body);
root.setProperty('--font-display', theme.fontFamilies.display);
root.setProperty('--font-numeric', theme.fontFamilies.numeric);

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
