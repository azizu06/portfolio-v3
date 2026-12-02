import { useLayoutEffect } from "react";
import { useThree } from "@react-three/fiber";

export function LabCanvasLifecycle() {
  const get = useThree((state) => state.get);

  useLayoutEffect(() => {
    const syncVisibility = () => {
      const { frameloop, internal, setFrameloop } = get();
      if (document.hidden) {
        internal.frames = 0;
        setFrameloop("never");
      } else if (frameloop === "never") {
        setFrameloop("demand");
      }
    };

    const { gl, invalidate } = get();
    const canvas = gl.domElement;
    const restoreFrame = () => invalidate();

    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    canvas.addEventListener("webglcontextrestored", restoreFrame);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      canvas.removeEventListener("webglcontextrestored", restoreFrame);
    };
  }, [get]);

  return null;
}
