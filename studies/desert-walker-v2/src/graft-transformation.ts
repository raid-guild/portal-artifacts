import { MathUtils, PerspectiveCamera, Vector3, type Object3D, type Scene, type WebGLRenderer } from 'three';
import type { addGraftEyes } from './graft-eyes';
import type { createGraftHeart } from './graft-heart';
import type { addGraftWitness } from './graft-witness';

type TransformationOptions = {
  renderer: WebGLRenderer;
  scene: Scene;
  walker: Object3D;
  heart: ReturnType<typeof createGraftHeart>;
  eyes: ReturnType<typeof addGraftEyes>;
  witness: ReturnType<typeof addGraftWitness>;
  low: boolean;
  reduced: boolean;
};

export function createGraftTransformation({ renderer, scene, walker, heart, eyes, witness, reduced }: TransformationOptions) {
  const camera = new PerspectiveCamera(40, 1, .09, 730);
  const eye = new Vector3();
  const target = new Vector3();
  const center = new Vector3();
  const forward = new Vector3();
  const { smoothstep, lerp } = MathUtils;

  function draw(seconds: number, aspect: number) {
    const bpm = lerp(70, 140, smoothstep(seconds, .2, 5));
    // The first contractions get closer together before the first look outside.
    const beat = (.29 + seconds * 1.1 + seconds ** 2 * .154) % 1;
    const shudder = smoothstep(seconds, .56, 2.66);
    const agitation = smoothstep(seconds, 3.14, 6.34);
    if (seconds < 2.9) {
      heart.update(seconds, beat, shudder, shudder * (1 - beat) ** 3, agitation, aspect, bpm);
      renderer.render(heart.scene, heart.camera);
      return;
    }

    const release = smoothstep(seconds, 4.55, 7.66);
    const recall = smoothstep(seconds, 10.66, 13.82);
    witness.pose(seconds, release * (1 - recall), agitation);
    eyes.update(seconds, 1, beat, agitation);
    if (seconds < 4.65) {
      eyes.focus.getWorldPosition(center);
      eyes.focus.localToWorld(forward.set(0, .04, 1)).sub(center).normalize();
      const pullIn = reduced ? 0 : smoothstep(seconds, 2.9, 4.65);
      const distance = (4.8 - .55 * pullIn) * Math.max(1, .72 / aspect);
      target.copy(center).addScaledVector(forward, -.31);
      target.y -= .29;
      eye.copy(center).addScaledVector(forward, distance);
      eye.x += forward.z * 1.2;
      eye.z -= forward.x * 1.2;
      eye.y += .42;
      camera.fov = 38;
    } else if (seconds < 9.1) {
      // Rise and unfold in one continuous shot. Keep the attached limb and its
      // eye cluster in view when it reaches the top of the arc.
      const approach = reduced ? .35 : smoothstep(seconds, 4.65, 9.1);
      const portrait = smoothstep(1.18 - aspect, 0, .67);
      eye.set(lerp(-11.5, -9.8, approach), 6.8 + (reduced ? 1.4 : release * 1.4), -14.2 - portrait * 8.5);
      target.set(-1.02 - release * 1.32, lerp(4.55, 6.05, release), -.10);
      walker.localToWorld(eye);
      walker.localToWorld(target);
      camera.fov = 40 + release * 8 + portrait * 10;
    } else if (seconds < 10.9 && !reduced) {
      // Briefly see the basin through the Witness before returning to the
      // original field of view. No synthetic zoom or abrupt handheld shake.
      const sweep = smoothstep(seconds, 9.1, 10.9);
      witness.focus.getWorldPosition(eye);
      forward.set(-1, -.14, lerp(-.39, .19, sweep)).normalize();
      walker.getWorldQuaternion(camera.quaternion);
      forward.applyQuaternion(camera.quaternion);
      target.copy(eye).addScaledVector(forward, 40);
      camera.fov = 57;
    } else {
      const swell = reduced ? .52 : smoothstep(seconds, 10.9, 18);
      // Keep the legs clear of the bottom crop as the camera widens into the
      // final view, where the ground trail can run out behind the silhouette.
      const portrait = smoothstep(1.22 - aspect, 0, .71);
      eye.set(lerp(-8.1, 1.2, swell), lerp(2.26, 4.54, swell), lerp(-16.7, -29.4, swell) - portrait * 9);
      target.set(lerp(.61, 2.5, swell), lerp(4.0, 3.56, swell), -.31);
      walker.localToWorld(eye);
      walker.localToWorld(target);
      camera.fov = lerp(36, 40, swell) + portrait * 11;
    }
    // A slightly level up vector keeps the basin horizon stable even when the
    // Walker is tilted far over the suspension on a dune.
    camera.position.copy(eye);
    camera.lookAt(target);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  return {
    draw,
    dispose() {
      witness.pose(0, 0, 0);
    },
  };
}
