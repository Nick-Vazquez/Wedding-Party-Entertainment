import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // S12: screens use the pattern wrappers, which build the standard in.
    files: ["app/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: ["@/components/ui/alert-dialog", "@/components/ui/drawer"].map((name) => ({
            name,
            message: "Use the pattern wrapper in @/components/patterns (S12).",
          })),
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
