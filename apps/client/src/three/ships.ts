import * as THREE from "three";
import { ShipKind, shipLength } from "@battleships/protocol";
import { HULL } from "../components/ships";

export interface ShipModel {
  /** Points along +x (bow), centred on the origin, waterline at y = 0. */
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
}

const STEEL = "#8d99a8";
const DARK = "#434c5a";
const LIGHT = "#e3eaf2";

/** Hull outline from above: square stern, pointed bow. */
function hullGeometry(length: number, width: number, height: number) {
  const hl = length / 2;
  const hw = width / 2;
  const bow = Math.min(0.9, length * 0.32);
  const shape = new THREE.Shape();
  shape.moveTo(-hl, -hw);
  shape.lineTo(hl - bow, -hw);
  shape.lineTo(hl, 0);
  shape.lineTo(hl - bow, hw);
  shape.lineTo(-hl, hw);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2); // extrude upwards, outline lies flat
  return geo;
}

export function createShip(kind: ShipKind): ShipModel {
  const length = shipLength(kind) - 0.2;
  const accent = HULL[kind];
  const group = new THREE.Group();
  const cache = new Map<string, THREE.MeshStandardMaterial>();

  const mat = (color: string) => {
    let m = cache.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.65, metalness: 0.08 });
      cache.set(color, m);
    }
    return m;
  };

  const add = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, mat(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  /** Box sitting on `y`. */
  const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) =>
    add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z);
  const cyl = (r: number, h: number, color: string, x: number, y: number, z: number, seg = 7) =>
    add(new THREE.CylinderGeometry(r * 0.82, r, h, seg), color, x, y + h / 2, z);
  const turret = (x: number, y: number, z: number, scale = 1, barrels = 2) => {
    cyl(0.17 * scale, 0.1 * scale, STEEL, x, y, z);
    const gap = 0.07 * scale;
    for (let i = 0; i < barrels; i++) {
      const offset = barrels === 1 ? 0 : (i - (barrels - 1) / 2) * 2 * gap;
      box(0.52 * scale, 0.045 * scale, 0.045 * scale, DARK, x + 0.26 * scale, y + 0.07 * scale, z + offset);
    }
  };

  const hullFor = (width: number, height = 0.34) => {
    add(hullGeometry(length, width, height), STEEL, 0, -0.1, 0);
    add(hullGeometry(length * 0.92, width * 0.72, 0.22), "#2f3a4a", 0, -0.3, 0); // keel
  };
  const deckY = 0.24;

  if (kind === "submarine") {
    const r = 0.25;
    const body = length * 0.72;
    const hull = new THREE.CylinderGeometry(r, r, body, 8);
    hull.rotateZ(Math.PI / 2);
    add(hull, accent, 0, 0.02, 0);
    const bow = new THREE.ConeGeometry(r, 0.55, 8);
    bow.rotateZ(-Math.PI / 2);
    add(bow, accent, body / 2 + 0.27, 0.02, 0);
    const stern = new THREE.ConeGeometry(r, 0.45, 8);
    stern.rotateZ(Math.PI / 2);
    add(stern, STEEL, -body / 2 - 0.22, 0.02, 0);
    box(0.4, 0.3, 0.2, STEEL, 0.15, 0.2, 0); // conning tower
    box(0.03, 0.3, 0.03, DARK, 0.22, 0.45, 0); // periscope
    box(0.18, 0.02, 0.56, DARK, -body / 2 - 0.1, 0.02, 0); // dive planes
  } else if (kind === "carrier") {
    hullFor(0.74, 0.36);
    box(length * 0.97, 0.05, 0.94, accent, 0, deckY + 0.1, 0); // flight deck
    for (let i = 0; i < 6; i++) box(0.3, 0.012, 0.05, LIGHT, -length * 0.34 + i * 0.5, deckY + 0.15, 0);
    box(0.5, 0.42, 0.2, STEEL, -length * 0.1, deckY + 0.15, 0.36); // island
    box(0.32, 0.16, 0.17, LIGHT, -length * 0.1, deckY + 0.57, 0.36);
    box(0.035, 0.3, 0.035, DARK, -length * 0.1, deckY + 0.73, 0.36);
    for (const px of [length * 0.22, length * 0.36]) {
      box(0.3, 0.05, 0.07, LIGHT, px, deckY + 0.16, -0.18); // parked aircraft
      box(0.08, 0.02, 0.38, LIGHT, px + 0.03, deckY + 0.17, -0.18);
    }
  } else if (kind === "battleship") {
    hullFor(0.72);
    box(length * 0.9, 0.04, 0.62, accent, 0, deckY + 0.1, 0);
    turret(length * 0.3, deckY + 0.14, 0, 1, 3);
    turret(length * 0.12, deckY + 0.14, 0, 1, 3);
    turret(-length * 0.3, deckY + 0.14, 0, 1, 2);
    box(0.42, 0.28, 0.3, LIGHT, -length * 0.02, deckY + 0.14, 0);
    box(0.3, 0.22, 0.24, STEEL, -length * 0.02, deckY + 0.42, 0);
    box(0.04, 0.34, 0.04, DARK, -length * 0.02, deckY + 0.64, 0);
    cyl(0.11, 0.3, DARK, -length * 0.18, deckY + 0.14, 0);
  } else if (kind === "cruiser") {
    hullFor(0.6, 0.32);
    box(length * 0.9, 0.04, 0.5, accent, 0, deckY + 0.06, 0);
    turret(length * 0.3, deckY + 0.1, 0, 0.9, 2);
    turret(-length * 0.32, deckY + 0.1, 0, 0.9, 2);
    box(0.36, 0.24, 0.26, LIGHT, 0, deckY + 0.1, 0);
    box(0.26, 0.18, 0.2, STEEL, 0, deckY + 0.34, 0);
    cyl(0.09, 0.26, DARK, -length * 0.16, deckY + 0.1, 0);
  } else {
    // destroyer
    hullFor(0.5, 0.3);
    box(length * 0.9, 0.04, 0.4, accent, 0, deckY + 0.04, 0);
    turret(length * 0.26, deckY + 0.08, 0, 0.75, 1);
    box(0.3, 0.2, 0.22, LIGHT, -length * 0.02, deckY + 0.08, 0);
    box(0.03, 0.34, 0.03, DARK, -length * 0.02, deckY + 0.28, 0);
    cyl(0.07, 0.22, DARK, -length * 0.22, deckY + 0.08, 0);
  }

  return { group, materials: [...cache.values()] };
}

/** Translucent stand-in used while placing. */
export function createGhost(kind: ShipKind, valid: boolean): THREE.Group {
  const { group, materials } = createShip(kind);
  const ghost = new THREE.MeshBasicMaterial({
    color: valid ? "#3ddc84" : "#ff3b4e",
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.material = ghost;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
  });
  materials.forEach((m) => m.dispose());
  return group;
}
