import { useEffect, useMemo, useState } from 'react';
import { MATCH_PRESETS } from '../../data/chepaukData';
import { computeChennaiSunVector } from '../../engine/solar';
import { track } from '../analytics';
import { scoreAll } from '../insight';
import { priceBands } from '../match';
import { resolveMatch } from '../matches';
import { buildStadium } from '../seats';
import { cameraAt, fitFov, seatFor, shotAt, SHOTS, TOUR_SECONDS } from '../tour';
import { seatColors } from './derive';
import { useStadiumScene } from './hooks';
import '../v2.css';

const NIGHT = MATCH_PRESETS.find((p) => p.id === 'ipl_night')!;
const LEAD_IN_MS = 1500;

const ignore = () => {};

/**
 * Full-screen fly-through with captions and nothing else on screen, to be screen recorded.
 * Space plays, Esc returns to the app. `?tour&t=12` holds the frame at 12 seconds, for editing shots.
 */
export function TourApp() {
  const match = useMemo(() => resolveMatch(), []);
  const stadium = useMemo(() => buildStadium(match), [match]);
  const held = useMemo(() => new URLSearchParams(window.location.search).get('t'), []);
  const { hostRef, sceneRef } = useStadiumScene(stadium, { onPick: ignore, onHover: ignore, onMode: ignore });
  // Scoring every seat takes a moment, so do it for all shots up front rather than mid-flight.
  const looks = useMemo(
    () =>
      SHOTS.map((shot) => {
        const sun = computeChennaiSunVector({ ...NIGHT, istHour: shot.hour });
        const colors = seatColors({
          stadium,
          scores: scoreAll(stadium, NIGHT, sun, 'purist'),
          budget: Infinity,
          colorMode: shot.colors,
          selected: new Set(),
          bands: priceBands(match),
        });
        return { sun, ...colors };
      }),
    [match, stadium],
  );
  const [playing, setPlaying] = useState(0);
  const [view, setView] = useState({ index: 0, black: held ? 0 : 1, ended: false });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ') setPlaying((n) => n + 1);
      else if (e.key === 'Escape') window.location.assign(window.location.pathname);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (playing) track('tour_play');
  }, [playing]);

  useEffect(() => {
    if (!playing && held === null) return;
    const start = performance.now() + LEAD_IN_MS;
    const time = () => (held !== null ? Number(held) : Math.max(0, (performance.now() - start) / 1000));
    let dressed = -1;
    let frame = 0;

    const tick = () => {
      frame = requestAnimationFrame(tick);
      const scene = sceneRef.current;
      if (!scene) return;
      const now = time();
      const { index, shot, black } = shotAt(now);
      // Change sun, colours and chairs only when a new shot needs something different.
      if (index !== dressed) {
        const before = SHOTS[dressed];
        dressed = index;
        if (!before || before.hour !== shot.hour || before.colors !== shot.colors || before.seat !== shot.seat) {
          const { sun, ui, real } = looks[index];
          scene.setAtmosphere(sun);
          scene.setColors(ui, real);
          scene.stage(shot.colors === 'real', shot.seat ? seatFor(stadium, shot.seat) : null);
        }
        scene.setCameraPath((aspect) => {
          const current = shotAt(time());
          const pose = cameraAt(stadium, current.shot, current.progress);
          return { ...pose, fov: fitFov(pose.fov, aspect) };
        });
      }
      const ended = held === null && now >= TOUR_SECONDS;
      setView((v) => (v.index === index && v.black === black && v.ended === ended ? v : { index, black, ended }));
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [playing, held, looks, stadium, sceneRef]);

  const idle = !playing && held === null;
  const current = SHOTS[view.index];

  return (
    <div className={`v2 tour ${idle || view.ended ? '' : 'tour-playing'}`}>
      <div ref={hostRef} className="v2-canvas" />
      <div className="tour-black" style={{ opacity: view.ended ? 0.55 : view.black }} />
      {!idle && (current.title || current.subtitle) && (
        <div key={view.index} className={`tour-caption ${view.ended ? 'tour-end' : ''}`}>
          {current.title && <h1>{current.title}</h1>}
          {current.subtitle && <p>{current.subtitle}</p>}
        </div>
      )}
      {idle && (
        <div className="tour-start">
          <h1>Drone tour</h1>
          <p>
            Make the window full screen (F11), start your screen recorder, then press <kbd>Space</kbd>. It runs for{' '}
            {TOUR_SECONDS} seconds.
          </p>
          <button type="button" onClick={() => setPlaying(1)}>
            Play
          </button>
        </div>
      )}
    </div>
  );
}
