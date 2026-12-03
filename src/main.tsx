import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

const isProdBuild = Boolean((import.meta as { env?: { PROD?: boolean } }).env?.PROD);
if ('serviceWorker' in navigator && isProdBuild) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Silenciar si el entorno no soporta Service Worker
    });
  });
}
