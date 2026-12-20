import { expect, test } from '@playwright/test';
import { createLabAudio } from '../src/lab-audio';

test('Lab 7 audio is lazy, loops smoothly and fades with the shared mix', () => {
  const targets: number[] = [];
  const destination = {};
  const source = {
    startCount: 0,
    start() { this.startCount++; },
    connect() { return {connect: (to: unknown) => expect(to).toBe(destination)}; },
    loop: false,
  };
  let samples: Float32Array | undefined;
  const context = {
    currentTime: 0,
    createBuffer: (_channels: number, length: number) => ({
      getChannelData: () => samples = new Float32Array(length),
    }),
    createBufferSource: () => source,
    createGain: () => ({
      gain: {
        value: 0,
        cancelScheduledValues() {},
        setTargetAtTime: (gain: number) => targets.push(gain),
      },
    }),
  };
  const setLabAudio = createLabAudio(context as unknown as AudioContext, destination as AudioNode);
  setLabAudio(0);
  expect(source.startCount).toBe(0);
  setLabAudio(.4);
  expect(source.startCount).toBe(1);
  expect(source.loop).toBe(true);
  expect(Math.abs(samples![0])).toBe(0);
  expect(Math.abs(samples!.at(-1)!)).toBe(0);
  expect(samples!.some(sample => Math.abs(sample) > .1)).toBe(true);
  expect(samples!.every(sample => Math.abs(sample) < 1)).toBe(true);
  setLabAudio(.4);
  setLabAudio(.035);
  setLabAudio(0);
  expect(source.startCount).toBe(1);
  expect(targets).toHaveLength(3);
  expect(Math.abs(targets[0] - .4)).toBeLessThan(.008);
  expect(Math.abs(targets[1] - .035)).toBeLessThan(.008);
  expect(targets[2]).toBe(0);
});
