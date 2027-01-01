import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-800.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/space-grotesk/latin-500.css';
import App from './App';
import './index.css';

const root = document.getElementById('root')!;
const app = <StrictMode><App /></StrictMode>;

// Production HTML is prerendered, so content is readable before any script runs
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
