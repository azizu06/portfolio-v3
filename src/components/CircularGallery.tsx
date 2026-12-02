"use client";

import { useEffect, useRef } from "react";
import { Camera, Plane, Renderer, Transform, type OGLRenderingContext } from "ogl";
import {
  createPhotoTexture,
  createTextTexture,
  lerp,
  Media,
  type GalleryLabel,
  type GalleryPhoto,
  type PointerPosition,
  type ScreenSize,
  type ScrollState,
  type ViewportSize,
} from "./circular-gallery-media";
import styles from "./CircularGallery.module.css";

type GalleryItem = {
  image: string;
  text: string;
};

type CircularGalleryProps = {
  items?: GalleryItem[];
  bend?: number;
  textColor?: string;
  borderRadius?: number;
  font?: string;
  scrollSpeed?: number;
  scrollEase?: number;
  touchSensitivity?: number;
  desktopSensitivity?: number;
};

class CircularGalleryApp {
  private container: HTMLDivElement;
  private items?: GalleryItem[];
  private bend: number;
  private textColor: string;
  private borderRadius: number;
  private font: string;
  private scrollSpeed: number;
  private touchSensitivity: number;
  private desktopSensitivity: number;
  private scroll: ScrollState;
  private renderer!: Renderer;
  private gl!: OGLRenderingContext;
  private camera!: Camera;
  private scene!: Transform;
  private screen!: ScreenSize;
  private viewport!: ViewportSize;
  private planeGeometry!: Plane;
  private medias!: Media[];
  private raf = 0;
  private isDown = false;
  private start = 0;
  private pointer: PointerPosition = null;
  private snapTimeout = 0;
  private isOnscreen = false;
  private viewportObserver: IntersectionObserver;

  constructor(
    container: HTMLDivElement,
    {
      items,
      bend = 3,
      textColor = "#ffffff",
      borderRadius = 0.05,
      font = "600 30px Geist, sans-serif",
      scrollSpeed = 2,
      scrollEase = 0.05,
      touchSensitivity = 1,
      desktopSensitivity = 0.72,
    }: CircularGalleryProps = {},
  ) {
    this.container = container;
    this.items = items;
    this.bend = bend;
    this.textColor = textColor;
    this.borderRadius = borderRadius;
    this.font = font;
    this.scrollSpeed = scrollSpeed;
    this.touchSensitivity = touchSensitivity;
    this.desktopSensitivity = desktopSensitivity;
    this.scroll = { ease: scrollEase, current: 0, target: 0, last: 0 };

    this.createRenderer();
    this.createCamera();
    this.createScene();
    this.onResize();
    this.createGeometry();
    this.createMedias();
    this.setInitialScrollPosition();
    this.addEventListeners();
    this.viewportObserver = new IntersectionObserver(([entry]) => {
      this.isOnscreen = entry.isIntersecting;
      this.syncRendering();
    });
    this.viewportObserver.observe(container);
  }

  createRenderer() {
    this.renderer = new Renderer({
      alpha: true,
      antialias: true,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
    });
    this.gl = this.renderer.gl;
    this.gl.clearColor(0, 0, 0, 0);
    this.container.appendChild(this.gl.canvas);
  }

  createCamera() {
    this.camera = new Camera(this.gl);
    this.camera.fov = 45;
    this.camera.position.z = 20;
  }

  createScene() {
    this.scene = new Transform();
  }

  createGeometry() {
    this.planeGeometry = new Plane(this.gl);
  }

  createMedias() {
    const fallbackItems = [
      { image: "/assets/about-gallery/about-01.webp", text: "UCF" },
      { image: "/assets/about-gallery/about-02.webp", text: "Research" },
      { image: "/assets/about-gallery/about-03.webp", text: "Hackathons" },
    ];
    const galleryItems = this.items?.length ? this.items : fallbackItems;
    const photos = new Map<string, GalleryPhoto>();
    const labels = new Map<string, GalleryLabel>();
    const cards = galleryItems.map(({ image, text }) => {
      const photo = photos.get(image) ?? createPhotoTexture(this.gl, image);
      const label = labels.get(text) ?? createTextTexture(this.gl, text, this.font, this.textColor);
      photos.set(image, photo);
      labels.set(text, label);
      return { photo, label };
    });
    const wrappedCards = cards.concat(cards);

    this.medias = wrappedCards.map(({ photo, label }, index) =>
      new Media({
        geometry: this.planeGeometry,
        gl: this.gl,
        photo,
        label,
        index,
        length: wrappedCards.length,
        scene: this.scene,
        screen: this.screen,
        viewport: this.viewport,
        bend: this.bend,
        borderRadius: this.borderRadius,
        font: this.font,
      }),
    );
  }

  setInitialScrollPosition() {
    if (!this.medias?.[0]) return;

    const midpointIndex = Math.floor(this.medias.length / 2);
    const midpoint = this.medias[0].snapWidth * midpointIndex;

    this.scroll.current = midpoint;
    this.scroll.target = midpoint;
    this.scroll.last = midpoint;
    this.scroll.position = midpoint;
  }

  onTouchDown = (event: MouseEvent | TouchEvent) => {
    if (event instanceof MouseEvent) {
      this.updatePointerPosition(event);
    }
    this.isDown = true;
    this.scroll.position = this.scroll.current;
    this.start =
      "touches" in event ? event.touches[0]?.clientX ?? 0 : event.clientX;
  };

  onTouchMove = (event: MouseEvent | TouchEvent) => {
    if (event instanceof MouseEvent) {
      this.updatePointerPosition(event);
    }

    if (!this.isDown) return;

    const x =
      "touches" in event ? event.touches[0]?.clientX ?? 0 : event.clientX;
    const inputSensitivity =
      event instanceof MouseEvent ? this.desktopSensitivity : this.touchSensitivity;
    const distance =
      (this.start - x) * (this.scrollSpeed * 0.025 * inputSensitivity);
    this.scroll.target = (this.scroll.position ?? 0) + distance;
  };

  onTouchUp = () => {
    this.isDown = false;
    this.onCheck();
  };

  onMouseLeave = () => {
    this.pointer = null;
    this.onTouchUp();
  };

  updatePointerPosition(event: MouseEvent) {
    const rect = this.container.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width - 0.5) * this.viewport.width;
    const y = (0.5 - (event.clientY - rect.top) / rect.height) * this.viewport.height;

    this.pointer = { x, y };
  }

  onWheel = (event: WheelEvent) => {
    const delta = event.deltaY || event.detail;
    this.scroll.target +=
      (delta > 0 ? this.scrollSpeed : -this.scrollSpeed) *
      0.2 *
      this.desktopSensitivity;
    window.clearTimeout(this.snapTimeout);
    this.snapTimeout = window.setTimeout(() => this.onCheck(), 200);
  };

  onCheck() {
    if (!this.medias?.[0]) return;
    const width = this.medias[0].snapWidth;
    const itemIndex = Math.round(Math.abs(this.scroll.target) / width);
    const item = width * itemIndex;
    this.scroll.target = this.scroll.target < 0 ? -item : item;
  }

  onResize = () => {
    this.screen = {
      width: Math.max(this.container.clientWidth, 1),
      height: Math.max(this.container.clientHeight, 1),
    };
    this.renderer.setSize(this.screen.width, this.screen.height);
    this.camera.perspective({ aspect: this.screen.width / this.screen.height });

    const fov = (this.camera.fov * Math.PI) / 180;
    const height = 2 * Math.tan(fov / 2) * this.camera.position.z;
    const width = height * this.camera.aspect;

    this.viewport = { width, height };

    if (this.medias) {
      this.medias.forEach((media) =>
        media.onResize({ screen: this.screen, viewport: this.viewport }),
      );
    }
  };

  update = () => {
    this.scroll.current = lerp(
      this.scroll.current,
      this.scroll.target,
      this.scroll.ease,
    );
    const direction = this.scroll.current > this.scroll.last ? "right" : "left";
    this.medias?.forEach((media) =>
      media.update(this.scroll, direction, this.pointer),
    );
    this.renderer.render({ scene: this.scene, camera: this.camera });
    this.scroll.last = this.scroll.current;
    this.raf = window.requestAnimationFrame(this.update);
  };

  syncRendering = () => {
    if (this.isOnscreen && !document.hidden) {
      if (!this.raf) this.raf = window.requestAnimationFrame(this.update);
    } else {
      window.cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  };

  addEventListeners() {
    window.addEventListener("resize", this.onResize);
    document.addEventListener("visibilitychange", this.syncRendering);
    this.container.addEventListener("wheel", this.onWheel, { passive: true });
    this.container.addEventListener("mousedown", this.onTouchDown);
    this.container.addEventListener("mousemove", this.onTouchMove);
    this.container.addEventListener("mouseup", this.onTouchUp);
    this.container.addEventListener("mouseleave", this.onMouseLeave);
    this.container.addEventListener("touchstart", this.onTouchDown, {
      passive: true,
    });
    this.container.addEventListener("touchmove", this.onTouchMove, {
      passive: true,
    });
    this.container.addEventListener("touchend", this.onTouchUp);
    this.container.addEventListener("touchcancel", this.onTouchUp);
  }

  destroy() {
    this.viewportObserver.disconnect();
    this.isOnscreen = false;
    this.syncRendering();
    window.clearTimeout(this.snapTimeout);
    document.removeEventListener("visibilitychange", this.syncRendering);
    window.removeEventListener("resize", this.onResize);
    this.container.removeEventListener("wheel", this.onWheel);
    this.container.removeEventListener("mousedown", this.onTouchDown);
    this.container.removeEventListener("mousemove", this.onTouchMove);
    this.container.removeEventListener("mouseup", this.onTouchUp);
    this.container.removeEventListener("mouseleave", this.onMouseLeave);
    this.container.removeEventListener("touchstart", this.onTouchDown);
    this.container.removeEventListener("touchmove", this.onTouchMove);
    this.container.removeEventListener("touchend", this.onTouchUp);
    this.container.removeEventListener("touchcancel", this.onTouchUp);

    if (this.gl.canvas.parentNode) {
      this.gl.canvas.parentNode.removeChild(this.gl.canvas);
    }

    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

export default function CircularGallery({
  items,
  bend = 3,
  textColor = "#ffffff",
  borderRadius = 0.05,
  font = "600 30px Geist, sans-serif",
  scrollSpeed = 2,
  scrollEase = 0.05,
  touchSensitivity = 1,
  desktopSensitivity = 0.72,
}: CircularGalleryProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let app: CircularGalleryApp | undefined;
    let disposed = false;
    const nearViewport = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || disposed || app) return;

      nearViewport.disconnect();
      app = new CircularGalleryApp(container, {
        items,
        bend,
        textColor,
        borderRadius,
        font,
        scrollSpeed,
        scrollEase,
        touchSensitivity,
        desktopSensitivity,
      });
    }, { rootMargin: "800px 0px" });

    nearViewport.observe(container);
    return () => {
      disposed = true;
      nearViewport.disconnect();
      app?.destroy();
    };
  }, [
    items,
    bend,
    textColor,
    borderRadius,
    font,
    scrollSpeed,
    scrollEase,
    touchSensitivity,
    desktopSensitivity,
  ]);

  return <div className={styles.circularGallery} ref={containerRef} />;
}
