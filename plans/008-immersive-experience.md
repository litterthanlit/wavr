# Plan 008 · Edit → Play → Gallery

**Proposed · Revised 12 December 2026 on `1b9989c` · Audit baseline `8528df7`**

Tune a shader, press **Play** and watch the same light fill the window. Tap the bright edge and a ripple bends it, then fades. Leave it running as long as you like. Choose **Gallery** when you want the light to drift into a sequence of other rooms. **Esc** always brings you back to your edit.

| Cove + Halo in the editor | The same layers in the existing embed |
| --- | --- |
| ![Editor with the layer stack and timeline visible](assets/008-editor.jpg) | ![A glowing ring floating inside a blue rim that meets the screen edges](assets/008-embed.jpg) |

These are existing Wavr screens. The embed shows how much the artwork gains when it reaches the edges. Play will do this inside the editor, preserving local assets and keyframes.

## What changes on screen

In [Spectrum](https://spectrum.nrly.fun/), clicking disturbed the light briefly while the countdown continued. Sunrise flowed into Sea Drift, then Aurora Borealis. The name resolved from scrambled letters as the palette shifted. For Wavr, start with a quiet title fade and let the artist decide when the sequence begins.

| Mode | Controls | What happens next |
| --- | --- | --- |
| **Edit** | The live canvas, tools and timeline | **Play** expands the current frame in place. Space still controls motion. |
| **Play** | **Edit** at top left, optional **Sound** at top right, scene name and **Pause** / **Gallery** near the edges | Stay on this shader indefinitely. Click or tap the artwork to pulse. |
| **Gallery** | The same controls, plus **Previous**, **Next** and a quiet line like “Next · Cove in 12s” | Start on the current edit. Move through curated rooms automatically or by hand. **Edit** or **Esc** restores the original project, even mid-transition. |

Use Wavr’s type and spacing. Keep the centre clear. Show controls on entry, pointer movement, touch and keyboard focus. Fade them after three idle seconds unless a control has keyboard focus. A room change briefly reveals just the name. Announce the settled name once to screen readers and keep the countdown silent.

## Delivery order

Ship each row independently where possible. Record the PR beside each completed item. [004](004-gallery-mode.md) provides the room sequence and a standalone public gallery. This plan owns the editor experience.

| Work | Prerequisite | What a user can do |
| --- | --- | --- |
| A · Play the current edit | None | Fill the window, touch the light and return to the same edit |
| B1 · Repair motion | None | See the right keyframed layer in Edit, Play and capture |
| B2 · Share and export | B1 for timeline support | Know what survives each destination |
| C · Enable Gallery in Play | A, B1 and 004 steps 0–2 | Let the current scene lead into a sequence without leaving the editor |
| D · Phone and keyboard controls | None | Operate the editor without overlapping controls or conflicting keys |
| E · Sound, depth and HDR | See individual plans | Add atmosphere progressively |

### A · Play the current edit

- [ ] Give **Play** a visible place in [TopBar](../apps/editor/components/TopBar.tsx), the [command menu](../apps/editor/lib/commands.ts) and [shortcut help](../apps/editor/components/ShortcutsModal.tsx). Relabel the existing transport **Pause motion** / **Resume motion** and keep Space bound to it. Keep Play reachable on a phone. Introduce Gallery and Sound only when available.
- [ ] Let [EditorPage](../apps/editor/app/editor/page.tsx) own the mode. Fade out the bars, panels, drawer, stats and tour as the artwork expands over roughly 400 ms. Make hidden controls inert. Keep [Canvas](../apps/editor/components/Canvas.tsx), its engine, HDR output and [3D overlay](../apps/editor/components/Scene3DCanvas.tsx) mounted with stable callbacks. Resize through the existing observer. Use the full viewport even if optional browser fullscreen fails. The first frame should be the artist’s scene at its existing brightness, with no entrance screen or fade from black.
- [ ] Save the editor’s playhead, raw timeline time and direction, engine time, playback state, selection, panel, scroll and focus on entry. Start a temporary playback clock at that frame. Let motion run even from a paused edit unless reduced motion is enabled. Use the same timeline sampler as Edit, including the B1 fixes when they land. Keep the overlay in sync and preview state out of the store.
- [ ] On **Edit**, **Esc** or native fullscreen exit, discard the preview. Restore the saved clocks, panel, scroll and focus. Resume only if the editor was running. Reset the frame delta so time spent away cannot jump the timeline.
- [ ] Show “Click to pulse” or “Tap to pulse” once, near the pointer or lower edge. Use the existing [pointer binding](../packages/core/src/attach-pointer.ts) and [shader ripple](../packages/core/src/shaders/post.glsl) to displace and brighten the light at the contact point. Enable the ripple on the preview frame only. Let it decay over the existing 1.6 seconds. A new tap moves the origin. Keep authored pointer settings, undo, URLs and exports unchanged. Give keyboard users a **Pulse** action at centre. Taps on controls never fire it.
- [ ] **Pause** / Space freezes motion and any Gallery countdown or blend. Suppress pulses and their hint while paused or in reduced motion. Reduced motion starts still, with instant layout changes, no parallax and manual room changes. Keep an accessible **Edit** button available without hover. Focused controls handle their own keys. Suspend editor shortcuts while playing.

**Pass** when ten round trips, including a rapid exit during expansion, preserve the project, history, URL, selection and starting playhead. Try a paused two-layer edit with a local image, a running Bounce timeline and a 3D overlay. Check for blank frames, duplicate loops and a pulse leaking back into Edit. Verify A’s layout independently and require B1 before signing off keyframed playback.

### B · Repair motion and make sharing predictable

**Reproduce** in a fresh editor with **Projects → Import JSON** and [the Aperture test scene](assets/008-aperture-scale.json). Pause, seek to 0, 4 and 8 seconds, then play from zero. The test scene reduces the audit export to its scale track and rounds the second keyframe to 8s.

| Seconds | Expected Scale | Current value sent to the shader |
| ---: | ---: | ---: |
| 0 | 1.15× | 0.20× |
| 4 | 0.675× | 0.20× |
| 8 | 0.20× | 0.20× |

The browser showed the small opening even after seeking back to zero. A separate check with the editor’s recording WebGL test double confirmed the three uploads above. The scene JSON kept both values. Reloading the editor URL lost the timeline.

**B1 · Render the sampled frame**

- [ ] Add a failing test around [applyTimeline](../apps/editor/lib/frame-state.ts) and the [layer uniforms](../packages/core/src/engine.ts#L1835-L1838). The sampler writes Scale at the top level, while the engine reads `layer.scale`. Test the recorded `u_scale` for all three times.
- [ ] Bind each layer track to its target at authoring or import. Preserve that identity through selection, reorder, undo and [JSON round trips](../apps/editor/lib/scene-document.ts). The current importer groups values by time alone. Test two layers keyed at the same time. Keep global effects separate.
- [ ] Apply speed, complexity, scale and distortion to a copy of the target layer. Sample on paused seeks as well as playback in [Canvas](../apps/editor/components/Canvas.tsx#L228-L259). Keep base edits separate from sampled values. Verify that changing a paused value and adding a keyframe still works.

**Pass** when the table matches during paused seeks, playback in both modes and capture, only the targeted layer changes, and Loop, Bounce and Once still behave at their boundaries.

**B2 · Make links and exports predictable**

- [ ] First, give each destination its own warning in [ExportModal](../apps/editor/components/ExportModal.tsx) and Share. Today “Ready” describes a render plan built from a scene document. Check the actual encoded destination for omissions. Offer scene JSON when a link loses keyframes.
- [ ] After B1, add a versioned timeline payload for editor links and embeds. Keep old links readable. Update [URL sync](../apps/editor/lib/url-sync.ts), the [codec](../packages/schema/src/url.ts) and [embed playback](../apps/editor/app/embed/page.tsx) together. Persist authored tracks and playback settings, excluding the moving cursor. Above the 6 KiB limit, block stale or empty copies and offer JSON.
- [ ] Let WebM and GIF record the timeline duration from zero alongside their existing short presets. Show duration and dimensions before recording. Use the same time sampling as preview and keep portable code limitations visible.

**Pass** when the fixture survives reload, remix and iframe playback at all three sample times. Verify an old link, an oversized scene, reduced motion in the embed and a 10s recording. Keep the warning until each destination passes.

### C · Let the current scene lead into Gallery

![Four stages of the prototype dissolve from Aperture to Ember cove](assets/004-crossfade.jpg)

*004 prototype · Aperture to Ember cove at 0%, 35%, 70% and 100% mix.*

- [ ] In Play, **Gallery** or **G** starts the sequence on the same canvas. The current edit gets the first full interval. If it matches a catalogue room exactly, continue from its successor. Otherwise follow it with the first room. **Stop gallery** or **G** returns to Play on the original shader. **Edit** / **Esc** returns directly to the editor from either mode.
- [ ] Feed [004’s room and transition logic](004-gallery-mode.md) into the existing frame callback via a temporary session in a ref. Keep the live project out of the catalogue. Pass frames directly to the mounted engine. Leave the preset store, URL and browser tabs alone. Skip the standalone arrival ramp. Derive the countdown, blend and sound from one clock that stops while paused, hidden or waiting for the next shader. Update countdown text only when the displayed second changes.
- [ ] Start with **24 seconds in a room and a 6-second dissolve**. Count down to the start of the dissolve, then show “Aperture → Cove” until it settles. A pulse leaves the clock alone. **Previous/Next** or arrow keys start a 4-second dissolve. When paused or in reduced motion, show the selected still immediately. During a blend, shorten the remaining passage without reversing or jumping. Wrap the curated sequence. Hide navigation and the countdown for a single scene.
- [ ] Preload the next shader while the current scene stays live. Check the first transition separately. [004’s mixer](assets/004-gallery.ts.txt) assumes single-layer rooms with matching unblended globals. For a layered edit, custom shader or incompatible effects, retain its last rendered colour in a temporary GPU texture and dissolve that into the prepared room in the same engine. Fade any separate 3D overlay with the outgoing image. Release temporary resources on completion, cancellation or context loss. If the first room fails to load, stay in Play and offer retry. On later failures keep the last good room visible. Never flatten the saved project.
- [ ] Keep the pulse available across rooms. Disable continuous pointer drift in curated rooms by default. **Edit this room** is a separate, explicitly labelled link for a settled catalogue preset. Open `/editor?preset=<id>` in a new tab with `noopener`, preserving the original session. Hide it during blends and on local edits.

**Pass** with a controlled clock at 0, 24, 27 and 30 seconds. Expect the edit, the start of the blend, an even mix and the settled room. Pause mid-blend, hide the tab for a minute, resume, skip repeatedly and exit halfway through a transition. Verify no catch-up, missed input, extra history entry, blank frame or lost local asset. Repeat with a slow compile and a failed one.

#### Public entry

Finish [004 steps 3–8](004-gallery-mode.md) for standalone `/gallery` and direct single-scene links. Its entrance screen and **Leave** action belong only to that route. Follow up with a viewport-sized Aperture on the [landing page](../apps/editor/app/page.tsx), **Edit this scene** as the primary action and a quieter **Explore gallery** link. Preserve the still fallback and Pause. Replace the six-card [tour](../apps/editor/components/Onboarding.tsx) with a dismissible hint and on-demand help. Check that opening a named room for editing never flashes the default preset.

### D · Phone and keyboard controls

- [ ] At 390 × 844, Loop, Bounce and Once overlap. The drawer button covers part of Duration. Collapse the modes into a labelled menu in [Timeline](../apps/editor/components/Timeline.tsx), move the launcher clear of the track and give the [drawer](../apps/editor/components/MobileDrawerBody.tsx) a shallow position for live adjustments.
- [ ] Let focused buttons, switches, fields and dialogs handle keys before editor shortcuts. Space on the Pointer switch currently pauses playback. Make the playhead keyboard-seekable and markers focusable with an accessible remove action.
- [ ] Distinguish Cove and Ember cove in the layer list and [Presets](../apps/editor/components/PresetsPanel.tsx). Expose the selected preset and clear an exact match after a custom edit.

**Pass** at 320, 390, 768 and 1280px widths. Verify visible focus, no overlapping targets, usable touch controls on a phone, and no global shortcut firing inside an active control.

### E · Sound, depth and HDR

- [ ] **[Sound](007-gallery-sound.md)** starts off on every visit. After 007, reuse its colour-derived chord in Play and Gallery. Only **Sound** or **M** enables audio. A pulse stays silent unless sound is on. Crossfade chords with the visual blend, suspend when paused or hidden and release audio on mute or return to Edit. Keep visuals usable if audio fails. Listen on headphones and speakers before release.
- [ ] **[Chamber](003-chamber-light-field.md)** adds a floor reflection between Aperture and Cove. Update the programme and its tests together. With [parallax](006-chamber-pointer-eye.md), moving sideways shifts the far wall while the near frame stays fixed. Test in Edit and Play at zero and normal strength in portrait and landscape.
- [ ] **[Gallery HDR](005-gallery-hdr.md)** needs a real HDR display and a standard-range comparison. Check the first dissolve from a custom edit as well as curated pairs. Ship independently of sound.

## Release checks

For each implementation PR, run `pnpm lint`, `pnpm test` and `pnpm build`. For rendering changes, run `pnpm test:parity`, compare fixed-time frames on a real GPU and regenerate thumbnails for changed presets.

Record the browser, device, screenshots and frame times at rest and during a transition at the same resolution before and after. Include touch, keyboard, reduced motion and denied fullscreen. Hold release for a blank transition, a lost edit, or a destination marked ready that changes the tested motion.
