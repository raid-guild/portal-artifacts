import { Matrix4, Vector3, type Camera, type Object3D } from 'three';
import { radioMount } from './cockpit';
import { rearSpeaker } from './speaker';

const frontAnchor = new Vector3(.009, .022, .117).applyMatrix4(radioMount);
const rearAnchor = new Vector3(...rearSpeaker);
const hatchAnchor = new Vector3(-.30, 3.68, -1.06);

export function makeRadioMix(context: AudioContext, model: Object3D, camera: Camera) {
  const program = context.createGain();
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  const cameraSpace = new Matrix4();
  const point = new Vector3();

  function speaker(anchor: Vector3, level: number, source: AudioNode = program) {
    const input = context.createGain();
    input.channelCount = 1;
    input.channelCountMode = 'explicit';
    input.gain.value = 0;
    const pan = context.createStereoPanner();
    source.connect(input);
    input.connect(pan).connect(master);
    let gain = 0;
    let bearing = 0;
    let measuredGain = 0;
    let measuredPan = 0;
    return {
      input,
      measure(blend: number) {
        point.copy(anchor).applyMatrix4(cameraSpace);
        const distance = point.length();
        measuredGain = blend * level / (1 + distance * .32 + distance * distance * .13);
        measuredPan = .92 * point.x / Math.max(.3, Math.hypot(point.x, point.z));
        return measuredGain;
      },
      update(now: number, combinedGain: number) {
        const targetGain = measuredGain / Math.max(1, combinedGain);
        if (Math.abs(targetGain - gain) > .001 || (targetGain === 0 && gain !== 0)) {
          input.gain.setTargetAtTime(gain = targetGain, now, .065);
        }
        if (Math.abs(measuredPan - bearing) > .005) pan.pan.setTargetAtTime(bearing = measuredPan, now, .065);
      },
    };
  }

  const cockpit = speaker(frontAnchor, .95);
  const rear = speaker(rearAnchor, .47);
  const hatchFilter = context.createBiquadFilter();
  hatchFilter.type = 'lowpass';
  hatchFilter.frequency.value = 1200;
  hatchFilter.Q.value = Math.SQRT1_2;
  program.connect(hatchFilter);
  const hatch = speaker(hatchAnchor, .35, hatchFilter);
  return {
    program,
    click: cockpit.input,
    master,
    update(exposure: number) {
      camera.updateWorldMatrix(true, false);
      model.updateWorldMatrix(true, false);
      cameraSpace.multiplyMatrices(camera.matrixWorldInverse, model.matrixWorld);
      const now = context.currentTime;
      const cabin = 1 - exposure;
      const combinedGain = cockpit.measure(cabin) + rear.measure(cabin) + hatch.measure(exposure);
      cockpit.update(now, combinedGain);
      rear.update(now, combinedGain);
      hatch.update(now, combinedGain);
      return Math.min(1, combinedGain);
    },
  };
}
