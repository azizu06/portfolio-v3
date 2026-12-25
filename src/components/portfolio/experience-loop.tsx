"use client";

import { useEffect, useRef } from "react";

type ExperienceLoopProps = {
  src: string;
};

export function ExperienceLoop({ src }: ExperienceLoopProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let observer: IntersectionObserver | undefined;

    const stop = () => {
      observer?.disconnect();
      observer = undefined;
      video.pause();
      if (video.getAttribute("src")) {
        video.removeAttribute("src");
        video.load();
      }
    };

    const start = () => {
      if (observer) return;

      observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry?.isIntersecting) {
            video.pause();
            return;
          }

          if (video.getAttribute("src") !== src) {
            video.src = src;
          }

          void video.play().catch(() => {
            video.pause();
          });
        },
        { rootMargin: "200px 0px", threshold: 0.01 },
      );
      observer.observe(video);
    };

    const sync = () => {
      if (motionQuery.matches) stop();
      else start();
    };

    sync();
    motionQuery.addEventListener("change", sync);
    return () => {
      motionQuery.removeEventListener("change", sync);
      observer?.disconnect();
    };
  }, [src]);

  return (
    <video
      ref={videoRef}
      muted
      loop
      playsInline
      preload="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full object-contain object-center motion-reduce:hidden"
    />
  );
}
