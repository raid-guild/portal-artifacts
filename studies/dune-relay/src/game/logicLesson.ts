export const LOGIC_TUTORIALS = [
  {
    id: "andGate", level: "twinBolts", speaker: "warden", title: "Twin Bolts",
    summary: "Hit both switches to retract both bolts. Once released, the gate stays open.",
    stages: [
      "Each round switch controls one bolt on this gate.",
      "A direct hit lights the first switch and retracts its bolt. The other bolt still holds.",
      "Hit the second switch to retract its bolt. The gate releases.",
      "The way stays open for the crate to pass.",
    ],
  },
  {
    id: "orGate", level: "eitherWatch", speaker: "warden", title: "Either Switch",
    summary: "Either round switch can release the shared latch. Once released, the gate stays open.",
    stages: [
      "Two brass cables meet at one latch.",
      "A direct hit on this switch releases the latch on its own.",
      "The other switch could have opened the same gate.",
      "The gate stays open as the crate passes.",
    ],
  },
  {
    id: "xorGate", level: "balanceLock", speaker: "warden", title: "Balance Lock",
    summary: "Each hit flips a rocker. Exactly one must be lit to release the gate permanently.",
    stages: [
      "These rocker switches flip on or off with each hit. Both start dark.",
      "One Jet hits both together. Both rockers light up and the gate stays shut.",
      "Hit either rocker again to switch it off. Exactly one is lit now, so the gate releases.",
      "The gate stays open as the crate passes.",
    ],
  },
] as const;

export type LogicLessonId = typeof LOGIC_TUTORIALS[number]["id"];
export const LOGIC_DEMO = { inputs: [6, 8], gate: 22, crate: 17 } as const;
type Frame = { lit: readonly [boolean, boolean]; hit: readonly [boolean, boolean]; open: boolean; delivering?: true };
const dark = [false, false] as const;
const left = [true, false] as const;
const right = [false, true] as const;
const both = [true, true] as const;

const initial: Frame = { lit: dark, hit: dark, open: false };
const frames: Record<LogicLessonId, readonly Frame[]> = {
  andGate: [
    initial, { lit: left, hit: left, open: false }, { lit: both, hit: right, open: true },
    { lit: both, hit: dark, open: true, delivering: true },
  ],
  orGate: [
    initial, { lit: left, hit: left, open: true }, { lit: left, hit: dark, open: true },
    { lit: left, hit: dark, open: true, delivering: true },
  ],
  xorGate: [
    initial, { lit: both, hit: both, open: false }, { lit: right, hit: left, open: true },
    { lit: right, hit: dark, open: true, delivering: true },
  ],
};

export function isLogicLesson(id: string): id is LogicLessonId {
  return LOGIC_TUTORIALS.some(lesson => lesson.id === id);
}

export function logicLessonFrame(id: LogicLessonId, step: number): Frame {
  return frames[id][step];
}
