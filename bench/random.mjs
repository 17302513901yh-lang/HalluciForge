// A small random generator with a seed (mulberry32), so that a made-up series can be made again. The first version of
// these files used a multiplication that does not fit in a JavaScript number, which made the series repeat itself.
export function randomFrom(seed) {
  let state = seed >>> 0;
  const uniform = () => { state = (state + 0x6d2b79f5) >>> 0; let mixed = state; mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1); mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61); return (((mixed ^ (mixed >>> 14)) >>> 0) + 0.5) / 4294967296; };
  const normal = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
  return { uniform, normal };
}
