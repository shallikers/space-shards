import {
  AmbientLight,
  Color,
  DirectionalLight,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
} from 'three';

/** The playfield is always this many world units tall. Its width follows the window's shape. */
export const PLAYFIELD_HEIGHT = 20;

/**
 * The stage: the renderer, the scene, the camera and the lights.
 *
 * The camera looks straight down at the flat playfield with no perspective,
 * so a rock is the same size wherever it is. The view fits any window size.
 */
export class Stage {
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera();
  readonly renderer: WebGLRenderer;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene.background = new Color(0x000000);

    this.camera.position.set(0, 0, 50);
    this.camera.near = 0.1;
    this.camera.far = 100;

    // One main light from the upper left, towards the viewer, and a soft fill so shadowed faces still read.
    const key = new DirectionalLight(0xffffff, 3);
    key.position.set(-1, 1, 1.2);
    this.scene.add(key, new AmbientLight(0xffffff, 0.35));

    this.#fitToCanvas();
    new ResizeObserver(() => this.#fitToCanvas()).observe(canvas);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  #fitToCanvas(): void {
    const canvas = this.renderer.domElement;
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    this.renderer.setSize(width, height, false);

    const halfHeight = PLAYFIELD_HEIGHT / 2;
    const halfWidth = halfHeight * (width / height);
    this.camera.left = -halfWidth;
    this.camera.right = halfWidth;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.updateProjectionMatrix();
  }
}
