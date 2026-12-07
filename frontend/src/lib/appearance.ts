// Appearance choices, after Switchboard's: a theme mode, a colour scheme for each of light and
// dark, glass or solid panes, and a density. They live on <html> as data attributes that
// globals.css reads, and are saved per device. An inline script applies them before first paint.

export const themes = ["system", "light", "dark"] as const;
export const schemeIds = [
  "relay",
  "mono",
  "orchid",
  "grove",
  "ocean",
  "ember",
  "iris",
  "teal",
  "air",
  "oasis",
] as const;
export const glasses = ["glass", "solid"] as const;
export const densities = ["comfortable", "compact"] as const;

export type Theme = (typeof themes)[number];
export type SchemeId = (typeof schemeIds)[number];

export interface Appearance {
  theme: Theme;
  light: SchemeId;
  dark: SchemeId;
  glass: (typeof glasses)[number];
  density: (typeof densities)[number];
}

export const APPEARANCE_KEY = "caserelay-appearance";

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "system",
  light: "relay",
  dark: "relay",
  glass: "glass",
  density: "comfortable",
};

const options: { [K in keyof Appearance]: readonly string[] } = {
  theme: themes,
  light: schemeIds,
  dark: schemeIds,
  glass: glasses,
  density: densities,
};

interface Swatch {
  /** The canvas, the frame on it, and the accent: enough to recognise a scheme at a glance. */
  base: string;
  surface: string;
  accent: string;
}

/** Each scheme's preview colours. The scheme itself is defined in globals.css. */
export const schemes: { id: SchemeId; light: Swatch; dark: Swatch }[] = [
  {
    id: "relay",
    light: { base: "#eceef3", surface: "#ffffff", accent: "#3a4fd9" },
    dark: { base: "#0a0c10", surface: "#121419", accent: "#4560f0" },
  },
  {
    id: "mono",
    light: { base: "#f4f4f5", surface: "#ffffff", accent: "#1b4ed8" },
    dark: { base: "#0a0a0a", surface: "#141414", accent: "#346bf1" },
  },
  {
    id: "orchid",
    light: {
      base: "oklch(0.928886 0.031178 322.592)",
      surface: "oklch(0.971835 0.012884 321.894)",
      accent: "oklch(0.591646 0.217985 0.584)",
    },
    dark: {
      base: "oklch(0.22813 0.020366 307.469)",
      surface: "oklch(0.313674 0.030572 310.061)",
      accent: "oklch(0.460685 0.185347 4.099)",
    },
  },
  {
    id: "grove",
    light: {
      base: "oklch(0.909438 0.021521 164.612)",
      surface: "oklch(0.972369 0.005497 157.15)",
      accent: "oklch(0.523295 0.112292 158.089)",
    },
    dark: {
      base: "oklch(0.260865 0.02152 162.75)",
      surface: "oklch(0.380487 0.048313 159.608)",
      accent: "oklch(0.796228 0.133058 157.319)",
    },
  },
  {
    id: "ocean",
    light: {
      base: "oklch(0.91295 0.018827 241.836)",
      surface: "oklch(0.974199 0.002856 241.597)",
      accent: "oklch(0.536684 0.120219 247.01)",
    },
    dark: {
      base: "oklch(0.242641 0.024125 250.573)",
      surface: "oklch(0.358725 0.043145 244.911)",
      accent: "oklch(0.758933 0.105833 241.548)",
    },
  },
  {
    id: "ember",
    light: {
      base: "oklch(0.916502 0.01832 49.597)",
      surface: "oklch(0.976527 0.002685 60.725)",
      accent: "oklch(0.552831 0.129438 44.656)",
    },
    dark: {
      base: "oklch(0.245899 0.019144 42.044)",
      surface: "oklch(0.361499 0.044052 49.515)",
      accent: "oklch(0.762174 0.124117 52.082)",
    },
  },
  {
    id: "iris",
    light: {
      base: "oklch(0.914882 0.022965 299.986)",
      surface: "oklch(0.976531 0.003855 303.226)",
      accent: "oklch(0.525348 0.15373 294.176)",
    },
    dark: {
      base: "oklch(0.225975 0.031062 293.741)",
      surface: "oklch(0.325405 0.063614 294.23)",
      accent: "oklch(0.671712 0.169136 293.929)",
    },
  },
  {
    id: "teal",
    light: { base: "#eeeeee", surface: "#ffffff", accent: "#009688" },
    dark: { base: "#07090c", surface: "#1f1f1f", accent: "#00b89c" },
  },
  {
    id: "air",
    light: { base: "#cff4ee", surface: "#ffffff", accent: "#009688" },
    dark: { base: "#001f1c", surface: "#14302c", accent: "#00b89c" },
  },
  {
    id: "oasis",
    light: { base: "#eeeeee", surface: "#ffffff", accent: "#7fae14" },
    dark: { base: "#07090c", surface: "#1f1f1f", accent: "#b8e636" },
  },
];

/** Reads saved choices, keeping each valid one and defaulting the rest. Never throws. */
export function parseAppearance(raw: string | null): Appearance {
  let saved: unknown;
  try {
    saved = raw === null ? null : JSON.parse(raw);
  } catch {
    saved = null;
  }
  const record =
    saved && typeof saved === "object"
      ? (saved as Record<string, unknown>)
      : {};
  const pick = <K extends keyof Appearance>(key: K): Appearance[K] => {
    const value = record[key];
    return typeof value === "string" && options[key].includes(value)
      ? (value as Appearance[K])
      : DEFAULT_APPEARANCE[key];
  };
  return {
    theme: pick("theme"),
    light: pick("light"),
    dark: pick("dark"),
    glass: pick("glass"),
    density: pick("density"),
  };
}

export function applyAppearance(root: HTMLElement, a: Appearance) {
  if (a.theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", a.theme);
  root.setAttribute("data-scheme-light", a.light);
  root.setAttribute("data-scheme-dark", a.dark);
  root.setAttribute("data-glass", a.glass);
  root.setAttribute("data-density", a.density);
}

/** The same steps as parseAppearance + applyAppearance, inlined in <head> so nothing flashes. */
export const appearanceInitScript = `(function(){var d=document.documentElement,D=${JSON.stringify(
  DEFAULT_APPEARANCE,
)},O=${JSON.stringify(options)},s=null;try{s=JSON.parse(localStorage.getItem(${JSON.stringify(
  APPEARANCE_KEY,
)}))}catch(e){}if(!s||typeof s!=="object")s={};function p(k){var v=s[k];return typeof v==="string"&&O[k].indexOf(v)>=0?v:D[k]}var t=p("theme");if(t==="system")d.removeAttribute("data-theme");else d.setAttribute("data-theme",t);d.setAttribute("data-scheme-light",p("light"));d.setAttribute("data-scheme-dark",p("dark"));d.setAttribute("data-glass",p("glass"));d.setAttribute("data-density",p("density"))})();`;
