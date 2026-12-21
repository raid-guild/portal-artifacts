// Camera positions and targets are in the walker's local coordinates unless a
// shot specifies a named landmark. The bow points along the negative X axis.
const step = (position, target, fov) => ({ position, target, fov });

export const shots = {
  dawn: {
    seconds: 5, hour: 6.4,
    start: step([-26, 10, 36], [-4, 4, -4], 28),
    end: step([-22, 9, 33], [-5, 4, -4], 28),
  },
  dish: {
    seconds: 4, hour: 6.4,
    start: step([-4.25, 6.55, 1.75], [-2.18, 5.48, .36], 30),
    end: step([-3.9, 6.2, 1.55], [-2.18, 5.48, .36], 29),
  },
  flyover: {
    seconds: 5, hour: 7.1,
    start: step([-10.8, 8.4, 9.0], [-.1, 2.9, 0], 32),
    end: step([-6.5, 6.1, 11], [.2, 3.1, 0], 32),
  },
  cabin: {
    seconds: 4, hour: 7.1,
    start: step([-2.18, 4.02, -.1], [1.2, 3.66, .03], 39),
    end: step([-1.86, 3.98, -.06], [1.2, 3.67, .07], 39),
  },
  switches: {
    seconds: 4, hour: 7.1,
    start: step([-2.55, 3.74, .74], [-3.10, 3.54, .66], 31),
    end: step([-2.72, 3.72, .70], [-3.10, 3.51, .66], 29),
  },
  foot: {
    seconds: 3, hour: 7.1, gait: [4.4, 7.4], anchor: 'Leg_Front_Starboard_Foot',
    start: step([-1.55, .62, 2.4], [0, .14, 0], 30),
    end: step([-1.40, .62, 2.3], [.07, .14, 0], 30),
  },
  drive: {
    seconds: 4, hour: 9.5, gait: [4.5, 8.5], steer: .30,
    start: step([-2.24, 4.035, .71], [-4.12, 3.89, .53], 39),
    end: step([-2.33, 4.055, .68], [-4.16, 3.97, .40], 39),
  },
  radio: {
    seconds: 3, hour: 13,
    start: step([-2.72, 3.63, -.41], [-3.2, 3.47, -.72], 30),
    end: step([-2.76, 3.63, -.41], [-3.2, 3.47, -.72], 30),
  },
  chart: {
    seconds: 3, hour: 13,
    start: step([-2.71, 3.76, -.16], [-3.11, 3.40, -.48], 32),
    end: step([-2.77, 3.74, -.18], [-3.11, 3.40, -.48], 32),
  },
  drone: {
    seconds: 3, hour: 14, drone: true, lookAt: 'Survey drone',
    start: step([-2.1, 6.3, -4.8], [0, -.48, 0], 38),
    end: step([-2.6, 7.9, -5.6], [0, -.8, 0], 40),
  },
  storm: {
    seconds: 3, hour: 16, storm: .88,
    start: step([-2.61, 3.96, .40], [-3.64, 3.67, .16], 40),
    end: step([-2.62, 3.96, .39], [-3.64, 3.68, .15], 39),
  },
  sunset: {
    seconds: 4, hour: 18.25, fixture: '7-Landfall', lookAt: 'Moored survey balloon',
    start: step([44, 25, 33], [-7.68, 44, 6], 20),
    end: step([34, 26, 39], [-7.68, 44.5, 2], 18),
  },
  smoke: {
    seconds: 7, hour: 16.6, pose: { x: -62, z: -39, yaw: 0 }, lookAt: 'Walker 17 smoke plume',
    start: step([-5, 4.75, -1.6], [2.5, 7, 0], 17),
    end: step([-6.1, 4.82, -1.6], [2.4, 6.4, 0], 15),
  },
  turn: {
    seconds: 3, hour: 16.6, gait: [4.4, 7.4], steer: -.98,
    start: step([-2.53, 3.78, .47], [-3.09, 3.57, .41], 42),
    end: step([-2.55, 3.84, .45], [-3.29, 3.67, .25], 40),
  },
  lastlight: {
    seconds: 4, hour: 18.3, gait: [6.3, 10.3],
    start: step([13.7, 7.5, -26.2], [-1, 3.5, .3], 28),
    end: step([16.6, 8.1, -29], [-2.2, 3.8, .4], 28),
  },
};
