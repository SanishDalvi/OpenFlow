// Display order only: the index always refers to the original option array.
// Keep this v1 algorithm stable so a persisted seed restores the same order.
const MAX_SEED = 0xffffffff;

export function newOptionSeed(): number {
  return Math.floor(Math.random() * (MAX_SEED + 1));
}

export function validOptionSeed(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === "number" &&
    Number.isInteger(value) && value >= 0 && value <= MAX_SEED);
}

export function orderedOptions<T>(options: readonly T[], seed?: number, questionKey = "") {
  const order = options.map((text, index) => ({ text, index }));
  // Sessions created before shuffling keep their original display order.
  if (seed === undefined || !validOptionSeed(seed)) return order;
  let state = 2166136261;
  for (const c of `${seed}:${questionKey}`) {
    state = Math.imul(state ^ c.charCodeAt(0), 16777619) >>> 0;
  }
  // Deterministic PRNG + Fisher-Yates. Never mutate the question bank.
  function random() {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

// Call only after mount (or on Try again), never during SSR. Tab storage
// preserves the display across reloads; blocked storage still permits practice.
export function practiceOptionSeed(id: string, renew = false): number {
  const key = "openflow.option-order.v1.practice:" + id;
  if (!renew) {
    try {
      const stored = sessionStorage.getItem(key);
      if (stored !== null && /^\d+$/.test(stored) && validOptionSeed(Number(stored))) {
        return Number(stored);
      }
    } catch { /* Use an in-memory seed instead. */ }
  }
  const seed = newOptionSeed();
  try { sessionStorage.setItem(key, String(seed)); } catch { /* Best effort. */ }
  return seed;
}
