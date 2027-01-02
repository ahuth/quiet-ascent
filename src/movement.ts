// Metres and seconds. Terrain generation and simulation share one immutable tuning.
function movementProfile() {
  const tuning = { run: 7.6, jump: 11.4, longRun: 12.8, longJump: 8.6, rise: 25.5, fall: 29.5, coyote: .15 };
  const height = (v: number) => v * v / (2 * tuning.rise);
  const airtime = (v: number) => v / tuning.rise + Math.sqrt(2 * height(v) / tuning.fall);
  return Object.freeze({
    ...tuning,
    jumpHeight: height(tuning.jump),
    jumpReach: tuning.run * airtime(tuning.jump),
    longReach: tuning.longRun * airtime(tuning.longJump),
  });
}
window.QuietAscent.Moves = movementProfile();
