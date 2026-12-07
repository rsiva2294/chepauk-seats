import { useCallback, useEffect, useMemo, useState } from 'react';
import { MATCH_PRESETS } from '../data/chepaukData';
import { computeChennaiSunVector } from '../engine/solar';
import type { MatchPresetId, ViewPreference } from '../types/stadium';
import { track } from './analytics';
import { bestGroup, detail, groupAround, neighbour, scoreAll, verdict } from './insight';
import { bookingLink, budgetRange, formatMoney, priceBands } from './match';
import { resolveMatch } from './matches';
import { REF_VIEWS } from './refViews';
import type { ViewMode } from './scene/stadiumScene';
import { buildStadium, type V2Seat } from './seats';
import { listedSections, seatColors, sectionStats, type ColorMode } from './ui/derive';
import { HoverTip, type Hover } from './ui/HoverTip';
import { useDevViewHook, useReferencePhotos, useSeatViewKeys, useStadiumScene, useToast } from './ui/hooks';
import { Legend } from './ui/Legend';
import { coveredByPanels, isPhoneLayout } from './ui/layout';
import { PhotoCompare, type CompareMode } from './ui/PhotoCompare';
import { PlannerPanel } from './ui/PlannerPanel';
import { SeatCard } from './ui/SeatCard';
import { SeatFinder } from './ui/SeatFinder';
import { SeatHud } from './ui/SeatHud';
import { TopBar } from './ui/TopBar';
import './v2.css';

/** Holds the app state and wires the 3D scene to the UI components in `./ui`. */
export function V2App() {
  const match = useMemo(() => resolveMatch(), []);
  const stadium = useMemo(() => buildStadium(match), [match]);
  const bands = useMemo(() => priceBands(match), [match]);
  const range = useMemo(() => budgetRange(match), [match]);
  const money = useCallback((n: number) => formatMoney(match, n), [match]);
  const presets = useMemo(
    () => (match.presets ? MATCH_PRESETS.filter((p) => match.presets!.includes(p.id)) : MATCH_PRESETS),
    [match],
  );
  useEffect(() => {
    document.title = `${match.title} · Chepauk Seat Finder`;
  }, [match]);

  const [presetId, setPresetId] = useState<MatchPresetId>(match.defaultPreset ?? presets[0].id);
  const [preference, setPreference] = useState<ViewPreference>('purist');
  const [tickets, setTickets] = useState(2);
  const [budget, setBudget] = useState(range.start);
  const [colorMode, setColorMode] = useState<ColorMode>('score');
  const [selected, setSelected] = useState<V2Seat[]>([]);
  const [focus, setFocus] = useState<V2Seat | null>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const [mode, setMode] = useState<ViewMode>('stadium');
  const [panelOpen, setPanelOpen] = useState(() => !isPhoneLayout());
  const [compare, setCompare] = useState<CompareMode>('off');
  const [mix, setMix] = useState(55);
  const photos = useReferencePhotos(stadium);
  const { toast, flash } = useToast();

  const preset = useMemo(() => MATCH_PRESETS.find((p) => p.id === presetId)!, [presetId]);
  const sun = useMemo(() => computeChennaiSunVector(preset), [preset]);
  const scores = useMemo(() => scoreAll(stadium, preset, sun, preference), [stadium, preset, sun, preference]);
  const stats = useMemo(() => sectionStats(stadium, scores), [stadium, scores]);
  const sections = useMemo(() => listedSections(stadium, stats, budget), [stadium, stats, budget]);

  /** Click on a seat in the bowl. */
  const choose = (seat: V2Seat) => {
    setFocus(seat);
    if (!seat.onSale) {
      setSelected([]);
      return;
    }
    const group = groupAround(stadium, seat, tickets);
    setSelected(group);
    if (group.length < tickets && stadium.sectionById.get(seat.sectionId)!.sale === 'seated') {
      flash(`Only ${group.length} adjacent seat${group.length === 1 ? '' : 's'} here. Try another spot.`);
    }
  };

  const { hostRef, sceneRef } = useStadiumScene(stadium, {
    onPick: choose,
    onHover: (seat, x, y) => setHover(seat ? { seat, x, y } : null),
    onMode: setMode,
  });

  /* ---------- keep the scene in step with the state ---------- */
  useEffect(() => {
    sceneRef.current?.setAtmosphere(sun);
  }, [sceneRef, sun]);

  useEffect(() => {
    sceneRef.current?.setPin(selected);
  }, [sceneRef, selected]);

  const cardOpen = mode === 'stadium' && !!focus;
  useEffect(() => {
    const apply = () => {
      const covered = mode === 'seat' ? { left: 0, right: 0, bottom: 0 } : coveredByPanels(panelOpen, cardOpen);
      sceneRef.current?.setInsets(covered.left, covered.right, covered.bottom);
    };
    apply();
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, [sceneRef, panelOpen, cardOpen, mode, focus]);

  useEffect(() => {
    const picked = new Set(selected.map((s) => s.index));
    const { ui, real } = seatColors({ stadium, scores, budget, colorMode, selected: picked, bands });
    sceneRef.current?.setColors(ui, real);
    sceneRef.current?.setRealisticBowl(colorMode === 'real');
  }, [sceneRef, stadium, scores, budget, colorMode, selected, bands]);

  /* ---------- actions ---------- */
  const findBest = () => {
    track('find_best_seats', { tickets, budget });
    const pick = bestGroup(stadium, scores, tickets, budget);
    if (!pick) {
      flash('No adjacent seats in that budget. Try a higher budget or fewer tickets.');
      return;
    }
    setSelected(pick.seats);
    const mid = pick.seats[Math.floor(pick.seats.length / 2)];
    setFocus(mid);
    sceneRef.current?.flyToSection(mid.sectionId, mid);
  };

  const enterSeatView = (seat: V2Seat) => {
    setFocus(seat);
    if (isPhoneLayout()) setPanelOpen(false);
    sceneRef.current?.enterSeat(seat);
  };

  /** Reframe the camera like the reference photo. Never changes the seat, so the score stays the same. */
  const matchPhoto = () => {
    const ref = focus && REF_VIEWS[focus.sectionId];
    if (ref) sceneRef.current?.setSeatLook(ref.fov, ref.yaw, ref.pitch);
  };

  const viewFromSeat = (seat: V2Seat) => {
    track('seat_view', { section: seat.sectionId });
    enterSeatView(seat);
    const ref = REF_VIEWS[seat.sectionId];
    if (ref) window.setTimeout(() => sceneRef.current?.setSeatLook(ref.fov, ref.yaw, ref.pitch), 30);
  };

  /** Someone typed a seat they have in mind: go straight to its view. */
  const showTypedSeat = (seat: V2Seat, askedFor: number) => {
    track('seat_check', { section: seat.sectionId });
    setSelected(groupAround(stadium, seat, tickets));
    viewFromSeat(seat);
    if (askedFor !== seat.seatNumber) {
      flash(`Our row ${seat.rowLabel} stops at seat ${seat.seatNumber}, so this is the closest view.`);
    }
  };

  useDevViewHook(stadium, (seat, look) => {
    enterSeatView(seat);
    window.setTimeout(() => sceneRef.current?.setSeatLook(look.fov, look.yaw, look.pitch), 50);
  });

  const closeCard = () => {
    setFocus(null);
    setSelected([]);
  };

  const backToStadium = useCallback(() => {
    setCompare('off');
    sceneRef.current?.exitSeat();
  }, [sceneRef]);

  /** Move to a neighbouring seat while in the seat view. */
  const step = useCallback(
    (dRow: number, dCol: number) => {
      if (!focus) return;
      const next = neighbour(stadium, focus, dRow, dCol);
      if (next === focus) return;
      setFocus(next);
      const group = next.onSale ? groupAround(stadium, next, tickets) : [];
      if (next.onSale) setSelected(group);
      sceneRef.current?.setPin(group);
      sceneRef.current?.enterSeat(next);
    },
    [sceneRef, stadium, focus, tickets],
  );

  useSeatViewKeys(mode === 'seat', step, backToStadium);

  /* ---------- the focused seat ---------- */
  const breakdown = useMemo(
    () => (focus ? detail(focus, preset, sun, preference) : null),
    [focus, preset, sun, preference],
  );
  const take = useMemo(
    () => (focus && breakdown ? verdict(focus, breakdown, preset) : null),
    [focus, breakdown, preset],
  );
  const section = focus ? stadium.sectionById.get(focus.sectionId)! : null;
  const details = focus && section && breakdown && take ? { seat: focus, section, breakdown, take } : null;
  const photo = section?.photo && photos.has(section.photo) ? section.photo : undefined;
  const box = focus?.boxNumber;
  const link = section ? bookingLink(match, tickets, box ? `${section.id}-${box}` : section.id) : undefined;
  const booking =
    link && section
      ? {
          ...link,
          area: box ? `${section.standId} ${section.boxName} ${box}` : section.label,
          opensOn: link.opensOn && stadium.sectionById.get(link.opensOn)?.label,
        }
      : undefined;

  return (
    <div className={`v2 mode-${mode} ${panelOpen ? 'panel-open' : ''} ${cardOpen ? 'card-open' : ''}`}>
      <div ref={hostRef} className="v2-canvas" />
      <TopBar match={match} />
      <PlannerPanel
        open={panelOpen}
        underCard={cardOpen}
        finder={<SeatFinder stadium={stadium} onFind={showTypedSeat} />}
        onToggle={() => setPanelOpen((open) => !open)}
        tickets={tickets}
        onTickets={setTickets}
        budget={budget}
        budgetRange={range}
        onBudget={setBudget}
        bands={bands}
        money={money}
        preference={preference}
        onPreference={setPreference}
        preset={preset}
        presets={presets}
        onPreset={setPresetId}
        onFindBest={findBest}
        sections={sections}
        stats={stats}
        photos={photos}
        activeSectionId={focus?.sectionId}
        onSection={(s) => {
          if (isPhoneLayout()) setPanelOpen(false);
          sceneRef.current?.flyToSection(s.id);
        }}
      />

      {mode === 'stadium' && (
        <Legend
          colorMode={colorMode}
          onColorMode={(next) => {
            track('color_mode', { mode: next });
            setColorMode(next);
          }}
          bands={bands}
          money={money}
          onReset={() => sceneRef.current?.resetBowl()}
        />
      )}
      {mode === 'stadium' && hover && (
        <HoverTip
          hover={hover}
          section={stadium.sectionById.get(hover.seat.sectionId)!}
          score={scores.total[hover.seat.index]}
          money={money}
        />
      )}
      {mode === 'stadium' && details && (
        <SeatCard
          {...details}
          selected={selected}
          photo={photo}
          money={money}
          booking={booking}
          onClose={closeCard}
          onView={() => viewFromSeat(details.seat)}
          onBook={() => track('booking_click', { section: details.seat.sectionId })}
        />
      )}
      {mode === 'seat' && details && (
        <SeatHud
          {...details}
          sun={scores.sun[details.seat.index]}
          preset={preset}
          money={money}
          onBack={backToStadium}
          onStep={step}
        >
          {photo && (
            <PhotoCompare
              photo={photo}
              label={details.section.label}
              mode={compare}
              onMode={setCompare}
              mix={mix}
              onMix={setMix}
              onMatchFraming={matchPhoto}
            />
          )}
        </SeatHud>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
