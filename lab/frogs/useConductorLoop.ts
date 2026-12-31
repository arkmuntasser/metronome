import { useEffect, useRef } from 'react';
import type { SessionState } from '../../src/core';
import { type FrogPose, poseFor } from '../../src/ui/frog/rig';

/**
 * The per-frame loop every frog renderer shares: read the session at the audio clock,
 * turn it into a pose, hand both to `draw`, and tell React when the phase / beat changes
 * (so the status text updates without re-rendering 60 times a second).
 */
export function useConductorLoop(
  getState: () => SessionState | null,
  onStateChange: ((s: SessionState | null) => void) | undefined,
  draw: (s: SessionState | null, pose: FrogPose, wall: number) => void,
  enabled = true,
) {
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const onChange = useRef(onStateChange);
  onChange.current = onStateChange;
  const lastKey = useRef('');

  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    const frame = (now: number) => {
      const s = getState();
      const wall = now / 1000;
      drawRef.current(s, poseFor(s, wall), wall);
      const key = s ? `${s.phase}|${s.round}|${s.bar}|${s.beat}|${s.entered}|${s.finished}|${s.stopping}` : 'idle';
      if (key !== lastKey.current) {
        lastKey.current = key;
        onChange.current?.(s);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [getState, enabled]);
}

export interface FrogViewProps {
  beatsPerBar: number;
  showGuide: boolean;
  getState: () => SessionState | null;
  onStateChange?: (s: SessionState | null) => void;
}
