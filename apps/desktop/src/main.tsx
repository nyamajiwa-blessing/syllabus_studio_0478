import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
// Courier-style font bundled for Linux, where Courier New isn't installed (OFL licence).
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
