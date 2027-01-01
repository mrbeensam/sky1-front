import type { ReactNode } from 'react';
import type { SceneId } from '../content';

type Props = { id: SceneId; side?: 'left' | 'right'; align?: 'center' | 'end'; size?: 'normal' | 'long' | 'flow'; wide?: boolean; labelledBy: string; children: ReactNode };

/** One stop on the journey: a pinned stage whose panel fades in and out with the camera move. */
export default function Scene({ id, side = 'left', align = 'center', size = 'normal', wide, labelledBy, children }: Props) {
  return (
    <section id={id} data-scene={id} tabIndex={-1} className={`scene scene-${size}`} aria-labelledby={labelledBy}>
      <div className={`stage stage-${side} stage-${align}`}>
        <div className={`panel ${wide ? 'panel-wide' : ''}`}>{children}</div>
      </div>
    </section>
  );
}
