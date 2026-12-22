// Follow the bass rhythm during the warning, then accelerate between picture cuts.
const warningBeats = Array.from({length: 16}, (_, index) => 45.525 + index * .625);
const montageSections = [
  [55.525, 58, 4],
  [58, 60.5, 4],
  [60.5, 64, 6],
  [64, 67, 6],
  [67, 70.125, 7],
];

export const montageBeats = [
  ...montageSections.flatMap(([start, end, count]) =>
    Array.from({length: count}, (_, index) => start + index * (end - start) / count)),
  70.125,
];

export const drivingBeats = [...warningBeats, ...montageBeats].map((at, index, beats) => ({
  at,
  // Close up the space between lub and dub as the main pulse accelerates.
  dub: at + Math.min(.175, (beats[index + 1] === undefined ? .44 : beats[index + 1] - at) * .30),
}));
