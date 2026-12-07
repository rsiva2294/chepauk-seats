import { useCallback, useEffect, useRef, useState } from 'react';
import { REF_VIEWS } from '../refViews';
import { StadiumScene, type SceneCallbacks } from '../scene/stadiumScene';
import type { Stadium, V2Seat } from '../seats';
import { failSplash, hideSplash } from './splash';

/** Create the three.js scene once per stadium; callbacks may change on every render. */
export function useStadiumScene(stadium: Stadium, callbacks: SceneCallbacks) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<StadiumScene | null>(null);
  const latest = useRef(callbacks);
  latest.current = callbacks;

  useEffect(() => {
    if (!hostRef.current) return;
    let scene: StadiumScene;
    try {
      scene = new StadiumScene(hostRef.current, stadium, {
        onHover: (seat, x, y) => latest.current.onHover(seat, x, y),
        onPick: (seat) => latest.current.onPick(seat),
        onMode: (mode) => latest.current.onMode(mode),
      });
    } catch (error) {
      failSplash();
      throw error;
    }
    sceneRef.current = scene;
    // Two frames on, the scene has been drawn at least once.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(hideSplash);
    });
    return () => {
      cancelAnimationFrame(frame);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [stadium]);

  return { hostRef, sceneRef };
}

/** Reference photos are optional (not in the repository): returns only the ones that actually load. */
export function useReferencePhotos(stadium: Stadium): ReadonlySet<string> {
  const [photos, setPhotos] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let active = true;
    for (const { photo } of stadium.sections) {
      if (!photo) continue;
      const img = new Image();
      img.onload = () => {
        if (active) setPhotos((loaded) => new Set(loaded).add(photo));
      };
      img.src = photo;
    }
    return () => {
      active = false;
    };
  }, [stadium]);
  return photos;
}

export function useToast(durationMs = 2600) {
  const [toast, setToast] = useState<string | null>(null);
  const flash = useCallback(
    (message: string) => {
      setToast(message);
      window.setTimeout(() => setToast((t) => (t === message ? null : t)), durationMs);
    },
    [durationMs],
  );
  return { toast, flash };
}

/** Arrow keys move one seat or row, Escape leaves the seat view. */
export function useSeatViewKeys(active: boolean, step: (dRow: number, dCol: number) => void, leave: () => void) {
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') leave();
      else if (e.key === 'ArrowLeft') step(0, -1);
      else if (e.key === 'ArrowRight') step(0, 1);
      else if (e.key === 'ArrowUp') step(1, 0);
      else if (e.key === 'ArrowDown') step(-1, 0);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, step, leave]);
}

export interface SeatLook {
  fov?: number;
  yaw: number;
  pitch: number;
}

/**
 * Development only, for calibrating against reference photos:
 * `window.__v2.view('C-lower', rowFrac, angleFrac, fov, yaw, pitch)`.
 */
export function useDevViewHook(stadium: Stadium, enter: (seat: V2Seat, look: SeatLook) => void) {
  const latest = useRef(enter);
  latest.current = enter;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as Record<string, unknown>).__v2 = {
      view: (id: string, rowFrac?: number, angFrac?: number, fov?: number, yaw?: number, pitch?: number) => {
        const ref = REF_VIEWS[id];
        const rows = stadium.rowsBySection.get(id);
        if (!rows) return 'no section';
        const row = rows[Math.round((rowFrac ?? ref?.rowFrac ?? 0.5) * (rows.length - 1))];
        const seat = row[Math.round((angFrac ?? ref?.angFrac ?? 0.5) * (row.length - 1))];
        latest.current(seat, { fov: fov ?? ref?.fov, yaw: yaw ?? ref?.yaw ?? 0, pitch: pitch ?? ref?.pitch ?? 0 });
        return `${seat.id} eye ${seat.eyeY.toFixed(1)}m r ${seat.radiusM.toFixed(0)}m`;
      },
    };
  }, [stadium]);
}
