export const groups = {
  Uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  Lowercase: "abcdefghijklmnopqrstuvwxyz",
  Numbers: "0123456789",
  Symbols: "!@#$%^&*()-_=+[]{}:;,.?/",
};
export type Group = keyof typeof groups;
export const keys = Object.keys(groups) as Group[];
export type Settings = { length: number } & Record<Group, boolean>;
export const defaults: Settings = {
  length: 20,
  Uppercase: true,
  Lowercase: true,
  Numbers: true,
  Symbols: true,
};
export function generate(s: Settings, pick: (max: number) => number) {
  const sets = keys.filter((k) => s[k]).map((k) => groups[k]);
  if (
    !sets.length ||
    !Number.isInteger(s.length) ||
    s.length < 8 ||
    s.length > 64
  )
    throw Error("Invalid options");
  const chars = sets.join("");
  for (;;) {
    const result = Array.from(
      { length: s.length },
      () => chars[pick(chars.length)],
    ).join("");
    if (sets.every((set) => [...result].some((c) => set.includes(c))))
      return result;
  }
}
export function browserPick(max: number) {
  const n = new Uint32Array(1);
  do {
    crypto.getRandomValues(n);
  } while (n[0] >= 2 ** 32 - (2 ** 32 % max));
  return n[0] % max;
}
