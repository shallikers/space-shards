import { ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Shape } from 'three';

/** How a menu item's button looks. Set from the tuning file. */
export interface ButtonLook {
  /** The button's face colour. */
  readonly face: number;
  /** The rim round it, and the rim of the chosen button. */
  readonly rim: number;
  readonly chosenRim: number;
  /** How much wider than its words the button is, either side, as a share of the words' height. */
  readonly padding: number;
  /** The button's height, as a share of the distance from one item to the next. */
  readonly height: number;
  /** The rim's width, in play-area units. */
  readonly rimWidth: number;
}

/** A rounded rectangle, centred on the origin. */
function roundedRectangle(width: number, height: number, radius: number): Shape {
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(radius, w, h);
  const shape = new Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);
  return shape;
}

/** Bevelled, so the button looks raised and catches the light. */
function raised(width: number, height: number, radius: number): ExtrudeGeometry {
  const bevel = Math.min(width, height) * 0.06;
  return new ExtrudeGeometry(roundedRectangle(width, height, radius), {
    depth: bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
}

/**
 * A raised button behind a menu item, so a finger can see what to press: a
 * face in the frame's purple with a rim round it, which brightens when the
 * item is chosen. It sits behind the item's words.
 */
export class ButtonPlate {
  readonly object = new Group();
  readonly #rim: MeshStandardMaterial;
  readonly #face: MeshStandardMaterial;
  readonly #geometries: ExtrudeGeometry[];
  readonly #look: ButtonLook;

  constructor(width: number, height: number, look: ButtonLook) {
    this.#look = look;
    this.#rim = new MeshStandardMaterial({ color: look.rim, roughness: 0.5, metalness: 0.1, flatShading: true });
    this.#face = new MeshStandardMaterial({ color: look.face, roughness: 0.6, metalness: 0.05, flatShading: true });
    const radius = height * 0.22;
    const rimGeometry = raised(width + look.rimWidth * 2, height + look.rimWidth * 2, radius + look.rimWidth);
    const faceGeometry = raised(width, height, radius);
    this.#geometries = [rimGeometry, faceGeometry];
    const rim = new Mesh(rimGeometry, this.#rim);
    rim.position.z = -1.0;
    const face = new Mesh(faceGeometry, this.#face);
    face.position.z = -0.8;
    this.object.add(rim, face);
  }

  /** Brighten the rim while the item is chosen. */
  setChosen(on: boolean): void {
    this.#rim.color.set(on ? this.#look.chosenRim : this.#look.rim);
  }

  dispose(): void {
    for (const geometry of this.#geometries) geometry.dispose();
    this.#rim.dispose();
    this.#face.dispose();
  }
}
