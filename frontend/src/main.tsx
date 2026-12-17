import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
// Vite applies this stylesheet through an intentional side-effect import.
// oxlint-disable-next-line import/no-unassigned-import
import './ui/styles.css';
import { Toaster } from 'sonner';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <Toaster position="top-right" />
  </React.StrictMode>,
);
