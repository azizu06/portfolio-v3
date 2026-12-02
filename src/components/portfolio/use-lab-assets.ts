import { useEffect, useState } from "react";
import {
  EquirectangularReflectionMapping,
  LoaderUtils,
  type BufferGeometry,
  type DataTexture,
  type Group,
  type Material,
  type Mesh,
  Texture,
  type WebGLRenderer,
} from "three";
import { GLTFLoader, KTX2Loader, MeshoptDecoder, RGBELoader } from "three-stdlib";

const MODEL_PATH = "/models/sci-fi-lab-cutaway.glb";
const ENVIRONMENT_PATH = "/environment/dikhololo_night_1k.hdr";
const MODEL_CACHE_MS = 5 * 60_000;

let cachedModel: {
  model: Group;
  textureSupport: string;
  expiresAt: number;
  timeout: number;
} | undefined;

type LabAssets = { model: Group; environment: DataTexture };

async function loadLabModel(renderer: WebGLRenderer, signal: AbortSignal) {
  const response = await fetch(MODEL_PATH, { signal });
  if (!response.ok) {
    throw new Error(`Lab model request failed (${response.status})`);
  }

  signal.throwIfAborted();

  const ktx2 = new KTX2Loader() as KTX2Loader & { init(): Promise<void> };
  ktx2.setTranscoderPath("/basis/").detectSupport(renderer);
  const loader = new GLTFLoader()
    .setKTX2Loader(ktx2)
    .setMeshoptDecoder(
      typeof MeshoptDecoder === "function" ? MeshoptDecoder() : MeshoptDecoder,
    );

  try {
    const [modelData, transcoder] = await Promise.allSettled([
      response.arrayBuffer(),
      ktx2.init(),
    ]);
    if (modelData.status === "rejected") throw modelData.reason;
    if (transcoder.status === "rejected") throw transcoder.reason;
    signal.throwIfAborted();

    const { scene, parser } = await loader.parseAsync(
      modelData.value,
      LoaderUtils.extractUrlBase(MODEL_PATH),
    );

    try {
      const textures: unknown[] = await parser.getDependencies("texture");
      if (textures.some((texture) => !(texture instanceof Texture))) {
        throw new Error("Lab model contains textures that could not be decoded");
      }
      return scene;
    } catch (error) {
      disposeLabModel(scene);
      throw error;
    }
  } finally {
    ktx2.dispose();
  }
}

function disposeLabModel(model: Group) {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();

  model.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;

    geometries.add(mesh.geometry);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      materials.add(material);
    }
  });

  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) textures.add(value);
    }
    material.dispose();
  }
  textures.forEach((texture) => texture.dispose());
  geometries.forEach((geometry) => geometry.dispose());
}

function takeCachedModel(textureSupport: string | undefined) {
  if (!cachedModel || cachedModel.textureSupport !== textureSupport) return;

  const { model, expiresAt, timeout } = cachedModel;
  window.clearTimeout(timeout);
  cachedModel = undefined;
  if (performance.now() < expiresAt) return model;
}

function releaseLabModel(model: Group, textureSupport: string | undefined) {
  disposeLabModel(model);
  if (textureSupport === undefined) return;

  if (cachedModel) window.clearTimeout(cachedModel.timeout);
  cachedModel = {
    model,
    textureSupport,
    expiresAt: performance.now() + MODEL_CACHE_MS,
    timeout: window.setTimeout(() => {
      cachedModel = undefined;
    }, MODEL_CACHE_MS),
  };
}

export function useLabAssets(renderer: WebGLRenderer, onError: () => void) {
  const [assets, setAssets] = useState<LabAssets>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const textureSupport = renderer.getContext().getSupportedExtensions()?.sort().join(",");
    let model = takeCachedModel(textureSupport);
    let environment: DataTexture | undefined;

    const loadingModel = model
      ? Promise.resolve()
      : loadLabModel(renderer, signal).then((loaded) => {
          if (signal.aborted) {
            disposeLabModel(loaded);
          } else {
            model = loaded;
          }
        });

    const loadingEnvironment = new RGBELoader().loadAsync(ENVIRONMENT_PATH).then((loaded) => {
      if (signal.aborted) {
        loaded.dispose();
      } else {
        loaded.mapping = EquirectangularReflectionMapping;
        environment = loaded;
      }
    });

    Promise.all([loadingModel, loadingEnvironment]).then(() => {
      if (model && environment && !signal.aborted) {
        setAssets({ model, environment });
      }
    }).catch(() => {
      if (!signal.aborted) {
        controller.abort();
        onError();
      }
    });

    return () => {
      controller.abort();
      if (model) releaseLabModel(model, textureSupport);
      environment?.dispose();
    };
  }, [onError, renderer]);

  return assets;
}
