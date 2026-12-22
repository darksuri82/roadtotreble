import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { installUiSfx } from './engine/uiSfx';
import './index.css';

installUiSfx();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
