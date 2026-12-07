import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { STAND_DEFINITIONS, STAND_ORDER } from '../../data/chepaukData';
import { polarToWorld } from '../../engine/stadiumLayout';
import type { StandId, SunVectorInfo } from '../../types/stadium';
import { CHAIR_HIDE_DIST, Crowd } from '../crowd';
import type { Stadium, V2Seat } from '../seats';
import { buildStadiumArchitecture } from './architecture';
import { applyAtmosphere, type AtmosphereTargets } from './atmosphere';
import { disposeObjectTree } from './dispose';
import { buildFacades, buildPavilion, buildSigns } from './exterior';
import { buildField } from './field';
import { DEG } from './geometry';
import { buildCornerScreens, buildFloodlights } from './landmarks';
import { seatAtPoint } from './picking';
import { MAX_NEAR_CHAIRS, SeatInstances } from './seatInstances';
import { Sky } from './sky';
import { buildSurroundings } from './surroundings';

export type ViewMode = 'stadium' | 'seat';

export interface SceneCallbacks {
  onHover: (seat: V2Seat | null, x: number, y: number) => void;
  onPick: (seat: V2Seat) => void;
  onMode: (mode: ViewMode) => void;
}

/** Where a scripted camera is on one frame. */
export interface CameraPose {
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  fov: number;
}

interface Flight {
  t0: number;
  dur: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  fromFov: number;
  toFov: number;
  done?: () => void;
}

const BOWL_FOV = 42;
const SEAT_FOV = 64;
const PITCH_TARGET = new THREE.Vector3(0, 1.0, 0);
const SEAT_LOD_RADIUS_M = 68;
const BOWL_LOD_CAM_MAX_M = 280;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * The 3D view: owns the renderer, camera and input, and switches between the bowl overview and the first-person
 * seat view. Scenery is built by the sibling modules in this folder.
 */
export class StadiumScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(BOWL_FOV, 1, 1.5, 1200);
  private controls: OrbitControls;
  private seats: SeatInstances;
  private atmosphere: AtmosphereTargets;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private outputPass = new OutputPass();
  private envTex: THREE.Texture;
  private slabs: THREE.Mesh[] = [];
  private roofs = new THREE.Group();
  private labels = new THREE.Group();
  private crowd: Crowd;
  private hemi = new THREE.HemisphereLight(0xbfd4ff, 0x10141d, 0.9);
  private sunLight = new THREE.DirectionalLight(0xffffff, 0.6);
  private lastBowlLodStand: StandId | null = null;
  private bowlReal = false;
  private hazeNight = true;
  private hoverBox: THREE.LineSegments;
  private pin = new THREE.Group();
  private pulse = 0;
  private pinOn = false;
  private reserved = new Set<number>();
  private raycaster = new THREE.Raycaster();
  private flight: Flight | null = null;
  private raf = 0;
  private ro: ResizeObserver;
  private disposed = false;

  mode: ViewMode = 'stadium';
  private bowlPos = new THREE.Vector3();
  private bowlTarget = new THREE.Vector3();
  private seatPos = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private seatFov = SEAT_FOV;
  private drag: { x: number; y: number; moved: number; button: number } | null = null;
  private path: ((aspect: number) => CameraPose) | null = null;
  private pathRealistic = false;
  private autoRotate = true;
  private inset = { left: 0, right: 0, bottom: 0 };
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch: { d0: number; fov0: number } | null = null;

  /** Default bowl pose; pulled back on tall (phone) screens so the stand ring still fits. */
  private defaultPose(): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const aspect = (this.host.clientWidth || 1) / (this.host.clientHeight || 1);
    const k = aspect >= 1 ? 1 : 1 + (1 / aspect - 1) * 0.5;
    const target = new THREE.Vector3(0, 6, 0);
    const pos = new THREE.Vector3(-75, 255, 235).multiplyScalar(k);
    return { pos, target };
  }

  constructor(
    private host: HTMLElement,
    private stadium: Stadium,
    private cb: SceneCallbacks,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // the stands are static: re-render shadows only when the sun or roofs change
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    host.appendChild(this.renderer.domElement);

    // Bloom runs in seat view only: the bowl view keeps its heat-map colours exact (they are untonemapped on purpose).
    const w0 = host.clientWidth || 1;
    const h0 = host.clientHeight || 1;
    const rt = new THREE.WebGLRenderTarget(w0, h0, {
      type: THREE.HalfFloatType,
      samples: window.innerWidth < 820 ? 0 : 4,
    });
    this.composer = new EffectComposer(this.renderer, rt);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w0, h0), 0.5, 0.7, 0.82);

    this.scene.background = new THREE.Color(0x050914);
    this.scene.fog = new THREE.Fog(0x050914, 380, 950);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    pmrem.dispose();
    this.scene.add(this.hemi, this.sunLight, this.roofs, this.labels);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.outputPass);
    const sky = new Sky(this.scene);
    const sh = this.sunLight.shadow;
    const small = window.innerWidth < 820;
    sh.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    sh.camera.left = -170;
    sh.camera.right = 170;
    sh.camera.top = 170;
    sh.camera.bottom = -170;
    sh.camera.near = 20;
    sh.camera.far = 700;
    sh.bias = -0.0004;
    sh.normalBias = 0.6;
    this.scene.add(this.sunLight.target);

    const field = buildField(this.scene);
    const facades = buildFacades(this.scene);
    buildSigns(this.labels);
    const floodlights = buildFloodlights(this.scene);
    buildCornerScreens(this.scene);
    buildPavilion(this.scene);
    const { seaMat } = buildSurroundings(this.scene);
    this.seats = new SeatInstances(this.scene, stadium);
    const arch = buildStadiumArchitecture(this.scene, this.roofs, this.slabs, stadium);
    this.setRoofMode(true);
    this.crowd = new Crowd(this.scene);
    this.atmosphere = {
      scene: this.scene,
      renderer: this.renderer,
      bloom: this.bloom,
      hemi: this.hemi,
      sunLight: this.sunLight,
      sky,
      field,
      seaMat,
      facades,
      floodlights,
      arch,
    };

    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    this.hoverBox = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xffffff }));
    this.hoverBox.visible = false;
    this.scene.add(this.hoverBox);

    const coral = new THREE.MeshBasicMaterial({
      color: 0xff5c61,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
      toneMapped: false,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 6, 20), coral);
    cone.rotation.x = Math.PI;
    cone.position.y = 13;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0xff8a8d,
        transparent: true,
        opacity: 0.55,
        depthTest: false,
        toneMapped: false,
      }),
    );
    stem.position.y = 5;
    this.pin.add(cone, stem);
    this.pin.visible = false;
    this.pin.renderOrder = 10;
    this.scene.add(this.pin);

    this.camera.position.copy(this.defaultPose().pos);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 30;
    this.controls.maxDistance = 760;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.target.set(0, 8, 0);
    this.controls.zoomSpeed = 0.9;
    this.controls.addEventListener('start', () => {
      this.autoRotate = false;
    });
    this.controls.update();

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointerleave', this.onLeave);
    el.addEventListener('wheel', this.onWheel, { passive: false });

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    this.loop();
  }

  /**
   * Haze only thins the far city. Distances differ a lot between views (the bowl camera sits ~450 m out), so the bowl view
   * gets a much longer range, and daytime is kept clear: Chennai afternoons are bright, not smoggy.
   */
  private applyModeLook() {
    const fog = this.scene.fog as THREE.Fog;
    const seat = this.mode === 'seat';
    if (this.hazeNight) {
      fog.near = seat ? 260 : 700;
      fog.far = seat ? 900 : 2400;
    } else {
      fog.near = seat ? 500 : 1600;
      fog.far = seat ? 2200 : 6000;
    }
  }

  private updateBowlLod(force = false) {
    if (this.mode !== 'stadium' || !this.bowlReal) {
      if (this.lastBowlLodStand !== null) {
        this.lastBowlLodStand = null;
        this.seats.clearLod();
      }
      return;
    }
    const camDist = this.camera.position.length();
    if (camDist > BOWL_LOD_CAM_MAX_M) {
      if (this.lastBowlLodStand !== null) {
        this.lastBowlLodStand = null;
        this.seats.clearLod();
      }
      return;
    }
    let bestStand: StandId = 'D';
    let bestD = Infinity;
    for (const id of STAND_ORDER) {
      const s = STAND_DEFINITIONS[id];
      const mid = (s.startDeg + s.endDeg) / 2;
      const p = polarToWorld(95, mid, 12);
      const d = Math.hypot(p.x - this.camera.position.x, p.y - this.camera.position.y, p.z - this.camera.position.z);
      if (d < bestD) {
        bestD = d;
        bestStand = id;
      }
    }
    if (!force && bestStand === this.lastBowlLodStand) return;
    this.lastBowlLodStand = bestStand;
    const ids: number[] = [];
    for (const s of this.stadium.seats) {
      if (s.standId === bestStand) ids.push(s.index);
    }
    this.seats.applyLod(ids);
  }

  /* ---------- public API ---------- */

  setColors(ui: Float32Array, real: Float32Array) {
    this.seats.setColors(ui, real);
  }

  /** Optional architectural preview in bowl mode: solid shadow-casting roofs + lit chair colours. */
  setRealisticBowl(on: boolean) {
    this.bowlReal = on;
    if (this.mode === 'stadium') {
      this.setRoofMode(!on);
      this.shadowsDirty();
      this.seats.setRealism(on);
      this.updateBowlLod(true);
    }
  }

  setAtmosphere(sun: SunVectorInfo) {
    applyAtmosphere(this.atmosphere, sun);
    this.hazeNight = sun.isNight;
    this.applyModeLook();
    this.shadowsDirty();
  }

  private shadowsDirty() {
    this.renderer.shadowMap.needsUpdate = true;
  }

  setPin(seats: V2Seat[]) {
    this.pinOn = seats.length > 0;
    this.reserved = new Set(seats.map((s) => s.index));
    if (!seats.length) {
      this.pin.visible = false;
      return;
    }
    let x = 0;
    let y = 0;
    let z = 0;
    for (const s of seats) {
      x += s.x;
      y += s.y;
      z += s.z;
    }
    const n = seats.length;
    this.pin.position.set(x / n, y / n + 0.6, z / n);
    this.pin.visible = true;
  }

  setHover(seat: V2Seat | null) {
    if (!seat || this.mode === 'seat') {
      this.hoverBox.visible = false;
      return;
    }
    this.hoverBox.visible = true;
    this.hoverBox.position.set(seat.x, seat.y + 0.3, seat.z);
    this.hoverBox.rotation.set(0, -seat.angleDeg * DEG, 0);
    this.hoverBox.scale.set(Math.max(0.7, seat.seatWidthM * 1.5), 0.8, 0.8);
  }

  flyToSection(sectionId: string, focus?: V2Seat) {
    if (this.mode === 'seat') return;
    const g = this.stadium.geom.get(sectionId);
    if (!g) return;
    let end = g.endDeg;
    if (end < g.startDeg) end += 360;
    const mid = (g.startDeg + end) / 2;
    const rMid = g.r0 + (g.rows * g.depth) / 2;
    const hMid = g.h0 + (g.rows * g.rise) / 2;
    const target = focus ? { x: focus.x, y: focus.y, z: focus.z } : polarToWorld(rMid, mid, hMid);
    const camP = polarToWorld(30, mid + 180, 108);
    this.autoRotate = false;
    this.startFlight(
      new THREE.Vector3(camP.x, camP.y, camP.z),
      new THREE.Vector3(target.x, target.y, target.z),
      BOWL_FOV,
      1100,
    );
  }

  resetBowl() {
    if (this.mode === 'seat') return;
    const d = this.defaultPose();
    this.startFlight(d.pos, d.target, BOWL_FOV, 1100);
  }

  /** Bowl view: roofs are shown see-through (no shadows) so seat colours still read; seat view: solid, shadow-casting. */
  private setRoofMode(bowl: boolean) {
    this.roofs.visible = true;
    this.roofs.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.Material;
      mat.transparent = bowl;
      mat.opacity = bowl ? 0.42 : 1;
      mat.depthWrite = !bowl;
      mat.needsUpdate = true;
      m.castShadow = !bowl;
    });
  }

  enterSeat(seat: V2Seat) {
    const pos = new THREE.Vector3(seat.x, seat.eyeY + 0.05, seat.z);
    this.lastBowlLodStand = null;
    this.seats.clearLod();
    this.surroundSeat(seat);
    if (this.mode === 'stadium') {
      this.bowlPos.copy(this.camera.position);
      this.bowlTarget.copy(this.controls.target);
      this.mode = 'seat';
      this.applyModeLook();
      this.cb.onMode('seat');
      this.controls.enabled = false;
      this.yaw = 0;
      this.pitch = -0.09;
      this.hoverBox.visible = false;
      this.labels.visible = false;
      this.camera.near = 2.1;
      this.camera.updateProjectionMatrix();
      this.startFlight(pos, PITCH_TARGET.clone(), this.seatFov, 1500, () => {
        this.setRoofMode(false);
        this.shadowsDirty();
        this.seats.setRealism(true);
      });
    } else {
      this.startFlight(pos, PITCH_TARGET.clone(), this.seatFov, 520);
    }
    this.seatPos.copy(pos);
  }

  /** Draw spectators and detailed chairs around a seat. */
  private surroundSeat(seat: V2Seat) {
    this.crowd.update(this.stadium, seat, this.reserved, this.seats.seatMesh);
    const near: { id: number; d: number }[] = [];
    for (const s of this.stadium.seats) {
      const dx = s.x - seat.x;
      const dz = s.z - seat.z;
      if (Math.abs(dx) > SEAT_LOD_RADIUS_M || Math.abs(dz) > SEAT_LOD_RADIUS_M) continue;
      const d = Math.hypot(dx, s.y - seat.y, dz);
      if (d > SEAT_LOD_RADIUS_M) continue;
      if (d < CHAIR_HIDE_DIST && s !== seat && !this.reserved.has(s.index)) continue;
      near.push({ id: s.index, d });
    }
    near.sort((a, b) => a.d - b.d);
    this.seats.applyLod(near.slice(0, MAX_NEAR_CHAIRS).map((o) => o.id));
  }

  /** Dress the stadium for one scripted shot: lit or data colours, and optionally a populated seat. */
  stage(realistic: boolean, seat: V2Seat | null) {
    this.pathRealistic = realistic;
    this.autoRotate = false;
    this.controls.enabled = false;
    this.labels.visible = false;
    this.setRoofMode(!realistic);
    this.seats.setRealism(realistic);
    this.seats.clearLod();
    this.crowd.hide(this.seats.seatMesh);
    if (seat) this.surroundSeat(seat);
    this.camera.near = seat ? 2.1 : 1.5;
    this.shadowsDirty();
  }

  /** Hand the camera to a script, which is asked for a pose on every frame. */
  setCameraPath(path: (aspect: number) => CameraPose) {
    this.path = path;
  }

  exitSeat() {
    if (this.mode !== 'seat') return;
    this.setRoofMode(!this.bowlReal);
    this.shadowsDirty();
    this.seats.setRealism(this.bowlReal);
    this.seats.clearLod();
    this.crowd.hide(this.seats.seatMesh);
    this.camera.near = 1.5;
    this.camera.updateProjectionMatrix();
    this.labels.visible = true;
    this.yaw = 0;
    this.pitch = 0;
    this.startFlight(this.bowlPos.clone(), this.bowlTarget.clone(), BOWL_FOV, 1300, () => {
      this.mode = 'stadium';
      this.applyModeLook();
      this.controls.target.copy(this.bowlTarget);
      this.controls.enabled = true;
      this.controls.update();
      this.cb.onMode('stadium');
    });
  }

  /** Dev/compare helper: set the seat-view field of view and look direction. */
  setSeatLook(fov?: number, yaw = 0, pitch = 0) {
    if (fov) {
      this.seatFov = fov;
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.yaw = yaw;
    this.pitch = pitch;
  }

  pickAt(clientX: number, clientY: number): V2Seat | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this.slabs, false)[0];
    return hit ? seatAtPoint(this.stadium, hit.object.userData.sectionId as string, hit.point) : null;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointermove', this.onMove);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointerleave', this.onLeave);
    el.removeEventListener('wheel', this.onWheel);
    this.controls.dispose();
    this.seats.dispose();
    disposeObjectTree(this.scene);
    this.envTex.dispose();
    this.sunLight.shadow.dispose();
    this.bloom.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.host.removeChild(el);
  }

  /* ---------- internals ---------- */

  private startFlight(toPos: THREE.Vector3, toTarget: THREE.Vector3, toFov: number, dur: number, done?: () => void) {
    const fromTarget =
      this.mode === 'seat' && !this.flight
        ? PITCH_TARGET.clone()
        : this.flight
          ? this.currentTarget()
          : this.controls.target.clone();
    this.flight = {
      t0: performance.now(),
      dur,
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget,
      toTarget,
      fromFov: this.camera.fov,
      toFov,
      done,
    };
    this.controls.enabled = false;
  }

  private currentTarget(): THREE.Vector3 {
    const f = this.flight!;
    const t = ease(Math.min(1, (performance.now() - f.t0) / f.dur));
    return f.fromTarget.clone().lerp(f.toTarget, t);
  }

  private resize() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.composer.setSize(w, h);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.applyInset();
    if (this.autoRotate && this.mode === 'stadium' && !this.flight && this.controls) {
      this.camera.position.copy(this.defaultPose().pos);
      this.controls.update();
      this.updateBowlLod();
    }
  }

  /** Shift the rendered centre so the stadium sits in the space between UI panels. */
  setInsets(left: number, right: number, bottom = 0) {
    this.inset = { left, right, bottom };
    this.applyInset();
  }

  private applyInset() {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    const shift = (this.inset.left - this.inset.right) / 2;
    this.camera.setViewOffset(w, h, -shift, this.inset.bottom / 2, w, h);
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);

    if (this.path) {
      const { position, target, fov } = this.path(this.camera.aspect);
      this.camera.position.set(position.x, position.y, position.z);
      this.camera.lookAt(target.x, target.y, target.z);
      this.camera.fov = fov;
      this.camera.zoom = 1;
      this.camera.updateProjectionMatrix();
      // Data colours are drawn without tone mapping, so they match the key.
      if (this.pathRealistic) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.flight) {
      const f = this.flight;
      const t = ease(Math.min(1, (performance.now() - f.t0) / f.dur));
      this.camera.position.lerpVectors(f.fromPos, f.toPos, t);
      const target = f.fromTarget.clone().lerp(f.toTarget, t);
      this.camera.fov = f.fromFov + (f.toFov - f.fromFov) * t;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(target);
      if (t >= 1) {
        const done = f.done;
        this.flight = null;
        if (this.mode === 'stadium') {
          this.controls.target.copy(f.toTarget);
          this.controls.enabled = true;
          this.controls.update();
        }
        done?.();
      }
    } else if (this.mode === 'seat') {
      this.camera.position.copy(this.seatPos);
      this.camera.lookAt(PITCH_TARGET);
      this.camera.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), this.yaw);
      this.camera.rotateX(this.pitch);
    } else {
      if (this.autoRotate) {
        const a = 0.0016;
        const p = this.camera.position;
        const x = p.x * Math.cos(a) - p.z * Math.sin(a);
        const z = p.x * Math.sin(a) + p.z * Math.cos(a);
        p.x = x;
        p.z = z;
      }
      this.controls.update();
      this.updateBowlLod();
    }
    this.fitNarrowScreens();
    this.pin.visible = this.pinOn && this.mode === 'stadium';
    if (this.pin.visible) {
      this.pulse += 0.06;
      const k = 1 + Math.max(0, (this.camera.position.distanceTo(this.pin.position) - 80) / 90);
      this.pin.scale.setScalar(k * (1 + Math.sin(this.pulse) * 0.08));
    }
    if (this.mode === 'seat') this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  };

  /** On portrait screens, zoom the bowl view out far enough to show the whole stadium. */
  private fitNarrowScreens() {
    const zoom = this.mode === 'stadium' ? Math.max(0.62, Math.min(1, this.camera.aspect / 0.85)) : 1;
    if (Math.abs(this.camera.zoom - zoom) < 0.001) return;
    this.camera.zoom += (zoom - this.camera.zoom) * 0.12;
    this.camera.updateProjectionMatrix();
  }

  private onDown = (e: PointerEvent) => {
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2 && this.mode === 'seat') {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, fov0: this.seatFov };
    }
    this.drag = { x: e.clientX, y: e.clientY, moved: 0, button: e.button };
    this.renderer.domElement.setPointerCapture(e.pointerId);
  };

  private onMove = (e: PointerEvent) => {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size >= 2 && this.mode === 'seat') {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      this.seatFov = Math.max(32, Math.min(90, this.pinch.fov0 * (this.pinch.d0 / d)));
      this.camera.fov = this.seatFov;
      this.camera.updateProjectionMatrix();
      if (this.drag) this.drag.moved += 100;
      return;
    }
    if (this.drag) {
      const dx = e.clientX - this.drag.x;
      const dy = e.clientY - this.drag.y;
      this.drag.moved += Math.abs(dx) + Math.abs(dy);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
      if (this.mode === 'seat' && !this.flight) {
        this.yaw = Math.max(-1.3, Math.min(1.3, this.yaw + dx * 0.004));
        this.pitch = Math.max(-0.45, Math.min(0.55, this.pitch + dy * 0.003));
      }
      return;
    }
    if (this.mode === 'stadium' && !this.flight) {
      const seat = this.pickAt(e.clientX, e.clientY);
      this.setHover(seat);
      this.cb.onHover(seat, e.clientX, e.clientY);
    }
  };

  private onUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    const d = this.drag;
    this.drag = null;
    if (d && d.moved < 6 && d.button === 0 && this.mode === 'stadium' && !this.flight) {
      const seat = this.pickAt(e.clientX, e.clientY);
      if (seat) this.cb.onPick(seat);
    }
  };

  private onLeave = () => {
    this.setHover(null);
    this.cb.onHover(null, 0, 0);
  };

  private onWheel = (e: WheelEvent) => {
    if (this.mode !== 'seat') return;
    e.preventDefault();
    this.seatFov = Math.max(32, Math.min(90, this.seatFov + e.deltaY * 0.03));
    this.camera.fov = this.seatFov;
    this.camera.updateProjectionMatrix();
  };
}
