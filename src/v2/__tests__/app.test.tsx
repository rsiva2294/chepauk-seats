// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SceneCallbacks } from '../scene/stadiumScene';
import { V2App } from '../V2App';

/** jsdom has no WebGL, so the UI is tested against a stand-in for the 3D scene. */
const scene = vi.hoisted(() => ({
  callbacks: null as unknown as SceneCallbacks,
  methods: {
    dispose: vi.fn(),
    setAtmosphere: vi.fn(),
    setPin: vi.fn(),
    setInsets: vi.fn(),
    setColors: vi.fn(),
    setRealisticBowl: vi.fn(),
    flyToSection: vi.fn(),
    resetBowl: vi.fn(),
    enterSeat: vi.fn(),
    exitSeat: vi.fn(),
    setSeatLook: vi.fn(),
  },
}));

vi.mock('../scene/stadiumScene', () => ({
  StadiumScene: class {
    constructor(_host: HTMLElement, _stadium: unknown, callbacks: SceneCallbacks) {
      scene.callbacks = callbacks;
      Object.assign(this, scene.methods);
    }
  },
}));

/** Stand-in for `Image`: reference photos either all load or never load. */
function stubImages(load: boolean) {
  vi.stubGlobal(
    'Image',
    class {
      onload: (() => void) | null = null;
      set src(_url: string) {
        if (load) queueMicrotask(() => this.onload?.());
      }
    },
  );
}

const button = (name: RegExp) => screen.getByRole('button', { name });
const thumbnails = () => [...document.querySelectorAll<HTMLElement>('.thumb')];

beforeEach(() => stubImages(false));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('planner', () => {
  it('shows stand letters, and no photo note, when reference photos are absent', () => {
    render(<V2App />);
    expect(thumbnails().length).toBeGreaterThan(0);
    expect(thumbnails().every((t) => t.textContent && !t.style.backgroundImage)).toBe(true);
    expect(screen.queryByText(/District reference images/)).toBeNull();
  });

  it('uses reference photos when they load', async () => {
    stubImages(true);
    await act(async () => {
      render(<V2App />);
    });
    expect(thumbnails().some((t) => t.style.backgroundImage.includes('/photos/'))).toBe(true);
    expect(screen.getByText(/District reference images/)).toBeTruthy();
  });

  it('keeps the party size between 1 and 6', () => {
    render(<V2App />);
    for (let i = 0; i < 10; i++) fireEvent.click(button(/More tickets/));
    expect(button(/Find my best 6 seats/)).toBeTruthy();
    for (let i = 0; i < 10; i++) fireEvent.click(button(/Fewer tickets/));
    expect(button(/Find my best seat/)).toBeTruthy();
  });

  it('switches the colour mode and its key', () => {
    render(<V2App />);
    fireEvent.click(button(/^Sun & shade$/));
    expect(screen.getByText('Direct sun')).toBeTruthy();
    fireEvent.click(button(/^3D look$/));
    expect(scene.methods.setRealisticBowl).toHaveBeenLastCalledWith(true);
  });
});

describe('seat flow', () => {
  it('finds seats, opens the seat view and leaves it with Escape', () => {
    render(<V2App />);
    fireEvent.click(button(/Find my best 2 seats/));
    expect(scene.methods.flyToSection).toHaveBeenCalledOnce();
    expect(screen.getByText(/\(\+1 beside\)/)).toBeTruthy();

    fireEvent.click(button(/View from this seat/));
    expect(scene.methods.enterSeat).toHaveBeenCalledOnce();
    act(() => scene.callbacks.onMode('seat'));
    expect(button(/Stadium/)).toBeTruthy();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(scene.methods.enterSeat).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(scene.methods.exitSeat).toHaveBeenCalledOnce();
  });

  it('links straight to the stand being looked at', () => {
    render(<V2App />);
    const view = (sectionId: string) => {
      fireEvent.change(screen.getByLabelText('Stand'), { target: { value: sectionId } });
      fireEvent.change(screen.getByLabelText('Seat number'), { target: { value: '5' } });
      fireEvent.click(button(/Show this view/));
    };
    view('E-lower');
    const direct = screen.getByRole('link', { name: /Book E Lower on District/ });
    expect(direct.getAttribute('href')).toContain('6ab6afdae37066e2ef544862');
    view('H-upper');
    const upper = screen.getByRole('link', { name: /Book H Upper on District/ });
    expect(upper.getAttribute('href')).toContain('6ab6c1f65205263f3f6921c9');
  });

  it("links to the seller's seat map with the ticket count", () => {
    render(<V2App />);
    fireEvent.click(button(/More tickets/));
    fireEvent.click(button(/Find my best 3 seats/));
    const link = screen.getByRole('link', { name: /on District|District's seat map/ });
    expect(new URL(link.getAttribute('href')!).searchParams.get('seat_count')).toBe('3');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('flies to a typed-in seat', () => {
    render(<V2App />);
    fireEvent.change(screen.getByLabelText('Stand'), { target: { value: 'C-lower' } });
    fireEvent.change(screen.getByLabelText('Row'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Seat number'), { target: { value: '12' } });
    fireEvent.click(button(/Show this view/));
    expect(scene.methods.enterSeat).toHaveBeenLastCalledWith(
      expect.objectContaining({ sectionId: 'C-lower', rowLabel: 'C', seatNumber: 12 }),
    );
  });

  it('shows the end of the row, and says so, when the number is past it', () => {
    render(<V2App />);
    fireEvent.change(screen.getByLabelText('Seat number'), { target: { value: '999' } });
    fireEvent.click(button(/Show this view/));
    expect(scene.methods.enterSeat).toHaveBeenCalledOnce();
    expect(screen.getByText(/stops at seat/)).toBeTruthy();
  });

  it('frees the 3D scene on unmount', () => {
    render(<V2App />).unmount();
    expect(scene.methods.dispose).toHaveBeenCalledOnce();
  });
});
