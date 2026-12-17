import { resolve } from "node:path";
import { define } from "./assets";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    {
      name: "shader-text",
      enforce: "pre",
      transform(source, id) {
        if (id.endsWith(".glsl"))
          return {
            code: "export default " + JSON.stringify(source),
            map: null,
          };
      },
    },
  ],
  define,
  resolve: {
    alias: {
      "react/jsx-dev-runtime": resolve(
        "node_modules/preact/jsx-runtime/dist/jsxRuntime.mjs",
      ),
      "react/jsx-runtime": resolve(
        "node_modules/preact/jsx-runtime/dist/jsxRuntime.mjs",
      ),
      react: resolve("node_modules/preact/compat/dist/compat.mjs"),
    },
  },
  esbuild: { jsx: "automatic" },
  test: {
    globals: true,
    environment: "happy-dom",
    include: ["test/**/*.test.ts"],
  },
});
