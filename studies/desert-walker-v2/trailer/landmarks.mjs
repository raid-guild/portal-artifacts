import { runDiscoveries } from './capture/discoveries.mjs';

const view = (eye, aim, fov) => ({eye, aim, fov});
const takes = {
  wreck: {
    anchor: 'Buried survey walker', fixture: '17-Approach', frames: 72,
    start: view([-3.8, 2.55, -12.8], [.1, 1.56, 0], 30),
    end: view([-5.0, 2.66, -12.2], [.4, 1.56, 0], 29),
  },
  pump: {
    anchor: 'Pump House Six', fixture: '7-Six', frames: 60,
    start: view([-5.5, 1.65, 14], [-.9, 3.30, 0], 35),
    end: view([-4.15, 1.8, 13.35], [-.7, 3.53, 0], 35),
  },
  flowers: {
    anchor: 'Blood blossom bed 1', fixture: '8-Ridge', pose: [-223, -102], frames: 48,
    groundRelative: true,
    start: view([3.9, .78, -1.4], [-1, .3, -5], 52),
    end: view([2.9, .74, -1.95], [-1.8, .4, -5.25], 50),
  },
  roamer: {
    anchor: 'Automatic X19', fixture: '84-Relay', frames: 36, pose: [-1080, -122], journeySeconds: 7122.719,
    start: view([11, 8.5, 14.4], [0, 2.2, 0], 36),
    end: view([7.5, 7.4, 15.2], [-.3, 2.18, 0], 35),
  },
  jar: {
    anchor: 'Field specimen cabinet', fixture: '86-Lab', frames: 36, keepWalker: true,
    start: view([-.15, .12, -.47], [-.085, .063, -.06], 39),
    end: view([-.185, .112, -.44], [-.102, .058, -.06], 38),
  },
  worms: {
    anchor: 'Tangled worm colony', fixture: '7-Hollow', frames: 24,
    start: view([1.38, .62, 3.15], [0, .06, .72], 40),
    end: view([1.1, .55, 2.91], [-.24, .06, .68], 40),
  },
  tower: {
    anchor: 'Watchtower', fixture: '84-Watchtower', frames: 24,
    start: view([8, 4.2, -17], [0, 6.7, 0], 36),
    end: view([7.2, 4.6, -16.2], [.1, 6.85, 0], 35),
  },
  lab: {
    anchor: 'Lab 7', fixture: '86-Lab', frames: 15,
    start: view([-4.85, 2.12, 18.45], [.1, 5.8, 9.2], 56),
    end: view([-4.45, 2.25, 17.8], [.15, 5.75, 9.2], 55),
  },
  forest: {
    anchor: 'Gardener forest', fixture: '90-Gardener', frames: 12,
    forestOrigin: true, pose: [-499, -39],
    start: view([3.8, 3.42, 5.8], [-4.5, 2.46, -4.3], 48),
    end: view([3.55, 3.28, 5.42], [-4.7, 2.38, -4.5], 47),
  },
  glass: {
    anchor: 'Lab 7', fixture: '86-Lab', frames: 12,
    start: view([-3.5, 3.54, .82], [-5.3, 3.62, -.35], 39),
    end: view([-3.65, 3.6, .69], [-5.42, 3.7, -.4], 38),
  },
};

await runDiscoveries(takes);
