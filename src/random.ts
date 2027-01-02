// Mulberry32. Keep a separate stream for each authored seed.
function randomStream(seed: number) {
  let a = seed | 0;
  return () => {
    a = a + 0x6d2b79f5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

window.QuietAscent.random = randomStream;
window.QuietAscent.seeded = (x, z) => randomStream(
  Math.imul(Math.round(x * 91), 73856093) ^ Math.imul(Math.round(z * 91), 19349663)
);
