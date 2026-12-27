/** Noor Library brand colours, from noorlibrary.app (manifest theme #0c3b2e, emerald accent, gold ornaments). */
export const brand = {
  green: "#0c3b2e",
  emerald: "#164a39",
  gold: "#c9a45c",
  goldSoft: "#f1e8d4",
  paper: "#f8f5ee",
  paper2: "#fdfbf6",
  paper3: "#f0ebe1",
  ink: "#1e211e",
  muted: "#5e625c",
  line: "#e5ded0",
};

export const appLight = {
  background: "#f8f5ee",
  surface: "#fdfbf6",
  sunken: "#f0ebe1",
  text: "#1e211e",
  muted: "#5e625c",
  line: "#e5ded0",
  accent: "#164a39",
  accentText: "#faf7f0",
  gold: "#7c5d26",
  dark: false,
};

export const appDark = {
  background: "#1f1f1e",
  surface: "#262625",
  sunken: "#2e2e2c",
  text: "#f0e9dc",
  muted: "#b8b0a2",
  line: "#3a3a37",
  accent: "#8ac6a8",
  accentText: "#101814",
  gold: "#ccac70",
  dark: true,
};

export type AppPalette = typeof appLight;
