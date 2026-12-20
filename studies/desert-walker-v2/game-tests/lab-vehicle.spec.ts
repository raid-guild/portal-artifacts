import {expect,test} from '@playwright/test';
import {sites} from '../src/chapter';
import {avoidLandmarks} from '../src/discovery';
import {createNavigation} from '../src/navigation';

const lab = sites.lab;
const point = (x:number, z:number) => ({x:lab.x+x, z:lab.z+z});

test('one long stride cannot cross Lab 7 from its entrance or hangar corners', () => {
  const front = avoidLandmarks(point(0,35),point(0,-35));
  expect(front.z - lab.z).toBeCloseTo(22.75,6);
  expect(front.z - lab.z).toBeLessThan(lab.radius);
  for (const x of [-9,9]) {
    const rear = avoidLandmarks(point(x,-45),point(x,45));
    expect(rear.z - lab.z).toBeCloseTo(-25.85,6);
  }
});

test('continuous steering can turn alongside the lab but cannot reach the building or stairs', () => {
  const gameFlag = Object.getOwnPropertyDescriptor(globalThis, '__GAME__');
  Reflect.set(globalThis, '__GAME__', true);
  try {
    for (const [x,z,yaw] of [[0,24,-Math.PI/2],[9,-29,Math.PI/2],[-16,-15,Math.PI],[16,-15,0]]) {
      for (const steer of [-1,1]) {
        const distance = (seconds:number) => seconds * 4;
        const nav = createNavigation(0, .25, .6, distance);
        nav.reset({...point(x,z),yaw});
        const initial = nav.sample(.5, 0, steer, distance).pose;
        let last = initial;
        for (let tick=1; tick<=150; tick++) {
          last = nav.sample(tick/5+.5, tick, steer, distance).pose;
          const localX = last.x - lab.x;
          const localZ = last.z - lab.z;
          // Measure from the actual walls and front railings, independently of the contact planes.
          for (const [width,near,far] of [[9.3,-20.14,-8],[8.15,-8,11.15],[2.55,11,17.2]]) {
            expect(Math.hypot(Math.max(0,Math.abs(localX)-width),Math.max(0,near-localZ,localZ-far))).toBeGreaterThan(5.35);
          }
        }
        expect(Math.abs(last.yaw-initial.yaw)).toBeGreaterThan(1);
      }
    }
  } finally {
    if (gameFlag) Object.defineProperty(globalThis, '__GAME__', gameFlag);
    else Reflect.deleteProperty(globalThis, '__GAME__');
  }
});

test('an old save beside the stairs can move directly outward from the clearance', () => {
  const inside = point(0,20);
  const outward = point(0,32);
  expect(avoidLandmarks(inside,{...outward})).toEqual(outward);
  expect(avoidLandmarks(inside,point(0,10))).toEqual(inside);
});
