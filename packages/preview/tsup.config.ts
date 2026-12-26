import { define } from "./assets";
import { defineConfig } from "tsup";

export default defineConfig([
  {
    define,
    esbuildOptions(options) {
      options.alias = {
        "react/jsx-runtime": "preact/jsx-runtime",
        react: "preact/compat",
      };
      options.jsx = "automatic";
    },
    entry: { index: "src/index.ts" },
    format: ["esm", "cjs"],
    dts: true,
    noExternal: ["@wavr/core", "@wavr/schema"],
    loader: { ".glsl": "text" },
    clean: true,
    treeshake: true,
    sourcemap: true,
  },
  {
    define,
    esbuildOptions(options) {
      options.alias = {
        "react/jsx-runtime": "preact/jsx-runtime",
        react: "preact/compat",
      };
      options.jsx = "automatic";
    },
    entry: { "wavr-preview": "src/iife.ts" },
    format: ["iife"],
    globalName: "Wavr",
    noExternal: ["@wavr/core", "@wavr/schema"],
    loader: { ".glsl": "text" },
    platform: "browser",
    outExtension: () => ({ js: ".js" }),
    sourcemap: true,
  },
]);
