# Plan 004 · Shared room transitions and the public gallery

> **December revision** · Steps 0–2 supply the room sequence for both surfaces.
> Steps 3–8 add the standalone `/gallery` route for visitors. [Plan 008](008-immersive-experience.md)
> owns Edit → Play → Gallery inside the editor. Its canvas stays mounted.
> The public route’s entrance screen and engine belong only to direct visits.

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.
>
> **Drift check (run first)**:
> `git diff --stat a104287..HEAD -- packages/core/src/engine.ts apps/editor/app/page.tsx apps/editor/app/sitemap.ts apps/editor/app/embed apps/editor/lib/url.ts apps/editor/lib/url-sync.ts apps/editor/lib/engine-render-passes.test.ts CLAUDE.md`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition. (Plan 003 changes `engine.ts` by one
> line in `GRADIENT_TYPE_IDS` and `CLAUDE.md` in "Adding a Gradient Mode";
> those are expected and not a mismatch.)

## Status

- **Priority**: P1
- **Effort**: M
- **Risk**: LOW–MED (a new route and one small, default-preserving engine field; nothing existing changes behaviour)
- **Depends on**: none to run; plan 003 adds two rooms (`chamber`, `skyChamber`) that the gallery picks up by itself once they exist
- **Category**: direction (new feature)
- **Planned at**: commit `a104287`, 2026-11-15

## Why this matters

The owner wants Wavr to be experienced, not only edited: "gallery mode where it
goes full screen and you're just experiencing it, like a James Turrell
exhibition". Today the only ways to see a scene are inside the editor, between
a top bar, a sidebar and a timeline, or in `/embed`, which is a bare canvas for
other sites.

The public gallery starts with a dark entrance screen and one button. Each
room holds for 24 seconds, then dissolves into the next over 6 seconds.
A wall label fades in when the room changes or the pointer moves. Someone
already working in Wavr can start the same sequence from their own shader
with **Play → Gallery**, as described in 008.

## What it is (so you can judge the result)

[Six screenshots](assets/004-gallery-run.jpg) show the original prototype in
headless Chromium. Read across each row to see the entrance, the first room
at 3 and 11 seconds, a manual transition halfway through its original
6 seconds, the next room and the hold label. The round “N” is Next’s
development indicator.

`plans/assets/004-crossfade.jpg` is a passage from `aperture` to `emberCove` at
0, 35, 70 and 100 percent, rendered by the engine as one frame with two layers.

The design, and why:

- **A threshold.** Browsers only grant full screen from a click, so there has
  to be one. It doubles as the anteroom: black, one sentence, one accent
  button. Nothing renders behind it; the GPU starts when you enter.
- **Arrival.** The first room rises from black over 8 s (the engine's
  `brightness`), so eyes adjust instead of being hit.
- **Passages, not cuts.** While passing, the frame holds the room being left
  with the room being entered over it at a rising opacity. One engine, one
  canvas, no blank frame, and the engine compiles the next room's shader while
  the current one is still on screen. The cinematic bloom, which some rooms
  have and some don't, fades by amount (the engine field this plan adds)
  instead of switching.
- **Quiet public viewing.** Show the room name, position and Leave button for
  6 seconds on a room change, tap or pointer move. Hide the idle cursor.
  The public route keeps `mouseReact: 0`. Play adds its own pulse in 008.
- **Keys.** Right/left arrows move on or back over 4 s (pressed during a
  passage, they hurry it; the picture never jumps). Space holds a room. Esc
  leaves full screen, which returns to the threshold.
- **Accessibility.** With `prefers-reduced-motion: reduce` the rooms stand
  still and never advance by themselves; arrows still dissolve between them.
  The label is `aria-live="polite"`. Use a brief opacity change for manual
  navigation with reduced motion and skip the arrival ramp. Keep the screen
  awake only while inside.
- **A shared scene.** A direct `/gallery#<state>` link shows the scene
  encoded in the hash, held, with the same arrival. Only supported fields
  survive the link.

**Prototype evidence.** The original implementation ran in a scratch copy
at `a104287`. The December update adds a twelfth test for the new timing.
The revised interaction and accessibility checks still need a browser run.

The original `lib/gallery.ts` passed all 11 tests. The engine change passed
16 tests in `engine-render-passes.test.ts`. TypeScript, ESLint and the litt
class check passed. Headless Chromium entered fullscreen, crossed rooms, held
a room and exited without errors. The run covered eight rooms. Pending checks
include the landing link, a real GPU, a phone, a shared hash, Wake Lock and
the litt.md score.

## Current state

Excerpts from commit `a104287`.

- `apps/editor/app/embed/page.tsx` — the closest existing route: a client
  page that owns a `GradientEngine` on a full-window canvas. The pattern this
  plan follows (engine in a ref, `engine.resize` from a `ResizeObserver`, loop
  stopped while the tab is hidden):

  ```tsx
  const resize = () => {
    const rect = parent.getBoundingClientRect();
    engine.resize(Math.max(1, Math.floor(rect.width)), Math.max(1, Math.floor(rect.height)));
  ```
  ```tsx
  <main className="fixed inset-0 overflow-hidden bg-black">
    <canvas ref={canvasRef} className="block h-full w-full" />
  </main>
  ```

- `packages/core/src/engine.ts` — `EngineState` (the object a frame is drawn
  from) ends:

  ```ts
    trailWidth: number;
    realBloomEnabled: boolean;
    debandEnabled: boolean;
    debandStrength: number;
    playing: boolean;
    customGLSL: string | null;
  }
  ```

  and `render()` decides the bloom like this (three lines, in this order, with
  other lines between them):

  ```ts
        const bloomActive = state.realBloomEnabled;
        if (bloomActive) this.renderBloomPyramid(sceneTexture, compositeScaleX, compositeScaleY);
  ```
  ```ts
        if (bloomActive) this.setf("u_realBloomGain", BLOOM_STRENGTH * bloomNormalization(this.bloomLevels.length));
  ```

  In `post.glsl` the bloom texture is multiplied by `u_realBloomGain` before it
  is added, so a gain that goes to 0 is a bloom that fades out.

- `packages/core/src/config.ts` — `resolveConfig(config: GradientConfig):
  EngineState` turns a preset's config into an engine state (exported from
  `@wavr/core`). `PRESET_CATALOG` (`@wavr/core/presets`) lists every preset as
  `{ id, name, category, config }`. The light-field ids today: `aperture`,
  `cobaltAperture`, `duskAperture`, `ganzfeld`, `cove`, `emberCove`, `halo`,
  `iceHalo`, `corona`, `iceVeil`, `lightWall`, `lagoonWall`. All set
  `toneMapMode: 0` and `colorProfile: "display-p3"`; they differ in `grain`,
  `hdrHeadroom` and `realBloomEnabled`.

- `apps/editor/app/page.tsx` (landing) — the hero's one primary button:

  ```tsx
              <Link href="/editor" className={buttonClassName({ variant: "primary", size: "lg" })}>
                <span className="litt-trim">Open editor</span>
              </Link>
  ```

- `apps/editor/app/sitemap.ts` — lists `baseUrl` and `${baseUrl}/editor`.

Rules from `CLAUDE.md` that apply (quoted or paraphrased closely):

- "Don't store the GL context or the engine in React state; use a ref."
- "Render loop: use `requestAnimationFrame`, never `setInterval`" (the engine's
  `startLoop` does; do not add a timer-driven loop).
- "Size the live canvas only through `engine.resize()`."
- "`/editor` is prerendered, so don't read `localStorage` or `window` in the
  first render of a client component." The same holds for `/gallery`: read
  `window` only in effects and handlers.
- "Keep `@wavr/schema` runtime imports … out of … the initial bundle": the URL
  codec is loaded on demand. The gallery page imports it only when there is a
  hash.
- litt.md: classes are litt's tokens only (`text-litt-fg-muted`,
  `bg-litt-surface-1`, …); **one accent fill per view** (here: the Enter
  button); **sentence case** for every label; spacing on the 8px grid; never
  hand-edit `components/litt/*` or `lib/litt/*`. A link that looks like a
  button takes `buttonClassName` from `lib/litt-button-classes.ts`; a real
  button is litt's `Button` (`components/litt/button.tsx`).
  `data-theme="dark"` on an element gives it and its children the dark tokens
  (`lib/litt/tokens.css`), whatever the visitor's theme.
- "Only the editor presents HDR so far." The gallery does not either after
  this plan; see Maintenance notes.

## Commands you will need

| Purpose | Command | Expected on success |
|---|---|---|
| Install | `pnpm install --frozen-lockfile` | exit 0 |
| Lint + typecheck | `pnpm lint` | exit 0 |
| Unit tests | `pnpm test` | all pass |
| Editor tests only | `pnpm --filter editor test` | all pass |
| Build | `pnpm build` | exit 0; the route list includes `/gallery` |
| Dev server | `pnpm dev` | serves `http://localhost:3000` |
| litt score | `node <litt.md clone>/skills/litt-md/scripts/litt-check.mjs apps/editor/app apps/editor/components` | 90 or above (only if a litt.md clone is available; otherwise say so in your report) |

## Suggested executor toolkit

- If a browser-driving skill or Playwright is available, use it for Step 6
  (`require('playwright')`, `chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })`
  worked during planning).

## Scope

**In scope** (the only files you should modify or create):

- `packages/core/src/engine.ts` (the `realBloomAmount` field and its three uses)
- `apps/editor/lib/engine-render-passes.test.ts` (one new test)
- `apps/editor/lib/gallery.ts` (create, from `plans/assets/004-gallery.ts.txt`)
- `apps/editor/lib/gallery.test.ts` (create, from `plans/assets/004-gallery.test.ts.txt`)
- `apps/editor/app/gallery/page.tsx` (create, from `plans/assets/004-gallery-page.tsx.txt`)
- `apps/editor/app/gallery/layout.tsx` (create: metadata only)
- `apps/editor/app/page.tsx` (one link on the landing), `apps/editor/app/sitemap.ts`
- `CLAUDE.md`
- `plans/README.md` (your status row)

**Out of scope** (do NOT touch):

- `apps/editor/components/Canvas.tsx` and the editor's store: the gallery has
  its own canvas and never writes to the store.
- `packages/schema`, `packages/react`, `packages/preview`: `realBloomAmount`
  is a runtime-only engine field. It is not a config field, is not saved, and
  is not in share URLs.
- `packages/core/src/shaders/*`: no shader changes.
- HDR output, sound, device tilt, a "rooms" editor: see Maintenance notes.
- `components/litt/*`, `lib/litt/*` (vendored).

## Git workflow

- Work on the branch you were given; if none, `advisor/004-gallery-mode`.
- Commits in the repo's style (sentence case, imperative, no prefix), for
  example: `Let a scene fade the cinematic bloom`, `Add the gallery's
  programme`, `Add the gallery`, `Link the public gallery from the landing page`,
  `Document the gallery`.
- Do NOT push or open a PR unless the operator instructed it.

## Steps

Steps 0–2 can land as a first PR. Run lint, tests and build before handing
the shared code to 008. Keep this plan in progress until Step 8. When
resuming, compare against that first PR for drift in the shared code.
Verify the engine and programme tests before continuing at Step 3.

### Step 0: Baseline

```bash
pnpm install --frozen-lockfile
pnpm lint && pnpm test
```

**Verify**: both exit 0. If they fail before you changed anything, STOP.

### Step 1: Let a scene fade the cinematic bloom

In `packages/core/src/engine.ts`:

1. In `EngineState`, after `realBloomEnabled: boolean;` add:

   ```ts
     /** Scales the cinematic bloom, 0..1 (default 1), so a scene can fade it in and out. */
     realBloomAmount?: number;
   ```

2. In `render()`, replace `const bloomActive = state.realBloomEnabled;` with:

   ```ts
         const bloomAmount = state.realBloomEnabled ? Math.min(Math.max(state.realBloomAmount ?? 1, 0), 1) : 0;
         const bloomActive = bloomAmount > 0;
   ```

3. In the `u_realBloomGain` line, multiply by it:
   `BLOOM_STRENGTH * bloomAmount * bloomNormalization(this.bloomLevels.length)`.

Leave every other use of `bloomActive` as it is. With the field absent the
amount is exactly 1, so every existing scene draws as before.

In `apps/editor/lib/engine-render-passes.test.ts`, add this test just before
`it("post pass reads the composited scene from unit 6 and applies effects", …`:

```ts
  it("the bloom amount scales the bloom's gain, and at 0 the bloom is not drawn at all", () => {
    const gain = (overrides: Partial<EngineState>) => {
      const { engine, draws } = setup();
      engine.render(stateWith({ realBloomEnabled: true, ...overrides }));
      return { passes: draws.length, gain: draws[draws.length - 1].uniforms.u_realBloomGain };
    };
    const full = gain({});
    expect(gain({ realBloomAmount: 1 })).toEqual(full);
    expect(gain({ realBloomAmount: 0.5 }).gain).toBeCloseTo((full.gain as number) / 2);
    expect(gain({ realBloomAmount: 0 })).toEqual({ passes: 2, gain: undefined });
  });
```

**Verify**: `pnpm --filter editor test -- engine-render-passes` → all pass (16
tests in that file). `grep -rn "realBloomAmount" packages apps --include=*.ts --include=*.tsx -l`
lists only `packages/core/src/engine.ts` and the test file.

### Step 2: Add the programme

```bash
cp plans/assets/004-gallery.ts.txt apps/editor/lib/gallery.ts
cp plans/assets/004-gallery.test.ts.txt apps/editor/lib/gallery.test.ts
```

Read both. `gallery.ts` is pure (no React, no DOM, every function takes `now`
in seconds): `GALLERY_ROOM_IDS` (the rooms by preset id, in walking order; an
id the catalogue lacks is skipped, which is how plan 003's rooms join later),
`galleryRooms()`, the walk (`startWalk`, `stepWalk`, `skipWalk`, `passage`),
`blendRooms(a, b, mix)` and `galleryFrame(rooms, walk, now, arrived, playing)`.

Both surfaces use the timing constants in this module. The 8-second
arrival ramp is only for direct visits. The timing test checks the start,
midpoint and end of an automatic dissolve and the 4-second manual skip.

**Verify** that `pnpm --filter editor test -- gallery` passes all 12 tests. One of
them ("only holds rooms a passage can blend") fails if a listed preset has more
than one layer or differs from the others in a global the passage does not
blend; if it fails for a room that plan 003 added, STOP and report which key
differs.

### Step 3: Add the page

```bash
mkdir -p apps/editor/app/gallery
cp plans/assets/004-gallery-page.tsx.txt apps/editor/app/gallery/page.tsx
```

Create `apps/editor/app/gallery/layout.tsx`:

```tsx
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Wavr gallery — light, slowly",
  description: "A full-screen walk through rooms of light, made with Wavr.",
};

export default function GalleryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
```

Adapt the copied prototype for the public route. Count only visible
seconds so returning to a hidden tab never skips a room. In reduced motion,
start on the fully lit still, disable auto-advance and shorten manual fades.
Provide touch equivalents for the arrow and hold keys. Reveal controls on
tap and keyboard focus, and keep them visible while keyboard focus is inside.

Read `page.tsx` before going on. Check these behaviours.

- The first effect creates the engine once (in a ref), sizes the canvas only
  through `engine.resize`, and destroys it on unmount. Pixel ratio up to 2, 60
  fps, adaptive render scale down to 0.6 if frames run late.
- The second effect runs while `inside`: it resolves the rooms (the shared
  scene if there is a hash, else the programme), starts the walk and the loop,
  keeps the screen awake, and listens for keys, pointer moves, tab visibility
  and the end of full screen. Its cleanup undoes all of it.
- The frame callback passed to `engine.startLoop` is the only place the walk
  advances; it calls `setRoom` only when the room being entered changes.
- `enter` asks for full screen inside the click; where the browser has none
  (an iPhone) the page already fills the window.

**Verify**: `pnpm lint` → exit 0 (this runs `scripts/litt-classes.mjs --check`,
ESLint and `tsc --noEmit` for the editor).

### Step 4: Check the page's copy and layout against litt.md

The prototype's threshold is a single column, left-aligned, centred in the
window: a small line "Wavr gallery", the title "Light, slowly.", one sentence,
the Enter button, a line of key hints, and a ghost link "Back to Wavr". Keep
that structure with the revised copy in the page template. If a litt.md clone is
available, run the score command from the table.

**Verify**: score 90 or above, or, with no clone available, confirm by reading
the page that: the only accent fill is the Enter button; every string is
sentence case; no class names a colour outside `litt-*` tokens except
`bg-black` (the room is black before light, deliberately not a theme colour);
gaps are multiples of 4px. Report which of the two you did.

### Step 5 · Link the public gallery

Keep this route independent of editor navigation. [008](008-immersive-experience.md)
handles the **Gallery** command and **G** inside Play.

- In `apps/editor/app/page.tsx`, put a quieter link beside the hero's
  editor action. Keep one accent fill on the landing page.

  ```tsx
  <Link href="/gallery" className={buttonClassName({ variant: "ghost", size: "lg" })}>
    <span className="litt-trim">Explore gallery</span>
  </Link>
  ```

- `apps/editor/app/sitemap.ts`: add an entry for `${baseUrl}/gallery`
  (`changeFrequency: "monthly"`, `priority: 0.8`), shaped like the others.

**Verify** that `pnpm lint && pnpm --filter editor test` exits 0 and the
landing link points to `/gallery`.

### Step 6: See it run

```bash
pnpm dev
```

Open `http://localhost:3000/gallery` (drive it with a browser tool if you have
one; otherwise ask the operator to, and list these checks for them).

**Verify** (all must hold):

1. The threshold shows as in the first image of
   `plans/assets/004-gallery-run.jpg`; the browser console has no errors.
2. Enter: the window goes full screen and the first room rises from black; the
   label and Leave show, then fade after about 6 s and the cursor disappears.
3. Right arrow: within 4 s the picture has become the next room, with no cut
   and no blank frame; the label names the new room and "2 of N".
4. Space: the label shows "· holding". Space again: it goes.
5. Esc: full screen ends and the threshold is back. Enter again works.
6. Open a supported single scene directly at `/gallery#<state>`. Confirm it
   stays on that scene. Try a touch device, keyboard focus, reduced motion
   and a hidden tab. Check that normal playback spends 24 visible seconds
   in a room and 6 crossing to the next.
7. The landing page's "Explore gallery" link opens `/gallery`.

### Step 7: Document it

In `CLAUDE.md`:

- "Repo Layout" table, the `apps/editor` row: routes become
  `/` landing, `/editor`, `/embed`, `/gallery`.
- In the "Editor (`apps/editor`)" section add one bullet, in the file's voice:

  > - **Gallery:** `/gallery` is the full-screen walk through the light-field
  >   presets (`app/gallery/page.tsx`). Its programme is `lib/gallery.ts`,
  >   pure and tested: `GALLERY_ROOM_IDS` (preset ids in walking order), the
  >   walk (`stepWalk`, `skipWalk`) and `galleryFrame`, which during a passage
  >   draws the room being left with the room being entered over it at a
  >   rising opacity and fades the cinematic bloom with `realBloomAmount`
  >   (an engine-only field: not in configs, URLs or exports). A room must be
  >   one layer and share every global the passage does not blend
  >   (`GALLERY_BLENDED_KEYS`); the test says which. The page has its own
  >   engine and never touches the store, except to read a shared scene from
  >   the hash (`/gallery#<state>`). The editor can reuse the same programme
  >   in Play without navigating here. Gallery starts in standard range.

**Verify**: `grep -c "/gallery" CLAUDE.md` → at least 2.

### Step 8: Final gate

```bash
pnpm lint && pnpm test && pnpm build
```

**Verify**: all exit 0, and the build's route list includes `/gallery`.

## Test plan

- `apps/editor/lib/gallery.test.ts` (new, 12 tests, provided): the programme
  resolves in order; every room is blendable; the walk rests, advances, wraps,
  stays put without `advance` or with one room; a skip at rest starts a quick
  passage in either direction; a skip during a passage hurries it with no jump
  in `passage()`; `blendRooms` returns the room itself at 0 and 1, layers the
  entered room at the passage's opacity, blends `grain`, and fades the bloom by
  amount in both directions; `galleryFrame` starts at brightness 0, reaches the
  room's own, sets `mouseReact: 0` and passes `playing` through.
- `apps/editor/lib/engine-render-passes.test.ts` (one new test, Step 1): the
  bloom amount scales the gain; amount 1 equals the field being absent; amount
  0 draws no bloom passes.
- The page itself has no unit test (the editor's Vitest runs in Node, without
  a DOM); Step 6 is its check.

## Done criteria

ALL must hold:

- [ ] `pnpm lint`, `pnpm test`, `pnpm build` exit 0
- [ ] `apps/editor/lib/gallery.test.ts` exists and its 12 tests pass
- [ ] `grep -rn "realBloomAmount" packages --include=*.ts -l` prints only
      `packages/core/src/engine.ts`
- [ ] `grep -rn "setInterval" apps/editor/app/gallery apps/editor/lib/gallery.ts`
      prints nothing
- [ ] `grep -n "useGradientStore" apps/editor/app/gallery/page.tsx` shows it
      only inside `sharedRoom()` (a dynamic import), never a static import
- [ ] Step 6's seven checks hold (or are handed to the operator, listed)
- [ ] `git status` shows no files outside the in-scope list
- [ ] `plans/README.md` status row updated

## STOP conditions

Stop and report back (do not improvise) if:

- The excerpts in "Current state" do not match the code (beyond plan 003's
  expected one-line changes).
- Step 0's baseline fails before you changed anything.
- An existing engine test fails after Step 1 (the change must be invisible when
  `realBloomAmount` is absent).
- `gallery.test.ts`'s blendability test fails for any room.
- A passage shows a blank or black frame, or a visible jump, in Step 6: do not
  patch around it with timers or a second canvas; report what you saw.
- The page needs a change to `Canvas.tsx`, the store, or a vendored litt file.
- A step's verification fails twice after a reasonable fix attempt.

## Maintenance notes

- **Reviewer, look at:** the frame callback in `page.tsx` (it must stay
  allocation-light and must not call `setState` every frame), the effect
  cleanup (loop stopped, wake lock released, listeners removed), and that the
  landing still has one accent fill.
- **HDR is the next step, and the biggest one for the "Turrell" feeling.** The
  light fields ask for 1–2 stops of headroom; on an HDR screen the editor shows
  their light brighter than white, and the gallery, after this plan, does not.
  The editor's attach logic is an effect in `components/Canvas.tsx` (the block
  that imports `@wavr/core/webgpu-hdr-output` and calls `engine.setHdrOutput`).
  The clean way is to lift that effect into a hook both pages use, driven by
  the frame's `hdrHeadroom` (which `blendRooms` already blends) and
  `lib/useHdrDisplay.ts`. It needs an HDR display to judge, so it is its own
  plan.
- **Timing** follows [008](008-immersive-experience.md). Compare the 30-second
  cycle on a phone and a large display before tuning the shared constants.
- **Adding a room**: add its preset id to `GALLERY_ROOM_IDS`. The test fails if
  it has more than one layer or a global that differs and is not blended; then
  either add that key to `GALLERY_BLENDED_KEYS` (numbers only) or leave the
  room out.
- **Not done, on purpose**: sound (a slow drone per room would deepen it, but
  autoplay rules and taste make it the owner's call); device tilt as the
  pointer on phones (needs a permission prompt on iOS); a way to choose or
  order rooms; showing the walk in `/embed` or `@wavr/gradient`.
- **Phones**: iPhone Safari has no element full screen; the page fills the
  window and the browser bars stay. Adding a web app manifest with
  `display: fullscreen` would fix that for a home-screen install.
