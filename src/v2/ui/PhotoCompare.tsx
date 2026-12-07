export type CompareMode = 'off' | 'side' | 'overlay';

interface PhotoCompareProps {
  photo: string;
  label: string;
  mode: CompareMode;
  onMode: (mode: CompareMode) => void;
  mix: number;
  onMix: (mix: number) => void;
  onMatchFraming: () => void;
}

/** Compare the 3D seat view with a local reference photo, side by side or as an overlay. */
export function PhotoCompare({ photo, label, mode, onMode, mix, onMix, onMatchFraming }: PhotoCompareProps) {
  const toggle = (next: CompareMode) => onMode(mode === next ? 'off' : next);
  return (
    <>
      <div className="hud-compare">
        <div className="cap">
          <b>Reference photo</b>
          <span>{label}</span>
        </div>
        {mode === 'side' && <img src={photo} alt={`${label} reference`} />}
        <div className="ctl">
          <button className={mode === 'side' ? 'on' : ''} onClick={() => toggle('side')}>
            Side by side
          </button>
          <button onClick={onMatchFraming} title="Frame the view like this photo (same seat)">
            Match framing
          </button>
          <button className={mode === 'overlay' ? 'on' : ''} onClick={() => toggle('overlay')}>
            Overlay
          </button>
        </div>
        {mode === 'overlay' && (
          <label>
            Photo {mix}%
            <input type="range" min={0} max={100} value={mix} onChange={(e) => onMix(+e.target.value)} />
          </label>
        )}
      </div>
      {mode === 'overlay' && <img className="compare-overlay" src={photo} alt="" style={{ opacity: mix / 100 }} />}
    </>
  );
}
