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
const ENVIRONMENT_PATH =
  "https://raw.githack.com/pmndrs/drei-assets/456060a26bbeb8fdf79326f224b6d99b8bcce736/hdri/dikhololo_night_1k.hdr";

type LabAssets = { model: Group; environment: DataTexture };

async function loadLabModel(renderer: WebGLRenderer, signal: AbortSignal) {
  const response = await fetch(MODEL_PATH, { signal });
  if (!response.ok) {
    throw new Error(`Lab model request failed (${response.status})`);
  }

  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();

  const ktx2 = new KTX2Loader().setTranscoderPath("/basis/").detectSupport(renderer);
  const loader = new GLTFLoader()
    .setKTX2Loader(ktx2)
    .setMeshoptDecoder(
      typeof MeshoptDecoder === "function" ? MeshoptDecoder() : MeshoptDecoder,
    );

  try {
    const { scene } = await loader.parseAsync(bytes, LoaderUtils.extractUrlBase(MODEL_PATH));
    return scene;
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

export function useLabAssets(renderer: WebGLRenderer) {
  const [assets, setAssets] = useState<LabAssets>();
  const [error, setError] = useState<Error>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let model: Group | undefined;
    let environment: DataTexture | undefined;

    const loadingModel = loadLabModel(renderer, signal).then((loaded) => {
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
    }).catch((cause: unknown) => {
      if (!signal.aborted) {
        controller.abort();
        setError(cause instanceof Error ? cause : new Error(String(cause)));
      }
    });

    return () => {
      controller.abort();
      if (model) disposeLabModel(model);
      environment?.dispose();
    };
  }, [renderer]);

  if (error) throw error;
  return assets;
}
