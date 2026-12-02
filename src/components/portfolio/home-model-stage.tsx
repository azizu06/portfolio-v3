"use client";

import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { addAfterEffect, Canvas, type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { useRouter } from "next/navigation";
import * as THREE from "three";
import { LiquidPillNav } from "@/components/portfolio/liquid-pill-nav";
import type { PillNavItem } from "@/components/PillNav";
import { LabCanvasLifecycle } from "./lab-canvas-lifecycle";
import { LabLoader } from "./lab-loader";
import { StationHud } from "./station-hud";
import { useLabAssets } from "./use-lab-assets";

const MODEL_CENTER = new THREE.Vector3(
  3.978700399398805,
  0,
  -3.028443038463591,
);
const MODEL_SCALE = 0.46;
const MODEL_ROTATION_Y = THREE.MathUtils.degToRad(3);
const HOME_VIEW_TARGET = new THREE.Vector3(0.08, 0.74, -0.16);
const HOME_VIEW_POSITION = new THREE.Vector3(0.08, 1.2, 6.62);
const GLASS_MATERIAL_HINTS = ["szyb", "glass", "rura_glowna_szybka"];
const CONTROL_PANEL_MATERIAL = "panel_sterowania";
const TRANSPARENT_PRIORITY_HINTS = [...GLASS_MATERIAL_HINTS, "szafka"];

type LabHotspotId = "about" | "skills" | "projects" | "experience";

type LabHotspot = {
  id: LabHotspotId;
  label: string;
  detail: string;
  stationLabel: string;
  stationHint: string;
  href?: string;
  position: THREE.Vector3;
  anchorScale?: number;
  focusPosition: THREE.Vector3;
  focusTarget: THREE.Vector3;
};

function labPoint(x: number, y: number, z: number) {
  return new THREE.Vector3(x, y, z).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    MODEL_ROTATION_Y,
  );
}

const LAB_HOTSPOTS: LabHotspot[] = [
  {
    id: "about",
    label: "About",
    detail: "Incubator",
    stationLabel: "Incubator",
    stationHint: "About",
    href: "/about",
    position: labPoint(-0.45, 1.02, -0.91),
    anchorScale: 0.78,
    focusPosition: labPoint(-0.35, 1.02, 2.08),
    focusTarget: labPoint(-0.35, 0.92, -0.72),
  },
  {
    id: "skills",
    label: "Skills",
    detail: "Analysis bay",
    stationLabel: "Analysis Bay",
    stationHint: "Skills",
    href: "/skills",
    position: labPoint(-5.72, 1.37, -0.22),
    focusPosition: labPoint(-0.7, 0.88, -0.62),
    focusTarget: labPoint(-2.75, 0.66, -0.62),
  },
  {
    id: "projects",
    label: "Projects",
    detail: "Control panel",
    stationLabel: "Control Panel",
    stationHint: "Projects",
    href: "/projects",
    position: labPoint(3.18, 0.9, 0.64),
    anchorScale: 0.58,
    focusPosition: labPoint(0.92, 0.84, 0.64),
    focusTarget: labPoint(3.12, 0.78, 0.64),
  },
  {
    id: "experience",
    label: "Experience",
    detail: "Gate access",
    stationLabel: "Gate",
    stationHint: "Experience",
    href: "/experience",
    position: labPoint(1.85, 0.62, -1.5),
    anchorScale: 0.66,
    focusPosition: labPoint(1.98, 0.86, 1.18),
    focusTarget: labPoint(1.92, 0.82, -1.5),
  },
];

function subscribeToVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function isDocumentVisible() {
  return !document.hidden;
}

function easeSmooth(value: number) {
  return THREE.MathUtils.smootherstep(value, 0, 1);
}

function SciFiLabModel({
  model,
  onReady,
}: {
  model: THREE.Group;
  onReady: () => void;
}) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);

  useLayoutEffect(() => {
    model.traverse((object) => {
      const mesh = object as THREE.Mesh;

      if (!mesh.isMesh) {
        return;
      }

      mesh.castShadow = false;
      mesh.receiveShadow = false;

      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      const hasTransparentMaterial = materials.some(
        (material) =>
          Boolean(material?.transparent) ||
          (typeof material?.opacity === "number" && material.opacity < 1) ||
          Boolean(material && "alphaMap" in material && material.alphaMap),
      );
      const hasGlassMaterial = materials.some((material) => {
        const materialName = material?.name?.toLowerCase() ?? "";
        return GLASS_MATERIAL_HINTS.some((hint) => materialName.includes(hint));
      });
      const needsStableTransparentOrder = materials.some((material) => {
        const materialName = material?.name?.toLowerCase() ?? "";
        return TRANSPARENT_PRIORITY_HINTS.some((hint) =>
          materialName.includes(hint),
        );
      });

      const isTransmissive = materials.some(
        (material) => "transmission" in material && Number(material.transmission) > 0,
      );
      const bounds = mesh.geometry.boundingSphere;
      mesh.frustumCulled =
        !hasTransparentMaterial &&
        !hasGlassMaterial &&
        !isTransmissive &&
        bounds !== null &&
        bounds.radius >= 0 &&
        [bounds.radius, bounds.center.x, bounds.center.y, bounds.center.z].every(Number.isFinite);

      if (hasTransparentMaterial) {
        mesh.renderOrder = needsStableTransparentOrder ? 30 : 12;
      }

      materials.forEach((material) => {
        if (!material) {
          return;
        }

        material.needsUpdate = true;
        const materialName = material.name?.toLowerCase() ?? "";
        const isControlPanelMaterial = materialName === CONTROL_PANEL_MATERIAL;

        if ("envMapIntensity" in material) {
          material.envMapIntensity = 0.62;
        }

        material.side = isControlPanelMaterial
          ? THREE.FrontSide
          : THREE.DoubleSide;

        if (hasTransparentMaterial) {
          material.transparent = true;
          material.depthWrite = isControlPanelMaterial;
          material.depthTest = true;
          material.blending = THREE.NormalBlending;
          material.alphaTest = isControlPanelMaterial ? 0.12 : 0;

          if (isControlPanelMaterial) {
            material.polygonOffset = true;
            material.polygonOffsetFactor = -1;
            material.polygonOffsetUnits = -1;
          }

          if (hasGlassMaterial) {
            material.opacity = Math.min(material.opacity, 0.88);
          }

          if ("forceSinglePass" in material) {
            material.forceSinglePass = true;
          }
        }
      });
    });

    const frameBeforeModel = gl.info.render.frame;
    const unsubscribe = addAfterEffect(() => {
      if (gl.info.render.frame !== frameBeforeModel && gl.info.render.triangles > 0) {
        unsubscribe();
        onReady();
      }
    });

    invalidate();
    return unsubscribe;
  }, [gl, invalidate, model, onReady]);

  return (
    <group rotation={[0, MODEL_ROTATION_Y, 0]} scale={MODEL_SCALE}>
      <primitive
        object={model}
        position={[-MODEL_CENTER.x, 0, -MODEL_CENTER.z]}
      />
    </group>
  );
}

function CameraFocusMove({
  focus,
  onComplete,
}: {
  focus: LabHotspot;
  onComplete: () => void;
}) {
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(invalidate, [invalidate]);

  const startPosition = useRef<THREE.Vector3 | null>(null);
  const startQuaternion = useRef<THREE.Quaternion | null>(null);
  const endQuaternion = useRef<THREE.Quaternion | null>(null);
  const cameraPoint = useMemo(() => new THREE.Vector3(), []);
  const easedQuaternion = useMemo(() => new THREE.Quaternion(), []);
  const elapsed = useRef(0);
  const complete = useRef(false);

  useFrame(({ camera, invalidate }, delta) => {
    if (
      !startPosition.current ||
      !startQuaternion.current ||
      !endQuaternion.current
    ) {
      delta = 0;
      startPosition.current = camera.position.clone();
      startQuaternion.current = camera.quaternion.clone();

      const targetCamera = new THREE.PerspectiveCamera();
      targetCamera.position.copy(focus.focusPosition);
      targetCamera.lookAt(focus.focusTarget);
      endQuaternion.current = targetCamera.quaternion.clone();
    }

    elapsed.current += delta;
    const progress = easeSmooth(
      THREE.MathUtils.clamp(elapsed.current / 1.18, 0, 1),
    );

    cameraPoint.lerpVectors(
      startPosition.current,
      focus.focusPosition,
      progress,
    );
    camera.position.copy(cameraPoint);
    easedQuaternion
      .copy(startQuaternion.current)
      .slerp(endQuaternion.current, progress);
    camera.quaternion.copy(easedQuaternion);

    if (progress >= 1 && !complete.current) {
      complete.current = true;
      onComplete();
    }

    if (progress < 1) {
      invalidate();
    }
  });

  return null;
}

function CameraOverviewMove({ onComplete }: { onComplete: () => void }) {
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(invalidate, [invalidate]);

  const startPosition = useRef<THREE.Vector3 | null>(null);
  const startLookPoint = useRef<THREE.Vector3 | null>(null);
  const cameraPoint = useMemo(() => new THREE.Vector3(), []);
  const lookPoint = useMemo(() => new THREE.Vector3(), []);
  const elapsed = useRef(0);
  const complete = useRef(false);

  useFrame(({ camera, invalidate }, delta) => {
    if (!startPosition.current || !startLookPoint.current) {
      const direction = new THREE.Vector3();
      camera.getWorldDirection(direction);
      delta = 0;
      startPosition.current = camera.position.clone();
      startLookPoint.current = camera.position
        .clone()
        .add(direction.multiplyScalar(5));
    }

    elapsed.current += delta;
    const progress = easeSmooth(
      THREE.MathUtils.clamp(elapsed.current / 0.85, 0, 1),
    );

    cameraPoint.lerpVectors(startPosition.current, HOME_VIEW_POSITION, progress);
    lookPoint.lerpVectors(startLookPoint.current, HOME_VIEW_TARGET, progress);
    camera.position.copy(cameraPoint);
    camera.lookAt(lookPoint);

    if (progress >= 1 && !complete.current) {
      complete.current = true;
      onComplete();
    }

    if (progress < 1) {
      invalidate();
    }
  });

  return null;
}

function OverviewCamera({
  enabled,
  resetKey,
}: {
  enabled: boolean;
  resetKey: number;
}) {
  const settled = useRef(false);
  const lastResetKey = useRef(resetKey);

  useFrame(({ camera }) => {
    if (lastResetKey.current !== resetKey) {
      settled.current = false;
      lastResetKey.current = resetKey;
    }

    if (!enabled || settled.current) {
      return;
    }

    camera.position.copy(HOME_VIEW_POSITION);
    camera.lookAt(HOME_VIEW_TARGET);
    settled.current = true;
  });

  return null;
}

function SelectedHotspotAnchor({
  hotspot,
  onSelect,
}: {
  hotspot: LabHotspot | null;
  onSelect: (hotspot: LabHotspot) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const elapsed = useRef(0);

  useFrame(({ camera, invalidate }, delta) => {
    const group = groupRef.current;

    if (!group || !hotspot) {
      return;
    }

    elapsed.current += delta;
    const pulse = (hotspot.anchorScale ?? 1) *
      (1 + Math.sin(elapsed.current * 3.1) * 0.08);
    group.scale.setScalar(pulse);
    group.lookAt(camera.position);
    invalidate();
  });

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    document.body.style.cursor = "pointer";
  };

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    document.body.style.cursor = "";
  };

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();

    if (hotspot) {
      onSelect(hotspot);
    }
  };

  if (!hotspot) {
    return null;
  }

  const isProjectsAnchor = hotspot.id === "projects";
  const anchorColors = {
    light: isProjectsAnchor ? "#ffffff" : "#d9f7ff",
    ring: isProjectsAnchor ? "#dbeafe" : "#90ecff",
    outer: isProjectsAnchor ? "#eaf2ff" : "#7dd3fc",
  };

  return (
    <group
      ref={groupRef}
      position={hotspot.position}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      <pointLight color={anchorColors.outer} intensity={0.34} distance={0.8} />
      <mesh renderOrder={52}>
        <sphereGeometry args={[0.048, 24, 24]} />
        <meshBasicMaterial
          color={anchorColors.light}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
      <mesh renderOrder={51}>
        <torusGeometry args={[0.15, 0.006, 18, 72]} />
        <meshBasicMaterial
          color={anchorColors.ring}
          depthTest={false}
          transparent
          opacity={isProjectsAnchor ? 0.96 : 0.86}
          toneMapped={false}
        />
      </mesh>
      <mesh renderOrder={50}>
        <torusGeometry args={[0.24, 0.004, 18, 96]} />
        <meshBasicMaterial
          color={anchorColors.outer}
          depthTest={false}
          transparent
          opacity={isProjectsAnchor ? 0.54 : 0.28}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

function LabAssets({
  hotspot,
  onError,
  onReady,
  onSelect,
}: {
  hotspot: LabHotspot | null;
  onError: () => void;
  onReady: () => void;
  onSelect: (hotspot: LabHotspot) => void;
}) {
  const renderer = useThree((state) => state.gl);
  const assets = useLabAssets(renderer, onError);
  if (!assets) return null;

  return (
    <>
      <Environment map={assets.environment} environmentIntensity={0.52} />
      <SciFiLabModel model={assets.model} onReady={onReady} />
      <SelectedHotspotAnchor hotspot={hotspot} onSelect={onSelect} />
    </>
  );
}

function LabScene() {
  const router = useRouter();
  const isVisible = useSyncExternalStore(
    subscribeToVisibility,
    isDocumentVisible,
    () => true,
  );
  const [modelReady, setModelReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [focusMoveId, setFocusMoveId] = useState(0);
  const [targetHotspot, setTargetHotspot] = useState<LabHotspot | null>(null);
  const [focusedHotspot, setFocusedHotspot] = useState<LabHotspot | null>(null);
  const [labelReady, setLabelReady] = useState(false);
  const [overviewResetKey, setOverviewResetKey] = useState(0);
  const [returningHome, setReturningHome] = useState(false);
  const showRecoveryNav = loadFailed || (loadAttempt > 0 && !modelReady);

  const handleStationSelect = (hotspot: LabHotspot) => {
    if (targetHotspot?.id === hotspot.id || focusedHotspot?.id === hotspot.id) {
      return;
    }

    setReturningHome(false);
    setLabelReady(false);
    setFocusedHotspot(null);
    setTargetHotspot(hotspot);
    setFocusMoveId((current) => current + 1);
  };

  const handleNavSelect = (item: PillNavItem) => {
    const hotspot = LAB_HOTSPOTS.find((entry) => entry.href === item.href);

    if (!modelReady || !hotspot) {
      router.push(item.href);
      return;
    }

    handleStationSelect(hotspot);
  };

  const handleLoadError = useCallback(() => {
    setLoadFailed(true);
  }, []);

  const handleRetry = () => {
    setLoadFailed(false);
    setLoadAttempt((attempt) => attempt + 1);
  };

  const handleModelReady = useCallback(() => {
    setModelReady(true);
  }, []);

  const handleFocusComplete = () => {
    if (!targetHotspot) {
      return;
    }

    setFocusedHotspot(targetHotspot);
    setTargetHotspot(null);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setLabelReady(true);
      });
    });
  };

  const handleRouteSelect = (hotspot: LabHotspot) => {
    if (hotspot.href) {
      router.push(hotspot.href);
    }
  };

  const handleLogoReset = () => {
    setLabelReady(false);
    setTargetHotspot(null);
    setFocusedHotspot(null);
    setReturningHome(true);
  };

  const handleOverviewComplete = () => {
    setReturningHome(false);
    setOverviewResetKey((current) => current + 1);
  };

  return (
    <>
      <div
        data-lab-scene
        className={[
          "absolute inset-0 transition-[opacity,filter] duration-[350ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
          modelReady
            ? "opacity-100 blur-0"
            : "opacity-0 blur-[2px]",
        ].join(" ")}
        aria-hidden={!modelReady}
      >
        <Canvas
          frameloop={isVisible ? "demand" : "never"}
          camera={{
            position: [
              HOME_VIEW_POSITION.x,
              HOME_VIEW_POSITION.y,
              HOME_VIEW_POSITION.z,
            ],
            fov: 50,
            near: 0.1,
            far: 40,
          }}
          dpr={[1, 1.25]}
          gl={{
            antialias: false,
            alpha: false,
            powerPreference: "high-performance",
            transmissionResolutionScale: 0.5,
          }}
          performance={{ min: 0.55 }}
        >
          <LabCanvasLifecycle />
          <color attach="background" args={["#061427"]} />
          <fog attach="fog" args={["#061427", 6.2, 14]} />
          <OverviewCamera
            enabled={!targetHotspot && !focusedHotspot && !returningHome}
            resetKey={overviewResetKey}
          />
          {returningHome ? (
            <CameraOverviewMove onComplete={handleOverviewComplete} />
          ) : null}
          {targetHotspot ? (
            <CameraFocusMove
              key={focusMoveId}
              focus={targetHotspot}
              onComplete={handleFocusComplete}
            />
          ) : null}

          <ambientLight intensity={0.62} />
          <hemisphereLight args={["#c9e7ff", "#07101e", 1.45]} />
          <directionalLight position={[2.4, 4.8, 3.6]} intensity={2.15} />
          <pointLight
            position={[0.1, 1.12, 0.16]}
            intensity={3.8}
            color="#62d6ff"
          />
          <pointLight
            position={[-1.8, 0.9, 0.9]}
            intensity={1.45}
            color="#2f6fed"
          />
          <pointLight
            position={[2.3, 1.4, -0.9]}
            intensity={1.15}
            color="#8db7ff"
          />
          <pointLight
            position={[-2.6, 0.36, -2.2]}
            intensity={1.2}
            color="#62d6ff"
          />
          <pointLight
            position={[2.9, 0.36, 1.9]}
            intensity={0.9}
            color="#8db7ff"
          />

          {!loadFailed && (
            <LabAssets
              key={loadAttempt}
              hotspot={labelReady ? focusedHotspot : null}
              onError={handleLoadError}
              onReady={handleModelReady}
              onSelect={handleRouteSelect}
            />
          )}
        </Canvas>
      </div>

      {labelReady && focusedHotspot ? (
        <StationHud
          label={focusedHotspot.label}
          stationLabel={focusedHotspot.stationLabel}
          onSelect={() => handleRouteSelect(focusedHotspot)}
        />
      ) : null}

      <div className={`pointer-events-none fixed inset-x-0 top-0 px-5 py-8 sm:px-8 lg:px-10 ${showRecoveryNav ? "z-40" : "z-20"}`}>
        <div className="pointer-events-auto">
          <LiquidPillNav
            onItemSelect={handleNavSelect}
            onLogoSelect={handleLogoReset}
          />
        </div>
      </div>

      <LabLoader ready={modelReady} failed={loadFailed} onRetry={handleRetry} />
    </>
  );
}

export function HomeModelStage() {
  return (
    <main className="relative isolate h-[100dvh] w-full max-w-full overflow-hidden overscroll-none bg-[#061427] text-ice">
      <div className="fixed inset-0">
        <LabScene />
      </div>
    </main>
  );
}
