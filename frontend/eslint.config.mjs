import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Arabic is fully right-to-left, so layout must use logical utilities (ms-, pe-, start-, text-start).
// Physical left/right classes break the mirrored layout; this rule fails the build on them.
// Utilities that take a value ("ml-2", "left-0") must be followed by "-"; whole-word ones stand alone.
// Plain prose such as "{time} left" stays allowed.
const PHYSICAL_CLASS =
  "(^|\\s|:)-?((ml|mr|pl|pr|left|right|border-l|border-r|rounded-l|rounded-r|rounded-tl|rounded-tr|rounded-bl|rounded-br|scroll-ml|scroll-mr|scroll-pl|scroll-pr)-(?!to-)|(text-left|text-right|border-l|border-r|rounded-l|rounded-r|float-left|float-right)(\\s|$))";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: `Literal[value=/${PHYSICAL_CLASS}/]`,
          message:
            "Use logical utilities (ms-/me-/ps-/pe-/start-/end-/text-start/border-s) so RTL mirrors.",
        },
        {
          selector: `TemplateElement[value.raw=/${PHYSICAL_CLASS}/]`,
          message:
            "Use logical utilities (ms-/me-/ps-/pe-/start-/end-/text-start/border-s) so RTL mirrors.",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "scripts/**",
  ]),
]);

export default eslintConfig;
