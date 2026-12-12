# Plan 008 · Immersive viewing and reliable motion

**Proposed · 12 December 2026 · Audited on `8528df7`**

Let someone open Wavr, move the light, watch it fill the screen and edit the scene that caught their eye. A designer should also be able to hide every control in one action without losing work.

| Cove + Halo in the editor | The same layers in the existing embed |
| --- | --- |
| ![Editor with the layer stack and timeline visible](assets/008-editor.jpg) | ![A glowing ring floating inside a blue rim that meets the screen edges](assets/008-embed.jpg) |

The right image shows the visual target for **View**. Both captures are from the current app. The embed was opened directly with the editor hash. It cannot preserve a timeline today.

## Delivery order

Start with **A** for immediate visual impact and **B** for the playback defect. **C** and **D** can proceed independently. Ship these as small PRs, then add depth and sound in **E**. Track each completed item here with its PR number.

| Work | Prerequisite | What a user can do |
| --- | --- | --- |
| A · View the current edit | None | Enter and leave a full-window preview in one action |
| B · Repair motion | None | Scrub, play and capture the same keyframed scene |
| C · Open the gallery | [004](004-gallery-mode.md), adapted below | Explore existing rooms and edit a favourite |
| D · Fix phone and keyboard controls | None | Operate the timeline without collisions |
| E · Add depth, HDR and sound | C, then each linked plan’s dependencies | Experience a coherent sequence of rooms |

### A · View the current edit

- [ ] Add **View** to [TopBar](../apps/editor/components/TopBar.tsx), the command menu and shortcut help. Use a labelled icon on narrow screens. Reserve **G** for the separate gallery.
- [ ] In [EditorPage](../apps/editor/app/editor/page.tsx), keep the existing canvas, optional 3D overlay and engine mounted. Hide the bars, sidebar, tour and drawer, and remove hidden controls from keyboard navigation. Resize through the existing observer. Never navigate through a hash to preview local work.
- [ ] Show **Play/Pause** and **Exit view** on tap, pointer movement or keyboard focus. Fade controls after inactivity, keeping focused controls visible. Escape and Exit restore the previous panel, scroll and focus. A paused scene stays at its playhead. A playing scene continues without restarting.

**Pass** when ten enter/exit cycles leave the scene, selection, undo stack and URL intact. Check a paused two-layer project with an unsaved image, a running timeline and a 3D overlay. Watch for black frames and duplicate render loops.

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

**Pass** when the table matches during seek, playback and capture, only the targeted layer changes, and Loop, Bounce and Once still behave at their boundaries.

**B2 · Make links and exports predictable**

- [ ] First, give each destination its own warning in [ExportModal](../apps/editor/components/ExportModal.tsx) and Share. Today “Ready” describes a render plan built from a scene document. Check the actual encoded destination for omissions. Offer scene JSON when a link loses keyframes.
- [ ] After B1, add a versioned timeline payload for editor links and embeds. Keep old links readable. Update [URL sync](../apps/editor/lib/url-sync.ts), the [codec](../packages/schema/src/url.ts) and [embed playback](../apps/editor/app/embed/page.tsx) together. Persist authored tracks and playback settings, excluding the moving cursor. Above the 6 KiB limit, block stale or empty copies and offer JSON.
- [ ] Let WebM and GIF record the timeline duration from zero alongside their existing short presets. Show duration and dimensions before recording. Use the same time sampling as preview and keep portable code limitations visible.

**Pass** when the fixture survives reload, remix and iframe playback at all three sample times. Verify an old link, an oversized scene, reduced motion in the embed and a 10s recording. Keep the warning until each destination passes.

### C · Gallery and first visit

- [ ] Ship [004](004-gallery-mode.md) first for a separate, silent `/gallery` with its own clock and one renderer. Start with the existing catalogue. Keep the current room visible until the next is ready. Test pause, manual advance, hidden tabs, Escape and a full-window fallback if fullscreen fails.
- [ ] **004 Step 5** covers the public gallery and sitemap link. In the editor, **G** opens the curated gallery in a separate tab, leaving local work mounted. Use **View** for the current edit. Keep direct shared-scene URLs for supported scenes. Check the return path in Step 6.
- [ ] In a follow-up PR, give the [landing page](../apps/editor/app/page.tsx) a viewport-sized Aperture with one **Edit this scene** action and a quieter **Explore gallery** link. Preserve the still thumbnail, Pause and reduced-motion behaviour. Replace the six-card [tour](../apps/editor/components/Onboarding.tsx) with a dismissible edge hint and on-demand help.
- [ ] In Gallery, **Edit this scene** opens the settled room via the existing `/editor?preset=<id>` route. During a transition, wait for the destination to settle before offering Edit. Keep the room name, Pause and Leave available by touch and keyboard. Reduced motion starts still with manual navigation.

**Pass** when a first visit can go from light to a named room to the matching editable preset without an intervening tour or a flash of the default preset. Returning to the original editor must keep its unsaved state.

### D · Phone and keyboard controls

- [ ] At 390 × 844, Loop, Bounce and Once overlap. The drawer button covers part of Duration. Collapse the modes into a labelled menu in [Timeline](../apps/editor/components/Timeline.tsx), move the launcher clear of the track and give the [drawer](../apps/editor/components/MobileDrawerBody.tsx) a shallow position for live adjustments.
- [ ] Let focused buttons, switches, fields and dialogs handle keys before editor shortcuts. Space on the Pointer switch currently pauses playback. Make the playhead keyboard-seekable and markers focusable with an accessible remove action.
- [ ] Distinguish Cove and Ember cove in the layer list and [Presets](../apps/editor/components/PresetsPanel.tsx). Expose the selected preset and clear an exact match after a custom edit.

**Pass** at 320, 390, 768 and 1280px widths. Verify visible focus, no overlapping targets, usable touch controls on a phone, and no global shortcut firing inside an active control.

### E · Depth and atmosphere

1. **[Chamber](003-chamber-light-field.md)**. Sequence Aperture → Chamber → Cove. Keep a common blue glow as the opening gains a floor reflection, then dissolves into a luminous rim. Update the room order and gallery tests together.
2. **[Parallax](006-chamber-pointer-eye.md)**. In the editor and View, moving sideways shifts the far wall while the near frame stays fixed. Keep pointer parallax off in the curated gallery by default. Check portrait and landscape with pointer strength zero and with reduced motion.
3. **[Gallery HDR](005-gallery-hdr.md)**. Validate on a real HDR display against the standard-range fallback. Keep this release independent of sound.
4. **[Optional sound](007-gallery-sound.md)**. Require explicit opt-in on each visit. Listen through a transition, mute, background and exit. Release audio resources on exit. Keep the gallery silent if listening tests are inconclusive.

## Release checks

For each implementation PR, run `pnpm lint`, `pnpm test` and `pnpm build`. For rendering changes, run `pnpm test:parity`, compare before/after snapshots at fixed times and check a real GPU. Regenerate thumbnails for changed presets. Keep the editor’s existing design tokens and the landing page’s static fallback.

Record the browser, device, screenshots and elapsed frame times for a steady room and a transition. Compare the same device and resolution before and after. Hold a release on blank transitions, lost edits or a destination marked ready that changes the tested motion. Ship View, gallery, HDR and sound independently so a device-specific issue can be isolated.
