import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { PreferencesProvider } from './lib/preferences';
import './index.css';

// Register installable Mobile PWA service worker cleanly
registerSW({
  immediate: true,
  onOfflineReady() {
    // App shell precached for offline construction site access
  },
});

const rootEl = document.getElementById('root');
if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <PreferencesProvider>
        <App />
      </PreferencesProvider>
    </React.StrictMode>
  );
}
