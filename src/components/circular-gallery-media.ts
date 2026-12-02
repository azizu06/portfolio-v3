import { Mesh, Plane, Program, Texture, type OGLRenderingContext, type Transform } from "ogl";

export type ScreenSize = {
  width: number;
  height: number;
};

export type ViewportSize = {
  width: number;
  height: number;
};

export type ScrollState = {
  ease: number;
  current: number;
  target: number;
  last: number;
  position?: number;
};

export type PointerPosition = {
  x: number;
  y: number;
} | null;

export function lerp(p1: number, p2: number, t: number) {
  return p1 + (p2 - p1) * t;
}

function getGalleryCardMetrics(screen: ScreenSize, viewport: ViewportSize) {
  if (screen.width < 640) {
    const width = viewport.width * 0.76;
    return {
      width,
      height: Math.min(viewport.height * 0.64, width * 1.28),
      gap: viewport.width * 0.08,
      titleOffset: 0.72,
    };
  }

  if (screen.width < 1024) {
    const width = viewport.width * 0.64;
    return {
      width,
      height: Math.min(viewport.height * 0.58, width * 0.86),
      gap: viewport.width * 0.1,
      titleOffset: 0.82,
    };
  }

  const scale = screen.height / 1500;

  return {
    width: (viewport.width * (1480 * scale)) / screen.width,
    height: (viewport.height * (1040 * scale)) / screen.height,
    gap: 0.72,
    titleOffset: 0.94,
  };
}

export function createTextTexture(
  gl: OGLRenderingContext,
  text: string,
  font = "600 30px Geist, sans-serif",
  color = "#ffffff",
) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Could not create gallery text canvas context.");
  }

  context.font = font;
  const metrics = context.measureText(text);
  const textWidth = Math.ceil(metrics.width);
  const fontSize = Number.parseInt(font.match(/(\d+)px/)?.[1] ?? "30", 10);
  const textHeight = Math.ceil(fontSize * 1.45);

  canvas.width = textWidth + 20;
  canvas.height = textHeight + 20;
  context.font = font;
  context.fillStyle = color;
  context.shadowColor = "transparent";
  context.shadowBlur = 0;
  context.textBaseline = "middle";
  context.textAlign = "center";
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new Texture(gl, { generateMipmaps: false });
  texture.image = canvas;

  return { texture, width: canvas.width, height: canvas.height };
}

export type GalleryLabel = ReturnType<typeof createTextTexture>;

export function createPhotoTexture(gl: OGLRenderingContext, src: string) {
  const texture = new Texture(gl, { generateMipmaps: true });
  const size = [1, 1];
  const image = new window.Image();

  image.crossOrigin = "anonymous";
  image.onload = () => {
    texture.image = image;
    size[0] = image.naturalWidth;
    size[1] = image.naturalHeight;
  };
  image.src = src;

  return { texture, size };
}

export type GalleryPhoto = ReturnType<typeof createPhotoTexture>;

class Title {
  mesh: Mesh;

  constructor(
    gl: OGLRenderingContext,
    scene: Transform,
    { texture, width, height }: GalleryLabel,
    font: string,
  ) {
    const geometry = new Plane(gl);
    const program = new Program(gl, {
      vertex: `
        attribute vec3 position;
        attribute vec2 uv;
        uniform mat4 modelViewMatrix;
        uniform mat4 projectionMatrix;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragment: `
        precision highp float;
        uniform sampler2D tMap;
        varying vec2 vUv;
        void main() {
          vec4 mask = texture2D(tMap, vUv);
          if (mask.a < 0.1) discard;
          gl_FragColor = vec4(vec3(1.0), mask.a);
        }
      `,
      uniforms: { tMap: { value: texture } },
      transparent: true,
    });

    this.mesh = new Mesh(gl, { geometry, program });
    const aspect = width / height;
    const textSize = Number.parseInt(font.match(/(\d+)px/)?.[1] ?? "144", 10);
    const textHeight = Math.max(0.8, (textSize / 144) * 1.18);
    const textWidth = textHeight * aspect;

    this.mesh.scale.set(textWidth, textHeight, 1);
    this.mesh.position.z = 0.03;
    this.mesh.setParent(scene);
  }

  update({
    x,
    y,
    cardHeight,
    rotation,
    titleOffset,
    renderOrder,
  }: {
    x: number;
    y: number;
    cardHeight: number;
    rotation: number;
    titleOffset: number;
    renderOrder: number;
  }) {
    this.mesh.position.x = x;
    this.mesh.position.y = y - cardHeight / 2 - titleOffset;
    this.mesh.rotation.z = rotation;
    this.mesh.renderOrder = renderOrder + 1;
  }
}

export class Media {
  private geometry: Plane;
  private gl: OGLRenderingContext;
  private index: number;
  private length: number;
  private scene: Transform;
  private screen: ScreenSize;
  private viewport: ViewportSize;
  private bend: number;
  private borderRadius: number;
  private title: Title;
  private extra = 0;
  private x = 0;
  private width = 0;
  private widthTotal = 0;
  private baseScaleX = 1;
  private baseScaleY = 1;
  private hoverScale = 1;
  private titleOffset = 0.94;

  plane!: Mesh;
  program!: Program;

  get snapWidth() {
    return this.width;
  }

  constructor({
    geometry,
    gl,
    photo,
    index,
    length,
    scene,
    screen,
    label,
    viewport,
    bend,
    borderRadius = 0,
    font,
  }: {
    geometry: Plane;
    gl: OGLRenderingContext;
    photo: GalleryPhoto;
    index: number;
    length: number;
    scene: Transform;
    screen: ScreenSize;
    label: GalleryLabel;
    viewport: ViewportSize;
    bend: number;
    borderRadius?: number;
    font: string;
  }) {
    this.geometry = geometry;
    this.gl = gl;
    this.index = index;
    this.length = length;
    this.scene = scene;
    this.screen = screen;
    this.viewport = viewport;
    this.bend = bend;
    this.borderRadius = borderRadius;
    this.createShader(photo);
    this.createMesh();
    this.title = new Title(gl, scene, label, font);
    this.onResize();
  }

  createShader({ texture, size }: GalleryPhoto) {
    this.program = new Program(this.gl, {
      depthTest: false,
      depthWrite: false,
      vertex: `
        precision highp float;
        attribute vec3 position;
        attribute vec2 uv;
        uniform mat4 modelViewMatrix;
        uniform mat4 projectionMatrix;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragment: `
        precision highp float;
        uniform vec2 uImageSizes;
        uniform vec2 uPlaneSizes;
        uniform sampler2D tMap;
        uniform float uBorderRadius;
        varying vec2 vUv;

        float roundedBoxSDF(vec2 p, vec2 b, float r) {
          vec2 d = abs(p) - b;
          return length(max(d, vec2(0.0))) + min(max(d.x, d.y), 0.0) - r;
        }

        void main() {
          vec2 ratio = vec2(
            min((uPlaneSizes.x / uPlaneSizes.y) / (uImageSizes.x / uImageSizes.y), 1.0),
            min((uPlaneSizes.y / uPlaneSizes.x) / (uImageSizes.y / uImageSizes.x), 1.0)
          );
          vec2 uv = vec2(
            vUv.x * ratio.x + (1.0 - ratio.x) * 0.5,
            vUv.y * ratio.y + (1.0 - ratio.y) * 0.5
          );
          vec4 color = texture2D(tMap, uv);
          float d = roundedBoxSDF(vUv - 0.5, vec2(0.5 - uBorderRadius), uBorderRadius);
          float alpha = 1.0 - smoothstep(-0.002, 0.002, d);
          gl_FragColor = vec4(color.rgb, alpha);
        }
      `,
      uniforms: {
        tMap: { value: texture },
        uPlaneSizes: { value: [0, 0] },
        uImageSizes: { value: size },
        uBorderRadius: { value: this.borderRadius },
      },
      transparent: true,
    });
  }

  createMesh() {
    this.plane = new Mesh(this.gl, {
      geometry: this.geometry,
      program: this.program,
    });
    this.plane.setParent(this.scene);
  }

  update(
    scroll: ScrollState,
    direction: "left" | "right",
    pointer: PointerPosition,
  ) {
    this.plane.position.x = this.x - scroll.current - this.extra;

    const x = this.plane.position.x;
    const halfWidth = this.viewport.width / 2;

    if (this.bend === 0) {
      this.plane.position.y = 0;
      this.plane.rotation.z = 0;
    } else {
      const bend = Math.abs(this.bend);
      const radius = (halfWidth * halfWidth + bend * bend) / (2 * bend);
      const effectiveX = Math.min(Math.abs(x), halfWidth);
      const arc = radius - Math.sqrt(radius * radius - effectiveX * effectiveX);

      this.plane.position.y = this.bend > 0 ? -arc : arc;
      this.plane.rotation.z =
        (this.bend > 0 ? -1 : 1) *
        Math.sign(x) *
        Math.asin(effectiveX / radius);
    }

    const isHovered = this.containsPointer(pointer);
    const targetScale = isHovered ? 1.055 : 1;
    this.hoverScale = lerp(this.hoverScale, targetScale, 0.12);
    const centerProminence = Math.max(
      0,
      10000 - Math.round(Math.abs(this.plane.position.x) * 1000),
    );
    this.plane.renderOrder = centerProminence;
    this.plane.scale.set(
      this.baseScaleX * this.hoverScale,
      this.baseScaleY * this.hoverScale,
      1,
    );
    this.title.update({
      x: this.plane.position.x,
      y: this.plane.position.y,
      cardHeight: this.baseScaleY * this.hoverScale,
      rotation: this.plane.rotation.z,
      titleOffset: this.titleOffset,
      renderOrder: centerProminence,
    });

    const planeOffset = this.plane.scale.x / 2;
    const viewportOffset = this.viewport.width / 2;
    const isBefore = this.plane.position.x + planeOffset < -viewportOffset;
    const isAfter = this.plane.position.x - planeOffset > viewportOffset;

    if (direction === "right" && isBefore) {
      this.extra -= this.widthTotal;
    }

    if (direction === "left" && isAfter) {
      this.extra += this.widthTotal;
    }
  }

  containsPointer(pointer: PointerPosition) {
    if (!pointer) return false;

    const halfWidth = this.baseScaleX / 2;
    const halfHeight = this.baseScaleY / 2;

    return (
      pointer.x >= this.plane.position.x - halfWidth &&
      pointer.x <= this.plane.position.x + halfWidth &&
      pointer.y >= this.plane.position.y - halfHeight &&
      pointer.y <= this.plane.position.y + halfHeight
    );
  }

  onResize({ screen, viewport }: { screen?: ScreenSize; viewport?: ViewportSize } = {}) {
    if (screen) this.screen = screen;
    if (viewport) this.viewport = viewport;

    const metrics = getGalleryCardMetrics(this.screen, this.viewport);

    this.baseScaleX = metrics.width;
    this.baseScaleY = metrics.height;
    this.titleOffset = metrics.titleOffset;
    this.plane.scale.set(
      this.baseScaleX * this.hoverScale,
      this.baseScaleY * this.hoverScale,
      1,
    );
    this.plane.program.uniforms.uPlaneSizes.value = [
      this.baseScaleX,
      this.baseScaleY,
    ];
    this.width = this.baseScaleX + metrics.gap;
    this.widthTotal = this.width * this.length;
    this.x = this.width * this.index;
  }
}
