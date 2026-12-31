import { useCallback, useEffect, useState } from 'react';
import { AudioEngine } from '../src/audio/engine';
import { DEFAULT_SETTINGS, TIME_SIGNATURE_PRESETS, type PracticeSettings, type SessionState, meterOf, sessionSettingsOf, withTimeSignature } from '../src/core';
import { TempoControl } from '../src/ui/TempoControl';
import { tempoUnitLabel } from '../src/ui/format';
import { FrogStage } from './frogs/FrogStage';
import { FROG_STYLES, type FrogStyle } from './frogs/styles';

/**
 * The frog lab. Every frog here is driven by the same engine and rig as the live app, so what
 * you see is exactly how a style would conduct. Pick one style, or compare them side by side.
 */

const engine = new AudioEngine();
const KEY = 'maestro-frog:lab';

interface LabState {
  style: FrogStyle | 'all';
  settings: PracticeSettings;
}

function load(): LabState {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw && (raw.style === 'all' || FROG_STYLES.some((s) => s.id === raw.style))) return { style: raw.style, settings: { ...DEFAULT_SETTINGS, ...raw.settings } };
  } catch {
    /* fall through */
  }
  return { style: 'storybook', settings: { ...DEFAULT_SETTINGS, cue: { ...DEFAULT_SETTINGS.cue, startMode: 'fixed', fixedHold: 1 } } };
}

export function LabApp() {
  const [lab, setLab] = useState<LabState>(load);
  const [live, setLive] = useState<SessionState | null>(null);
  const { style, settings } = lab;
  const meter = meterOf(settings);
  const running = live !== null && !live.finished;

  useEffect(() => localStorage.setItem(KEY, JSON.stringify(lab)), [lab]);
  useEffect(() => {
    if (engine.running) engine.updateMeter(meter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meter.bpm]);

  const getState = useCallback(() => engine.state(), []);
  const toggle = async () => {
    const s = engine.state();
    if (engine.running && !s?.finished) engine.stop();
    else await engine.start(sessionSettingsOf(settings));
  };
  const setSettings = (fn: (s: PracticeSettings) => PracticeSettings) => setLab((l) => ({ ...l, settings: fn(l.settings) }));

  const shown = style === 'all' ? FROG_STYLES.map((s) => s.id) : [style];
  const frogProps = { beatsPerBar: meter.grouping.length, showGuide: settings.showGuide, getState };

  return (
    <div className="lab">
      <header className="lab-bar">
        <h1>Frog lab</h1>
        <div className="view-switch" role="group" aria-label="Frog style">
          {FROG_STYLES.map((s) => (
            <button key={s.id} type="button" aria-pressed={style === s.id} title={s.hint} onClick={() => setLab((l) => ({ ...l, style: s.id }))}>
              {s.label}
            </button>
          ))}
          <button type="button" aria-pressed={style === 'all'} onClick={() => setLab((l) => ({ ...l, style: 'all' }))}>
            Side by side
          </button>
        </div>
      </header>

      <main className={`lab-stage ${style === 'all' ? 'lab-grid' : ''}`} onClick={() => void toggle()}>
        {shown.map((id, i) => (
          <figure key={id}>
            {/* Only the first frog reports state changes, so the status line updates once per beat. */}
            <FrogStage style={id} {...frogProps} onStateChange={i === 0 ? setLive : undefined} />
            {style === 'all' && <figcaption>{FROG_STYLES.find((s) => s.id === id)!.label}</figcaption>}
          </figure>
        ))}
      </main>

      <footer className="lab-controls">
        <button className={`go ${running ? 'stop' : ''}`} onClick={() => void toggle()}>
          {running ? 'Stop' : 'Start'}
        </button>
        <TempoControl bpm={settings.bpm} unit={tempoUnitLabel(meter)} onChange={(bpm) => setSettings((s) => ({ ...s, bpm }))} />
        <label>
          Meter{' '}
          <select value={settings.timeSignature} disabled={running} onChange={(e) => setSettings((s) => withTimeSignature(s, e.target.value))}>
            {TIME_SIGNATURE_PRESETS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={settings.showGuide} onChange={(e) => setSettings((s) => ({ ...s, showGuide: e.target.checked }))} /> Beat pattern
        </label>
        <span className="lab-status">{live && !live.finished ? `${live.phase}${live.bar !== undefined && live.bar >= 0 ? ` · bar ${live.bar + 1} beat ${(live.beat ?? 0) + 1}` : ''}` : 'idle'}</span>
      </footer>
    </div>
  );
}
