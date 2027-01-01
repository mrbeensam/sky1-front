import { Ship } from 'lucide-react';
import { onNav } from '../experience/store';

export default function Brand() {
  return (
    <a href="#home" onClick={onNav} className="brand" aria-label="Sky Bliss Container Line, home">
      <span className="brand-mark"><Ship size={20} strokeWidth={1.9} aria-hidden="true" /></span>
      <span className="brand-text">Sky Bliss<small>Container Line</small></span>
    </a>
  );
}
