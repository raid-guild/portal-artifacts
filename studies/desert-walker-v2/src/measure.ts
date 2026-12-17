import { Mesh, Points, Texture, type Object3D, type WebGLRenderer } from 'three';

export interface FrameMetrics {
  drawCalls: number;
  triangles: number;
  estimatedTextureBytes: number;
  estimatedSceneTextureBytes: number;
  cpuRenderMs: number;
}

function textureBytes(root: Object3D) {
  const textures = new Set<Texture>();
  root.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof Points)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (material.isShaderMaterial) {
        for (const uniform of Object.values(material.uniforms) as {value: unknown}[]) {
          if (uniform.value instanceof Texture) textures.add(uniform.value);
        }
      }
      for (const value of Object.values(material)) {
        if (value instanceof Texture) textures.add(value);
      }
    }
  });

  return [...textures].reduce((total, texture) => {
    const { width, height } = texture.image as { width: number; height: number };
    let bytes = width * height * 4;
    if (texture.generateMipmaps) {
      let w = width;
      let h = height;
      while (w > 1 || h > 1) {
        w = Math.max(1, Math.floor(w / 2));
        h = Math.max(1, Math.floor(h / 2));
        bytes += w * h * 4;
      }
    }
    return total + bytes;
  }, 0);
}

export function measureFrames(canvas: HTMLCanvasElement, renderer: WebGLRenderer, model: Object3D, scene: Object3D) {
  const estimatedTextureBytes = textureBytes(model);
  const estimatedSceneTextureBytes = textureBytes(scene);
  return (cpuRenderMs: number, feedCalls = 0, feedTriangles = 0) => {
    const { calls, triangles } = renderer.info.render;
    const metrics: FrameMetrics = {
      drawCalls: calls + feedCalls, triangles: triangles + feedTriangles,
      estimatedTextureBytes, estimatedSceneTextureBytes, cpuRenderMs,
    };
    canvas.dataset.frameMetrics = JSON.stringify(metrics);
  };
}
