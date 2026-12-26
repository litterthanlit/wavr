# Wavr

Wavr is a WebGL shader editor and runtime for creating animated gradient scenes, layered effects, and production embeds.

## From Edit to Play

Choose a shader from the thumbnail above **Edit**. The controls change with each shader. Select a color to see which part of the image it affects. Switching shaders keeps your layers, masks and effects. Choosing a preset also applies its saved effects.

Press **Play** or **F**. Drag or use **WASD** to look around. Press **0** to centre the view or **V** to switch between Room and Flat. The arrow keys change scenes and **G** starts or stops the automatic tour. **Esc** returns to the original edit. The camera, tour and sound stay out of saved projects and exports.

Try **Resonance** with **Sound** enabled (**M**) for a low pulse in time with the waves. Sound starts off. Reduced motion starts Play paused in Flat view and disables the automatic tour.

In **Aperture**, move the pointer to guide the light inside a fixed opening. Adjust **Opening width** and **Haze** to change its proportions and glow. In **Chamber**, move the pointer to look between the folds of light. **Turbulence** roughens their edges and the reflection below.

Existing projects keep their settings. Aperture, Chamber, Light wall, Orb and Light leak use their updated shaders when reopened.

## What Is Here

- `apps/editor`: Next.js editor with canvas preview, controls, timeline, presets, export modal, and optional 3D overlay.
- `packages/core`: WebGL2 rendering engine, shaders, layers, runtime config, animation, and instrumentation.
- `packages/schema`: versioned config schema, URL codec, migrations, and parity helpers.
- `packages/react`: React wrapper around the runtime (`@wavr/gradient`), including `@wavr/gradient/editor`.
- `packages/preview`: compact vanilla preview editor overlay (`@wavr/preview`).
- `packages/create-wavr`: `npx create-wavr` landing-page scaffolder.
- `skills/wavr`: Agent skill for Cursor, Claude Code, and Codex.
- `tests/parity`: Playwright framebuffer parity harness.

## Current Direction

The product is moving from a broad shader prototype toward a designer-facing shader factory. The current priority is Phase 1 hardening:

- make performance visible,
- keep normal rendering lightweight,
- label simplified exports honestly,
- document current limits,
- preserve editor/runtime parity as the architecture evolves.

The full product/technical spec lives at [`docs/shader-factory-spec.md`](docs/shader-factory-spec.md).

## Develop

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000/editor`.

Scaffold a shader landing page (compact editor in the preview):

```bash
pnpm --filter create-wavr start -- my-site --template hero --preset halo
```

## Validate

```bash
pnpm --filter editor test
pnpm --filter @wavr/core lint
pnpm build
```

Parity checks:

```bash
pnpm test:parity
```

## Known Limits

See [`docs/known-limitations.md`](docs/known-limitations.md).
