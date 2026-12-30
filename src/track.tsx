import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-800.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/space-grotesk/latin-500.css';
import TrackingPage from './components/TrackingPage';
import { ThemeProvider } from './context/ThemeContext';
import './index.css';
import './track.css';

createRoot(document.getElementById('root')!).render(<StrictMode><ThemeProvider><TrackingPage /></ThemeProvider></StrictMode>);
