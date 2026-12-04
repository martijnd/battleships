import * as THREE from "three";
import { BOARD_SIZE, PlacedShip, ShipKind, shipLength } from "@battleships/protocol";
import {
  BOTTOM,
  PEG_DROP_SECONDS,
  PITCH,
  SHELL_SECONDS,
  SHOT_STAGGER_SECONDS,
  SINK_SECONDS,
  TOP,
  WRECK_DELAY_SECONDS,
} from "./layout";
import { createGhost, createShip, ShipModel } from "./ships";

export interface Cell {
  x: number;
  y: number;
}
export type PegKind = "hit" | "miss";

export interface BoardHandlers {
  onHover(cell: Cell | null): void;
  onClick(cell: Cell): void;
  /** Called at the moments a sound belongs to, in step with the animation. */
  onSound?(sound: "launch" | "hit" | "miss" | "sink"): void;
}

const HALF = BOARD_SIZE / 2;
const clock = () => performance.now() / 1000;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutBack = (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
const easeInOut = (t: number) => t * t * (3 - 2 * t);
const easeOutBounce = (t: number) => {
  const n = 7.5625;
  const d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};
const cellCentre = (x: number, y: number) => new THREE.Vector3(x + 0.5 - HALF, 0, y + 0.5 - HALF);
const keyOf = (x: number, y: number) => `${x},${y}`;

interface ShipEntry {
  ship: PlacedShip;
  root: THREE.Group;
  visual: THREE.Group;
  model: ShipModel;
  baseColors: THREE.Color[];
  phase: number;
  spawnAt: number | null;
  sunk: boolean;
  sinkAt: number | null;
  sinkP: number;
  nextPuff: number;
}

interface PegEntry {
  group: THREE.Group;
  kind: PegKind;
  dropAt: number | null;
  flame?: THREE.Mesh;
  nextPuff: number;
}

type Effect = (now: number) => boolean; // returns true when finished

// Shared low-poly geometry
const GEO = {
  sphere: new THREE.IcosahedronGeometry(1, 0),
  smoke: new THREE.IcosahedronGeometry(1, 1),
  shell: new THREE.CylinderGeometry(0.045, 0.045, 0.6, 5),
  pegBody: new THREE.CylinderGeometry(0.07, 0.09, 0.3, 8),
  pegCap: new THREE.IcosahedronGeometry(0.1, 1),
  flame: new THREE.ConeGeometry(0.1, 0.3, 5),
  ring: new THREE.RingGeometry(0.3, 0.38, 28),
  splash: new THREE.ConeGeometry(0.16, 0.7, 6),
  spark: new THREE.TetrahedronGeometry(0.06),
};

export class BoardScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.OrthographicCamera;
  private cameraBase = new THREE.Vector3();
  private reticle: THREE.Group;
  private ghost: { key: string; group: THREE.Group } | null = null;

  private ships = new Map<ShipKind, ShipEntry>();
  private pegs = new Map<string, PegEntry>();
  private effects: Effect[] = [];
  private shipsInit = false;
  private shotsInit = false;

  private cursor: Cell | null = null;
  private interactive = false;
  private raf = 0;
  private disposed = false;
  private shakeUntil = 0;
  private shakeAmp = 0;
  private reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private hit = new THREE.Vector3();
  private lastHover: string | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private handlers: BoardHandlers
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.camera = new THREE.OrthographicCamera(-HALF, HALF, TOP, -BOTTOM, 0.1, 100);
    this.cameraBase.set(0, Math.sin(PITCH), Math.cos(PITCH)).multiplyScalar(30);
    this.camera.position.copy(this.cameraBase);
    this.camera.lookAt(0, 0, 0);

    this.buildScenery();
    this.reticle = this.buildReticle();
    this.scene.add(this.reticle);

    canvas.addEventListener("pointermove", this.onPointer);
    canvas.addEventListener("pointerdown", this.onPointer);
    canvas.addEventListener("pointerleave", this.onLeave);
    canvas.addEventListener("click", this.onClickEvent);

    this.raf = requestAnimationFrame(this.tick);
  }

  // ---------------------------------------------------------------- public

  resize(cssWidth: number, cssHeight: number) {
    this.renderer.setSize(cssWidth, cssHeight, false);
  }

  setInteractive(value: boolean) {
    this.interactive = value;
    this.canvas.style.cursor = value ? "crosshair" : "default";
    this.refreshReticle();
  }

  setCursor(cell: Cell | null) {
    this.cursor = cell;
    this.refreshReticle();
  }

  setShips(ships: PlacedShip[], sunk: ShipKind[]) {
    const instant = !this.shipsInit;
    this.shipsInit = true;
    const wanted = new Map(ships.map((s) => [s.kind, s]));

    for (const [kind, entry] of this.ships) {
      const w = wanted.get(kind);
      if (!w || w.x !== entry.ship.x || w.y !== entry.ship.y || w.orientation !== entry.ship.orientation) {
        this.scene.remove(entry.root);
        this.disposeObject(entry.root);
        this.ships.delete(kind);
      }
    }
    for (const ship of ships) {
      if (!this.ships.has(ship.kind)) this.ships.set(ship.kind, this.addShip(ship, !instant));
    }
    const now = clock();
    for (const [kind, entry] of this.ships) {
      const shouldSink = sunk.includes(kind);
      if (shouldSink && !entry.sunk) {
        entry.sunk = true;
        if (instant) entry.sinkP = 1;
        else entry.sinkAt = now + (entry.spawnAt !== null ? WRECK_DELAY_SECONDS : 0.05);
      } else if (!shouldSink && entry.sunk) {
        entry.sunk = false;
        entry.sinkAt = null;
        entry.sinkP = 0;
      }
    }
  }

  setShots(cells: Map<string, PegKind>) {
    const instant = !this.shotsInit;
    this.shotsInit = true;

    for (const [key, peg] of this.pegs) {
      if (!cells.has(key)) {
        this.scene.remove(peg.group);
        this.disposeObject(peg.group);
        this.pegs.delete(key);
      }
    }
    let index = 0;
    for (const [key, kind] of cells) {
      if (this.pegs.has(key)) continue;
      const [x, y] = key.split(",").map(Number);
      if (instant) this.addPeg(x, y, kind, false);
      else if (this.reduced) {
        // No shell flight to watch, but the result is still worth hearing.
        this.addPeg(x, y, kind, false);
        this.handlers.onSound?.(kind);
      } else this.launchShell(x, y, kind, index++ * SHOT_STAGGER_SECONDS);
    }
  }

  setGhost(ghost: { ship: PlacedShip; valid: boolean } | null) {
    if (!ghost) {
      this.clearGhost();
      this.refreshReticle();
      return;
    }
    const key = `${ghost.ship.kind}:${ghost.valid}`;
    if (this.ghost?.key !== key) {
      this.clearGhost();
      this.ghost = { key, group: createGhost(ghost.ship.kind, ghost.valid) };
      this.scene.add(this.ghost.group);
    }
    const root = this.ghost.group;
    this.placeRoot(root, ghost.ship);
    root.position.y = 0.05;
    this.refreshReticle();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener("pointermove", this.onPointer);
    this.canvas.removeEventListener("pointerdown", this.onPointer);
    this.canvas.removeEventListener("pointerleave", this.onLeave);
    this.canvas.removeEventListener("click", this.onClickEvent);
    this.disposeObject(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  // ------------------------------------------------------------- scenery

  private buildScenery() {
    const scene = this.scene;

    scene.add(new THREE.HemisphereLight(0xdcecff, 0x0b2a4a, 1.15));
    const sun = new THREE.DirectionalLight(0xfff0dc, 2.4);
    sun.position.set(-6, 11, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const cam = sun.shadow.camera;
    cam.left = -8;
    cam.right = 8;
    cam.top = 8;
    cam.bottom = -8;
    cam.near = 1;
    cam.far = 30;
    sun.shadow.bias = -0.0005;
    sun.shadow.radius = 3;
    scene.add(sun);

    // The board is a moulded plastic pegboard: a slab with a hole in every cell.
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD_SIZE, 0.5, BOARD_SIZE),
      new THREE.MeshStandardMaterial({ color: "#3d5c6d", roughness: 0.8, flatShading: true })
    );
    body.position.y = -0.3;
    scene.add(body);

    const geo = new THREE.PlaneGeometry(BOARD_SIZE, BOARD_SIZE, 16, 16);
    geo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: "#5d7f92",
        flatShading: true,
        roughness: 0.85,
        metalness: 0,
      })
    );
    water.name = "water";
    water.receiveShadow = true;
    scene.add(water);

    // A peg hole in the middle of every cell.
    const holes = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.09, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: "#1e2f39" }),
      BOARD_SIZE * BOARD_SIZE
    );
    const place = new THREE.Matrix4();
    for (let i = 0; i < BOARD_SIZE * BOARD_SIZE; i++) {
      place.makeTranslation((i % BOARD_SIZE) + 0.5 - HALF, 0.052, Math.floor(i / BOARD_SIZE) + 0.5 - HALF);
      holes.setMatrixAt(i, place);
    }
    scene.add(holes);

    const pts: number[] = [];
    for (let i = 0; i <= BOARD_SIZE; i++) {
      const p = i - HALF;
      pts.push(p, 0.05, -HALF, p, 0.05, HALF, -HALF, 0.05, p, HALF, 0.05, p);
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    scene.add(
      new THREE.LineSegments(
        gridGeo,
        new THREE.LineBasicMaterial({ color: 0x2b4250, transparent: true, opacity: 0.55 })
      )
    );
  }

  private buildReticle() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xf2b632 });
    const arm = (x: number, z: number, horizontal: boolean) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(horizontal ? 0.28 : 0.06, 0.03, horizontal ? 0.06 : 0.28), mat);
      m.position.set(x, 0, z);
      g.add(m);
    };
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        arm(sx * 0.37, sz * 0.43, true);
        arm(sx * 0.43, sz * 0.37, false);
      }
    }
    g.position.y = 0.08;
    g.visible = false;
    return g;
  }

  private refreshReticle() {
    const c = this.cursor;
    const show =
      this.interactive && !!c && !this.ghost && !this.pegs.has(keyOf(c.x, c.y)) && !this.pendingShot(c);
    this.reticle.visible = show;
    if (show && c) this.reticle.position.set(c.x + 0.5 - HALF, 0.08, c.y + 0.5 - HALF);
  }

  private pending = new Set<string>();
  private pendingShot = (c: Cell) => this.pending.has(keyOf(c.x, c.y));

  // ------------------------------------------------------------- ships

  private placeRoot(root: THREE.Object3D, ship: PlacedShip) {
    const len = shipLength(ship.kind);
    if (ship.orientation === "h") {
      root.position.set(ship.x + len / 2 - HALF, 0, ship.y + 0.5 - HALF);
      root.rotation.y = 0;
    } else {
      root.position.set(ship.x + 0.5 - HALF, 0, ship.y + len / 2 - HALF);
      root.rotation.y = Math.PI / 2; // bow points away from the camera
    }
  }

  private addShip(ship: PlacedShip, animate: boolean): ShipEntry {
    const model = createShip(ship.kind);
    const visual = new THREE.Group();
    visual.add(model.group);
    const root = new THREE.Group();
    root.add(visual);
    this.placeRoot(root, ship);
    this.scene.add(root);
    const entry: ShipEntry = {
      ship,
      root,
      visual,
      model,
      baseColors: model.materials.map((m) => m.color.clone()),
      phase: Math.random() * Math.PI * 2,
      spawnAt: animate && !this.reduced ? clock() : null,
      sunk: false,
      sinkAt: null,
      sinkP: 0,
      nextPuff: 0,
    };
    if (entry.spawnAt !== null) visual.scale.setScalar(0.001);
    return entry;
  }

  private updateShip(entry: ShipEntry, now: number) {
    const { visual } = entry;
    if (entry.spawnAt !== null) {
      const p = clamp01((now - entry.spawnAt) / 0.5);
      visual.scale.setScalar(Math.max(0.001, easeOutBack(p)));
      if (p >= 1) entry.spawnAt = null;
    }
    if (entry.sunk && entry.sinkAt !== null && now >= entry.sinkAt) {
      const before = entry.sinkP;
      entry.sinkP = this.reduced ? 1 : clamp01((now - entry.sinkAt) / SINK_SECONDS);
      if (before === 0 && entry.sinkP > 0) this.handlers.onSound?.("sink");
    }
    const e = easeInOut(entry.sinkP);
    const wobble = 0; // plastic pieces sit still in their holes
    const side = Math.sin(entry.phase) > 0 ? 1 : -1;
    visual.position.y = Math.sin(now * 1.3 + entry.phase) * 0.025 * wobble * (1 - e) - 0.27 * e;
    visual.rotation.x = Math.sin(now * 0.9 + entry.phase) * 0.03 * wobble * (1 - e) + side * 0.2 * e;
    visual.rotation.z = Math.cos(now * 1.1 + entry.phase) * 0.012 * wobble * (1 - e) - 0.1 * e;

    if (entry.sinkP > 0 || entry.model.materials[0].color.getHex() !== entry.baseColors[0].getHex()) {
      const k = 1 - 0.62 * e;
      entry.model.materials.forEach((m, i) => m.color.copy(entry.baseColors[i]).multiplyScalar(k));
    }
    if (entry.sinkP > 0 && entry.sinkP < 1 && now >= entry.nextPuff) {
      entry.nextPuff = now + 0.4;
      const p = entry.root.position;
      this.spawnSmoke(p.x + (Math.random() - 0.5) * 1.4, 0.35, p.z + (Math.random() - 0.5) * 0.6, 1);
    }
  }

  // ------------------------------------------------------------- shots

  private launchShell(x: number, y: number, kind: PegKind, delay: number) {
    const key = keyOf(x, y);
    this.pending.add(key);
    const to = cellCentre(x, y);
    const from = to.clone().add(new THREE.Vector3(-4, 10, -6));
    const dir = to.clone().sub(from).normalize();
    const mesh = new THREE.Mesh(GEO.shell, new THREE.MeshBasicMaterial({ color: 0xfff2c0 }));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    mesh.visible = false;
    this.scene.add(mesh);
    const start = clock() + delay;
    const duration = SHELL_SECONDS;

    this.effects.push((now) => {
      if (now < start) return false;
      const t = clamp01((now - start) / duration);
      if (!mesh.visible) this.handlers.onSound?.("launch");
      mesh.visible = true;
      mesh.position.lerpVectors(from, to, Math.pow(t, 1.7));
      if (t < 1) return false;
      this.scene.remove(mesh);
      (mesh.material as THREE.Material).dispose();
      this.pending.delete(key);
      this.impact(x, y, kind);
      return true;
    });
  }

  private impact(x: number, y: number, kind: PegKind) {
    const at = cellCentre(x, y);
    this.handlers.onSound?.(kind);
    if (kind === "hit") {
      this.explosion(at);
      this.shakeUntil = clock() + 0.3;
      this.shakeAmp = 0.07;
    } else {
      this.splash(at);
    }
    this.addPeg(x, y, kind, true);
    this.refreshReticle();
  }

  private addPeg(x: number, y: number, kind: PegKind, animate: boolean) {
    const key = keyOf(x, y);
    if (this.pegs.has(key)) return;
    const group = new THREE.Group();
    const color = kind === "hit" ? "#d62a2a" : "#f1ecdf";
    const material = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.35 });
    const body = new THREE.Mesh(GEO.pegBody, material);
    body.position.y = 0.15;
    const cap = new THREE.Mesh(GEO.pegCap, material);
    cap.position.y = 0.32;
    body.castShadow = cap.castShadow = true;
    group.add(body, cap);
    group.position.copy(cellCentre(x, y));
    group.position.y = 0.04;
    this.scene.add(group);

    const entry: PegEntry = { group, kind, dropAt: animate ? clock() : null, nextPuff: 0 };
    if (animate) group.position.y = 1;
    if (kind === "hit") {
      const flame = new THREE.Mesh(GEO.flame, new THREE.MeshBasicMaterial({ color: 0xffa21a }));
      flame.position.set(0, 0.62, 0);
      group.add(flame);
      entry.flame = flame;
    }
    this.pegs.set(key, entry);
  }

  private updatePeg(peg: PegEntry, now: number) {
    if (peg.dropAt !== null) {
      const p = clamp01((now - peg.dropAt) / PEG_DROP_SECONDS);
      peg.group.position.y = 0.04 + (1 - easeOutBounce(p)) * 0.95;
      if (p >= 1) peg.dropAt = null;
    }
    if (peg.kind === "hit" && peg.dropAt === null && !this.reduced) {
      if (peg.flame) {
        const f = 0.85 + Math.sin(now * 17 + peg.group.position.x * 5) * 0.18;
        peg.flame.scale.set(f, 0.9 + Math.sin(now * 11 + peg.group.position.z * 7) * 0.25, f);
      }
      if (now >= peg.nextPuff) {
        peg.nextPuff = now + 0.5 + Math.random() * 0.25;
        const p = peg.group.position;
        this.spawnSmoke(p.x, 0.75, p.z, 1);
      }
    }
  }

  // ------------------------------------------------------------- effects

  private spawnSmoke(x: number, y: number, z: number, size: number) {
    const material = new THREE.MeshBasicMaterial({ color: 0x59616f, transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(GEO.smoke, material);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(0.001);
    this.scene.add(mesh);
    const born = clock();
    const life = 1.7;
    const drift = (Math.random() - 0.3) * 0.25;
    this.effects.push((now) => {
      const t = (now - born) / life;
      if (t >= 1) {
        this.scene.remove(mesh);
        material.dispose();
        return true;
      }
      mesh.position.set(x + drift * t * 2 + t * 0.5, y + t * 1.2, z - t * 0.2);
      mesh.scale.setScalar((0.08 + t * 0.16) * size);
      material.opacity = (1 - t) * 0.22;
      return false;
    });
  }

  private ringEffect(at: THREE.Vector3, color: number, grow: number, life: number) {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(GEO.ring, material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(at.x, 0.07, at.z);
    this.scene.add(ring);
    const born = clock();
    this.effects.push((now) => {
      const t = (now - born) / life;
      if (t >= 1) {
        this.scene.remove(ring);
        material.dispose();
        return true;
      }
      ring.scale.setScalar(0.4 + t * grow);
      material.opacity = (1 - t) * 0.9;
      return false;
    });
  }

  private explosion(at: THREE.Vector3) {
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, depthWrite: false });
    const core = new THREE.Mesh(GEO.sphere, coreMat);
    core.position.set(at.x, 0.35, at.z);
    this.scene.add(core);

    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xf2b632, transparent: true });
    const sparks = Array.from({ length: 14 }, () => {
      const mesh = new THREE.Mesh(GEO.spark, sparkMat);
      mesh.position.set(at.x, 0.3, at.z);
      const a = Math.random() * Math.PI * 2;
      const speed = 1.4 + Math.random() * 1.6;
      const v = new THREE.Vector3(Math.cos(a) * speed, 2 + Math.random() * 2.5, Math.sin(a) * speed);
      this.scene.add(mesh);
      return { mesh, v };
    });

    this.ringEffect(at, 0xf2b632, 3.2, 0.5);
    for (let i = 0; i < 3; i++) this.spawnSmoke(at.x + (Math.random() - 0.5) * 0.3, 0.4, at.z, 1.6);

    const born = clock();
    let last = born;
    const life = 0.65;
    this.effects.push((now) => {
      const t = (now - born) / life;
      const dt = Math.min(0.05, now - last);
      last = now;
      if (t >= 1) {
        this.scene.remove(core);
        coreMat.dispose();
        sparks.forEach((s) => this.scene.remove(s.mesh));
        sparkMat.dispose();
        return true;
      }
      core.scale.setScalar(0.2 + Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * 0.6);
      coreMat.opacity = Math.max(0, 1 - t * 1.4);
      sparkMat.opacity = 1 - t;
      for (const s of sparks) {
        s.v.y -= 9 * dt;
        s.mesh.position.addScaledVector(s.v, dt);
        s.mesh.rotation.x += dt * 9;
        s.mesh.rotation.y += dt * 7;
      }
      return false;
    });
  }

  private splash(at: THREE.Vector3) {
    this.ringEffect(at, 0xffffff, 3.4, 0.8);
    this.ringEffect(at, 0xbfeaff, 2, 0.55);

    const colMat = new THREE.MeshBasicMaterial({ color: 0xeaf8ff, transparent: true, depthWrite: false });
    const column = new THREE.Mesh(GEO.splash, colMat);
    column.position.set(at.x, 0, at.z);
    this.scene.add(column);

    const dropMat = new THREE.MeshBasicMaterial({ color: 0xdff4ff });
    const drops = Array.from({ length: 10 }, () => {
      const mesh = new THREE.Mesh(GEO.sphere, dropMat);
      mesh.scale.setScalar(0.045 + Math.random() * 0.03);
      mesh.position.set(at.x, 0.2, at.z);
      const a = Math.random() * Math.PI * 2;
      const speed = 0.5 + Math.random() * 0.9;
      const v = new THREE.Vector3(Math.cos(a) * speed, 2.2 + Math.random() * 1.8, Math.sin(a) * speed);
      this.scene.add(mesh);
      return { mesh, v };
    });

    const born = clock();
    let last = born;
    const life = 0.9;
    this.effects.push((now) => {
      const t = (now - born) / life;
      const dt = Math.min(0.05, now - last);
      last = now;
      if (t >= 1) {
        this.scene.remove(column);
        colMat.dispose();
        drops.forEach((d) => this.scene.remove(d.mesh));
        dropMat.dispose();
        return true;
      }
      const rise = Math.sin(Math.min(1, t * 2.2) * Math.PI);
      column.scale.set(1 - t * 0.4, 0.05 + rise, 1 - t * 0.4);
      column.position.y = 0.35 * rise;
      colMat.opacity = Math.max(0, 1 - t * 1.3);
      for (const d of drops) {
        d.v.y -= 9 * dt;
        d.mesh.position.addScaledVector(d.v, dt);
        d.mesh.visible = d.mesh.position.y > 0.02;
      }
      return false;
    });
  }

  // ------------------------------------------------------------- input

  private cellAt(e: MouseEvent): Cell | null {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
    if (!this.ray.ray.intersectPlane(this.plane, this.hit)) return null;
    const x = Math.floor(this.hit.x + HALF);
    const y = Math.floor(this.hit.z + HALF);
    return x >= 0 && y >= 0 && x < BOARD_SIZE && y < BOARD_SIZE ? { x, y } : null;
  }

  private hover(cell: Cell | null) {
    const key = cell ? keyOf(cell.x, cell.y) : null;
    if (key === this.lastHover) return;
    this.lastHover = key;
    this.handlers.onHover(cell);
  }

  private onPointer = (e: PointerEvent) => this.hover(this.cellAt(e));
  private onLeave = () => this.hover(null);
  private onClickEvent = (e: MouseEvent) => {
    const cell = this.cellAt(e);
    if (!cell) return;
    this.hover(cell);
    this.handlers.onClick(cell);
  };

  private clearGhost() {
    if (!this.ghost) return;
    this.scene.remove(this.ghost.group);
    this.disposeObject(this.ghost.group);
    this.ghost = null;
  }

  // ------------------------------------------------------------- loop

  private tick = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    if (document.hidden) return;
    const now = clock();

    for (const entry of this.ships.values()) this.updateShip(entry, now);
    for (const peg of this.pegs.values()) this.updatePeg(peg, now);
    // Effects may spawn more effects while running, so rebuild the list.
    const running = this.effects;
    this.effects = [];
    for (const fx of running) if (!fx(now)) this.effects.push(fx);

    if (this.reticle.visible) this.reticle.scale.setScalar(1 + Math.sin(now * 6) * 0.05);

    if (now < this.shakeUntil) {
      const k = (this.shakeUntil - now) * this.shakeAmp * 3;
      this.camera.position.set(
        this.cameraBase.x + (Math.random() - 0.5) * k,
        this.cameraBase.y + (Math.random() - 0.5) * k,
        this.cameraBase.z
      );
    } else if (this.camera.position.x !== this.cameraBase.x || this.camera.position.y !== this.cameraBase.y) {
      this.camera.position.copy(this.cameraBase);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private disposeObject(obj: THREE.Object3D) {
    obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh && !(o as THREE.LineSegments).isLineSegments) return;
      const shared = Object.values(GEO).includes(mesh.geometry as never);
      if (!shared) mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => m.dispose());
    });
  }
}
