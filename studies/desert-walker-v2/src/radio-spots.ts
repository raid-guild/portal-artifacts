const interval = 5 * 60;
const firstInterval = 10;
const receptionTime = 2;
const retryDelay = 10;
const spotWeights = [0, 0, 0, 1, 2, 3];

export function createSpotSchedule(random = Math.random) {
  let listening = 0;
  let retryRemaining = 0;
  let receivingChannel: number | undefined;
  let lastBreakChannel: number | undefined;
  let reception = 0;
  let intervalRemaining = firstInterval;
  let pending = false;

  function leaveStation() {
    receivingChannel = undefined;
    reception = 0;
    pending = false;
  }

  function tuneStation(channel: number) {
    if (receivingChannel === channel) return;
    leaveStation();
    receivingChannel = channel;
    lastBreakChannel ??= channel;
  }

  return {
    tuneStation,
    listen(channel: number, seconds: number) {
      if (seconds <= 0 || !Number.isFinite(seconds)) return;
      tuneStation(channel);
      if (pending) return;
      reception += seconds;
      listening += seconds;
      retryRemaining = Math.max(0, retryRemaining - seconds);
      if (reception < receptionTime || retryRemaining > 0) return;
      if (listening < intervalRemaining && channel === lastBreakChannel) return;
      pending = true;
      return spotWeights[Math.floor(random() * spotWeights.length)];
    },
    leaveStation,
    startBreak() {
      if (!pending) return;
      pending = false;
      lastBreakChannel = receivingChannel;
      listening = 0;
      intervalRemaining = interval;
    },
    failBreak() {
      if (!pending) return;
      pending = false;
      retryRemaining = retryDelay;
    },
  };
}
