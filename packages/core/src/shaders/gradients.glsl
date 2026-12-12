// Every gradient mode, each guarded so a layer program contains exactly one of
// them. The engine compiles the layer program with `#define WAVR_GRADIENT <id>`
// (ids: GRADIENT_TYPE_IDS in engine.ts). A new mode needs its own guard here and
// a branch in computeGradient() at the bottom.
//
// Every mode but image (an uploaded picture) is light: the light gradients read
// the palette as a ramp from shadow to light, the light fields read their stops
// as lights in linear light. House rules:
// - A few broad, slow forms. Fewer, wider features read as calm; many thin ones
//   read as noise and alias at 4K. Coordinates are aspect-corrected
//   (centeredUV) so forms stay round on any viewport.
// - A field goes to the palette through pingPong() (or a sine), never fract():
//   the palette runs back and forth and never jumps from its last colour to its
//   first.
// - Highlights and hot cores may burn toward white; nothing else adds white.
// - Pixel-scale detail is sized from the canvas height, so a 4x export is the
//   same picture, and nothing jumps in time.
// Mouse interaction is mouseWarp() in layer.glsl, not here.

// ============================================================
// Light gradients
// ============================================================
// Light on a surface or in the dark: a mirror, a film, a planet's limb, a leak,
// smoke, a glass orb, silk in a current, a breathing light. Their palette is a
// light ramp, from the deepest shadow (the first stop) to the brightest light
// (the last), so they need a palette that starts dark and ends light (their
// presets have one).

// liquidChrome: flowing mirror metal. A smooth, slow height field (domain-warped
// simplex, a few broad folds) lit as a perfect mirror: the surface normal reflects
// the view vector into a fake studio (dark floor, bright horizon strip, soft sky)
// whose tones are palette positions. The horizon strip snakes along the folds; a
// tight specular streak rides the crests.
#if WAVR_GRADIENT == 17
float chromeHeight(vec2 p, float time) {
  float f = 0.16 + 0.11 * u_complexity;
  time *= 0.35;
  vec2 q = p * f * vec2(0.8, 1.15);
  vec2 w = vec2(snoise(q * 0.9 + vec2(0.0, time * 0.05)),
                snoise(q * 0.9 + vec2(5.2, 1.3 - time * 0.04)));
  q += (0.25 + 1.0 * u_distortion) * w;
  float h = snoise(q + vec2(time * 0.04, 0.0));
  h += 0.18 * snoise(q * 1.8 + w * 0.6 + vec2(3.7, time * 0.06));
  return h / f;
}

float chromeBand(float y, float centre, float lo, float hi) {
  return smoothstep(centre - lo, centre, y) * (1.0 - smoothstep(centre, centre + hi, y));
}

// Studio environment along the reflected direction's elevation `y` (tilted
// horizon already folded in); returns a palette position (0 = darkest stop,
// 1 = lightest). `a` is the edge softness of the one hard edge.
float chromeStudio(float y, float rx, float a) {
  // overall vertical ramp: graphite floor, steel sky
  float base = 0.045 + 0.40 * pow(smoothstep(-1.0, 0.9, y), 1.35) + 0.06 * smoothstep(-0.5, 0.5, rx);
  // a dim floor-reflection strip
  float floorStrip = 0.20 * chromeBand(y, -0.42, 0.10, 0.16);
  // the horizon strip: hard lower edge, soft upper shoulder
  float strip = smoothstep(-0.02 - a, -0.02 + a, y) * (1.0 - smoothstep(0.04, 0.22, y));
  // a broad softbox overhead
  float box = chromeBand(y, 0.62, 0.20, 0.22) * smoothstep(-0.9, -0.2, rx) * 0.38;
  return clamp(mix(base + floorStrip + box, 1.0, strip), 0.0, 1.0);
}

// The studio box-filtered over the pixel's footprint in y (five taps), so edges
// that sweep past faster than a pixel blur instead of stitching.
float chromeEnv(vec3 r) {
  float y = r.y + 0.14 * r.x;
  float fw = fwidth(y);
  float a = 0.012 + 0.3 * fw + 0.30 * u_softness;
  float s = 0.0;
  for (int i = -2; i <= 2; i++) s += chromeStudio(y + float(i) * 0.3 * fw, r.x, a);
  return s * 0.2;
}
#endif

#if WAVR_GRADIENT == 17
vec3 liquidChromeGradient(vec2 uv, float time) {
  vec2 p = centeredUV(uv) * u_scale;
  float e = 0.006;
  float hx0 = chromeHeight(p - vec2(e, 0.0), time);
  float hx1 = chromeHeight(p + vec2(e, 0.0), time);
  float hy0 = chromeHeight(p - vec2(0.0, e), time);
  float hy1 = chromeHeight(p + vec2(0.0, e), time);
  vec2 g = vec2(hx1 - hx0, hy1 - hy0) / (2.0 * e);
  float relief = 0.8 + 0.8 * u_distortion;
  vec3 n = normalize(vec3(-g * relief, 1.0));
  vec3 v = vec3(0.0, 0.0, 1.0);
  vec3 r = reflect(-v, n);
  float s = chromeEnv(r);
  vec3 col = getGradientColor(s);
  // tight specular streak from a key light (softness widens it toward satin)
  vec3 l = normalize(vec3(-0.45, 0.55, 0.7));
  float d = dot(n, normalize(l + v));
  float sc = mix(1.0 / 300.0, 1.0 / 30.0, u_softness);
  float sc2 = sc + 0.9 * fwidth(d);
  float spec = exp(-(1.0 - d) / sc2) * (sc / sc2);
  col += spec * getGradientColor(1.0);
  return col;
}
#endif

// iridescentFoil: holographic thin-film foil. A broad, gently folded metallised
// sheet reflecting a soft studio. The reflection is tinted by a thin film: the
// palette position is the film thickness (a slow field across the sheet) plus the
// viewing angle (the height of the reflected ray), so colour shifts across the
// folds along with the light instead of sitting on them.
#if WAVR_GRADIENT == 18
float foilHeight(vec2 p, float time) {
  float f = 0.14 + 0.08 * u_complexity;
  time *= 0.42;
  vec2 q = p * f * vec2(0.85, 1.1);
  vec2 w = vec2(snoise(q * 0.9 + vec2(0.0, time * 0.05)),
                snoise(q * 0.9 + vec2(5.2, 1.3 - time * 0.04)));
  q += (0.25 + 0.9 * u_distortion) * w;
  float h = snoise(q + vec2(time * 0.04, 0.0));
  h += 0.15 * snoise(q * 1.9 + w * 0.6 + vec2(3.7, time * 0.06));
  return h / f;
}

// Brightness of the soft studio along elevation y: dark floor, a bright
// horizon band with a crisp lower edge, a gently darker sky.
float foilStudio(float y, float a) {
  float floorTone = 0.04 + 0.22 * smoothstep(-0.9, -0.05, y);
  float band = smoothstep(-0.03 - a, -0.03 + a, y) * (1.0 - smoothstep(0.02, 0.5, y));
  float sky = 0.42 - 0.16 * smoothstep(0.2, 1.0, y);
  return clamp(mix(floorTone, sky, smoothstep(-0.03 - a, -0.03 + a, y)) + 0.62 * band, 0.0, 1.0);
}
#endif

#if WAVR_GRADIENT == 18
vec3 iridescentFoilGradient(vec2 uv, float time) {
  vec2 p = centeredUV(uv) * u_scale;
  float e = 0.006;
  float hx0 = foilHeight(p - vec2(e, 0.0), time);
  float hx1 = foilHeight(p + vec2(e, 0.0), time);
  float hy0 = foilHeight(p - vec2(0.0, e), time);
  float hy1 = foilHeight(p + vec2(0.0, e), time);
  vec2 g = vec2(hx1 - hx0, hy1 - hy0) / (2.0 * e);
  vec3 n = normalize(vec3(-g * (0.45 + 0.7 * u_distortion), 1.0));
  vec3 v = vec3(0.0, 0.0, 1.0);
  vec3 r = reflect(-v, n);

  // soft studio, box-filtered over the pixel footprint like liquidChrome
  float y = r.y + 0.12 * r.x;
  float fw = fwidth(y);
  float a = 0.02 + 0.3 * fw + 0.30 * u_softness;
  float L = 0.0;
  for (int i = -2; i <= 2; i++) L += foilStudio(y + float(i) * 0.3 * fw, a);
  L = smoothstep(0.10, 0.85, L * 0.2);

  // thin film: thickness field + viewing angle, through a sine (no crease)
  float tau = 0.5 + 0.5 * snoise(p * 0.38 + vec2(2.0, time * 0.03));
  float phi = 2.0 * tau + 1.5 * clamp(y, -1.0, 1.0);
  vec3 film = getGradientColor(0.25 + 0.75 * (0.5 - 0.5 * cos(3.14159 * phi)));
  vec3 dark = getGradientColor(0.0);

  // the brightest part of the studio is pearl-white; film shows as it falls off,
  // and darker film is also deeper (saturated) rather than a muddy brown
  vec3 pearl = getGradientColor(1.0);
  vec3 tint = getGradientColor(0.25);
  vec3 deep = pow(mix(film, tint, 0.55 * (1.0 - L)), vec3(1.0 + 1.3 * (1.0 - L)));
  vec3 col = mix(dark, mix(deep, pearl, 0.35 * smoothstep(0.75, 1.0, L)), L);
  vec3 l = normalize(vec3(-0.45, 0.55, 0.7));
  float d = dot(n, normalize(l + v));
  float sc = mix(1.0 / 260.0, 1.0 / 30.0, u_softness);
  float sc2 = sc + 0.9 * fwidth(d);
  col += exp(-(1.0 - d) / sc2) * (sc / sc2) * mix(film, vec3(1.0), 0.7);
  return col;
}
#endif

// horizonGlow: a huge dark planet below the frame, lit along its upper limb by a
// thin crisp rim, with atmospheric scattering fading up into a dark sky.
// One evaluation per pixel: a planet SDF, three scale-height exponentials, one
// 3-octave fbm for the drifting variation, one hashed star cell.
#if WAVR_GRADIENT == 19
// Light -> colour. `i` is emitted light (can exceed 1). The palette runs from the
// sky's ink to the lightest stop; past the end it burns toward white.
vec3 horizonGlowTone(float i, float tint) {
  float t = pow(1.0 - exp(-i * 1.1), 1.18);
  vec3 c = getGradientColor(clamp(t + tint, 0.0, 1.0));
  vec3 hot = mix(getGradientColor(1.0), vec3(1.0), 0.7);
  return mix(c, hot, smoothstep(1.1, 3.4, i));
}

// A sparse field of faint, crisp stars. Cells are sized in pixels from
// u_resolution.y so a 4K export has the same stars, just sharper.
float horizonGlowStars(vec2 uv, float time) {
  float px = u_resolution.y / 540.0;
  float cellPx = 52.0 * px;
  vec2 g = uv * u_resolution / cellPx;
  vec2 cell = floor(g);
  vec2 h = hash22(cell + 31.7);
  float present = step(clamp(0.82 - 0.1 * u_complexity, 0.0, 0.9), hash(cell + 9.1));
  vec2 pos = 0.18 + 0.64 * h;
  vec2 d = (fract(g) - pos) * cellPx;
  float sigma = 0.6 * px;
  float core = exp(-dot(d, d) / (2.0 * sigma * sigma));
  float mag = pow(hash(cell + 3.3), 4.0);
  float twinkle = 0.8 + 0.2 * sin(time * 1.1 + h.x * 40.0);
  return present * core * (0.28 + 1.1 * mag) * twinkle;
}
#endif

#if WAVR_GRADIENT == 19
vec3 horizonGlowGradient(vec2 uv, float time) {
  // One "pixel" in canvas heights, as at 540 lines: crisp edges keep the same share
  // of the frame in a 4K export (and never get thinner than a device pixel).
  float px = max(1.0 / u_resolution.y, 1.0 / 540.0);
  vec2 p = centeredUV(uv);

  // The planet: top of the limb sits low in the frame, centre far below it.
  float R = 2.1 * u_scale;
  float topY = -0.20;
  vec2 c = vec2(0.0, topY - R);
  vec2 q = p - c;
  float d = length(q) - R;                          // + sky, - planet
  float s = atan(q.x, q.y) * R;                     // arc length along the limb, 0 = top

  // Where the sun sits on the limb: drifts slowly, never jumps.
  float s0 = 0.22 + 0.24 * sin(time * 0.23) + 0.06 * sin(time * 0.61 + 1.3);
  float along = (s - s0) / 0.85;
  float lit = exp(-along * along);                  // 1 at the bright spot
  float wide0 = exp(-pow(along * 0.5, 2.0));

  // Drifting variation inside the glow: clouds of scatter creeping along the limb.
  float wob = u_distortion;
  vec2 np = vec2(s * 1.7 - time * 0.16, d * 3.4 - time * 0.07);
  float n = fbm(np + vec2(0.0, 4.0), 3);
  // Plumes: the glow climbs higher in some stretches of the limb than others.
  float plume = snoise(vec2(s * 1.9 - time * 0.11, 5.0 + time * 0.045));
  float hgt = max(d, 0.0) * (1.0 + 0.35 * wob * n) / (1.0 + 0.9 * wob * plume * (0.3 + 0.7 * wide0))
            * (1.0 + 0.06 * sin(time * 0.31));

  // Atmospheric scattering: a tight inner layer, a mid one, a broad faint one.
  float spread = mix(0.85, 1.2, clamp(u_softness, 0.0, 1.0));
  float inner = exp(-hgt / (0.016 * spread));
  float mid = exp(-hgt / (0.072 * spread));
  float outer = exp(-hgt / (0.26 * spread));
  float wide = exp(-pow(along * 0.62, 2.0));
  // A halo around the sun's point on the limb: the one place the sky goes warm.
  vec2 sunP = c + R * vec2(sin(s0 / R), cos(s0 / R));
  float sd = length(p - sunP);
  float halo = exp(-sd * sd / 0.075) * 0.55 + exp(-sd / 0.07) * 0.35;
  // Airglow: a faint, thin veil riding parallel to the limb.
  float veil = exp(-pow((hgt - 0.05) / 0.011, 2.0)) * (0.10 + 0.08 * n) * (0.3 + 0.7 * wide);
  float atmos = veil + 0.80 * inner * (0.25 + 0.75 * lit)
              + 0.85 * mid * (0.22 + 0.78 * lit)
              + 0.62 * outer * (0.10 + 0.90 * wide)
              + halo * (0.6 + 0.4 * smoothstep(0.0, 0.1, d));
  atmos *= 1.0 + 0.7 * wob * n * (0.4 + 0.6 * lit);

  // The rim: a thin, crisp line right on the limb, strongest where the sun is.
  float aa = 1.1 * px;
  float rimW = mix(1.0, 2.4, clamp(u_softness, 0.0, 1.0)) * 1.15 * px;
  float skyMask = smoothstep(-aa, aa, d);
  float rimLine = exp(-max(d, 0.0) / rimW) * skyMask;
  float rim = rimLine * (0.18 + 3.4 * pow(lit, 1.3));

  // An anamorphic streak through the hot spot, hugging the limb.
  float streak = exp(-abs(d) / (3.5 * px)) * exp(-abs(s - s0) / 0.30) * 0.9 * lit;

  // Limb glow just inside the disc: the atmosphere seen edge-on.
  float limb = exp(-max(-d, 0.0) / (4.0 * px)) * (1.0 - skyMask) * lit * 0.5;
  // Faint earthshine on the planet body, deeper toward the limb.
  float body = (1.0 - skyMask) * exp(max(d, -0.4) / 0.11) * 0.05 * (0.4 + 0.6 * lit);

  float I = atmos * skyMask + rim + streak + limb + body;

  // Colour drifts with height and along the limb: cooler up, warmer at the sun.
  float tint = -0.06 * smoothstep(0.0, 0.6, d) + 0.05 * (lit - 0.5) + 0.07 * exp(-sd * sd / 0.12);
  vec3 col = horizonGlowTone(I, tint);

  // Stars, only in dark sky.
  float dark = 1.0 - smoothstep(0.015, 0.16, atmos);
  float stars = horizonGlowStars(uv, time) * skyMask * dark * smoothstep(0.0, 0.1, d);
  col += stars * mix(getGradientColor(1.0), vec3(1.0), 0.6);

  return col;
}
#endif

// Light leak: a flare sweeps across the film gate, passing through a
// curtain of ragged light at the edge. Streaks and lens reflections track
// the moving hot core. The palette runs from the film base to burnt white.
#if WAVR_GRADIENT == 20
vec2 lightLeakWarp(vec2 p, float time) {
  return vec2(snoise(p * 1.25 + vec2(time * 0.13, 3.0)),
              snoise(p * 1.25 + vec2(8.0, -time * 0.15)));
}

// One stretched lobe: core, body and skirt of light around `centre`.
float lightLeakLobe(vec2 p, vec2 centre, vec2 stretch, float tilt) {
  vec2 d = p - centre;
  float c = cos(tilt);
  float s = sin(tilt);
  vec2 e = vec2(c * d.x - s * d.y, s * d.x + c * d.y) / stretch;
  float r = length(e);
  float hot = 2.3 * exp(-pow(r / 0.14, 1.8));
  float body = 0.95 * exp(-pow(r / 0.34, 1.25));
  float skirt = 0.12 * exp(-r / 0.80);
  return hot + body + skirt;
}
#endif

#if WAVR_GRADIENT == 20
vec3 lightLeakGradient(vec2 uv, float time) {
  float aspect = u_resolution.x / u_resolution.y;
  // One "pixel" in canvas heights, as at 540 lines: the crisp line keeps the same
  // share of the frame in a 4K export (and never gets thinner than a device pixel).
  float px = max(1.0 / u_resolution.y, 1.0 / 540.0);
  vec2 p = centeredUV(uv);
  float wobAmt = 0.45 + 1.1 * u_distortion;
  float S = u_scale * min(1.0, sqrt(aspect));

  // Smooth domain warp: organic, slowly drifting boundaries (no spikes).
  vec2 pw = p + 0.15 * wobAmt * lightLeakWarp(p, time);
  // A coarser field makes the light swell and recede in patches.
  float leakPatch = fbm(p * 0.9 + vec2(-time * 0.12, time * 0.09) + 11.0, 3);

  float edge = 0.5 * aspect;
  // The light source drifts across the film gate, catching the lens
  // whenever it comes into view. It keeps moving between exposures.
  float sweep = 0.5 + 0.5 * sin(time * 0.85 + 0.3);
  float swellA = 0.78 + 0.28 * sweep + 0.25 * sin(time * 1.49);
  float yA = 0.29 * cos(time * 0.74 + 0.71);
  vec2 cA = vec2(edge * (1.04 - 0.72 * sweep), yA);

  // The curtain: light hugging the right border, deeper and brighter in some
  // stretches than others (1D noise along the edge), always strongest at the edge.
  float inward = max(edge - pw.x, 0.0);
  float n1 = snoise(vec2(pw.y * 2.6 + 2.0, time * 0.17));
  float n2 = snoise(vec2(pw.y * 5.5 - 6.0, time * 0.22));
  float depth = (0.1 + 0.23 * (0.5 + 0.5 * n1) + 0.15 * sweep) * S;
  float strength = 0.34 + 0.50 * (0.5 + 0.5 * n2);
  float curtain = strength * exp(-pow(inward / depth, 0.85)) * (0.70 + 0.30 * smoothstep(-0.9, 0.3, -abs(pw.y - 0.05)));

  // Leak A: the hot core on the curtain, with an amber lobe below and a redder
  // one high up.
  float I = swellA * (
      1.05 * lightLeakLobe(pw, cA, vec2(0.80, 0.44) * S, 0.06)
    + 0.46 * lightLeakLobe(pw, vec2(edge + 0.10, -0.26 + 0.05 * sin(time * 0.17 + 2.0)), vec2(0.66, 0.28) * S, -0.18)
    + 0.34 * lightLeakLobe(pw, vec2(edge - 0.02, 0.74), vec2(0.50, 0.22) * S, 0.25)
    + curtain);

  // Leak B: past the lower-left corner, smaller and redder, out of phase.
  float swellB = 0.93 + 0.38 * sin(time * 0.77 + 2.4);
  I += swellB * (
      0.70 * lightLeakLobe(pw, vec2(-edge + 0.08 * cos(time), -0.4 - 0.16 * sin(time * 0.51)), vec2(0.90, 0.50) * S, -0.35)
    + 0.26 * lightLeakLobe(pw, vec2(-edge - 0.12, -0.12), vec2(0.56, 0.28) * S, 0.2));

  I *= 0.9 + 0.22 * (0.5 + 0.5 * leakPatch);
  // Light dragged sideways through the lens: soft level streaks across the whole
  // leak (blurred, never hairline), strongest where the light is.
  float drag = snoise(vec2(p.x * 1.1 + 5.0, p.y * 14.0 + time * 0.05));
  I *= 1.0 + 0.055 * drag * smoothstep(0.05, 0.6, I);

  // Where the main core really lands on screen (the warp has pushed it): the
  // straight optical line is laid on that point, un-warped, as a lens would.
  vec2 core = cA - 0.15 * wobAmt * lightLeakWarp(cA, time);
  vec2 dc = p - core;
  float reachA = abs(dc.x);
  float inFrame = smoothstep(0.0, 0.03, edge - p.x);

  // Streak: a short soft smear plus one crisp, perfectly level anamorphic line.
  float sn = snoise(vec2(dc.y * 15.0 + 7.0, time * 0.13));
  float smear = pow(max(0.0, 0.5 + 0.5 * sn), 3.0);
  I += smear * 0.20 * exp(-reachA / 0.20) * exp(-pow(abs(dc.y) / 0.28, 2.0)) * inFrame;
  I += 1.15 * exp(-pow(abs(dc.y) / (1.1 * px), 2.0)) * exp(-reachA / 0.4) * inFrame;

  // Out-of-focus reflections of the iris drift against the moving flare.
  // Their brightest edge faces the source, fading as it leaves the lens.
  float iris = 0.14 + 0.16 * u_softness;
  vec2 ghost = p + core * 0.82;
  float ring = length(ghost) / (iris * S);
  float rim = exp(-abs(ring - 1.0) / (0.025 + 0.15 * u_softness));
  float falloff = smoothstep(-0.02, 0.12, dot(ghost, core));
  float scatter = 0.5 + 0.11 * u_complexity;
  I += scatter * sweep * (falloff * 0.73 * rim + 0.14 * exp(-ring * ring));
  I += 0.38 * sweep * exp(-length(p + 0.23 * core) / (0.065 * S));

  // Film base fog.
  I += 0.006;

  // Light through a heat ramp: black, plum, crimson, orange, amber, cream; past
  // that it burns out to white. The curve keeps faint light near black so most of
  // the frame stays negative space.
  float t = pow(1.0 - exp(-I * 1.15), 1.3);
  vec3 col = getGradientColor(clamp(t, 0.0, 1.0));
  vec3 hot = mix(getGradientColor(1.0), vec3(1.0), 0.55);
  col = mix(col, hot, smoothstep(1.7, 4.2, I));
  // Reserve the extra stop for the flare. The film base stays dark.
  if (framePeak() > 1.0) {
    float gain = mix(1.0, framePeak(), smoothstep(0.18, 1.3, I));
    col = linearToSrgb(srgbToLinear(col) * gain);
  }
  return col;
}
#endif

// inkSmoke: a plume of ink or incense smoke in dark water. Fine strands leave a
// point at the lower left and fan out as they rise; the whole plume is read at
// a point carried along a curl (divergence-free) flow whose strength grows with
// height, so the strands start straight and end up folding, curling and
// shearing like something advected, not like cloud fbm. Soft veils and darker
// sheets sit in the same flow for depth.
// Palette convention: stop 0 = the water, the last stop = the brightest strand.
#if WAVR_GRADIENT == 21
// Curl of a scalar noise potential: a velocity field with no sources or sinks.
vec2 inkSmokeCurl(vec2 q) {
  float e = 0.06;
  float n0 = snoise(q);
  float nx = snoise(q + vec2(e, 0.0));
  float ny = snoise(q + vec2(0.0, e));
  return vec2(ny - n0, -(nx - n0)) / e;
}

// Carry the point p along the flow: big slow eddies first, then smaller ones.
vec2 inkSmokeAdvect(vec2 p, float time, float amount) {
  float h = smoothstep(-0.55, 0.55, p.y);
  float a = amount * (0.12 + 0.88 * h);
  vec2 q = p;
  q.x += 0.04 * sin(p.y * 2.6 + time * 0.35) * (0.3 + h);
  q += a * 0.17 * inkSmokeCurl(q * 1.1 + vec2(1.3, time * 0.05));
  q += a * 0.045 * inkSmokeCurl(q * 2.2 + vec2(7.1, -time * 0.07) + 3.0);
  q += a * 0.012 * inkSmokeCurl(q * 4.6 + vec2(-2.4, 5.5 + time * 0.09));
  return q;
}
#endif

#if WAVR_GRADIENT == 21
vec3 inkSmokeGradient(vec2 uv, float time) {
  vec2 p = centeredUV(uv) * u_scale;
  float cx = clamp((u_complexity - 1.0) / 6.0, 0.0, 1.0);
  float amount = 0.40 + 1.2 * u_distortion;

  vec2 q = inkSmokeAdvect(p, time, amount);

  // The plume's spine runs from a source at the lower left up and to the right;
  // strands fan out from it with height.
  float hq = clamp(q.y + 0.60, 0.0, 1.8);
  float spread = 0.10 + 0.90 * smoothstep(0.0, 1.3, hq);
  float spine = -0.50 + 0.55 * pow(hq, 1.15);
  float r = (q.x - spine) / spread;

  // Strands: thin lines at whole numbers of r, each with its own brightness
  // and its own stretches of life along its length.
  float Fs = 4.5 + 3.5 * cx;
  float sx = r * Fs;
  float id = floor(sx + 0.5);
  float d = abs(sx - id);
  float fwx = max(fwidth(sx), 1e-4);
  float thick = 0.5 + 0.5 * snoise(vec2(id * 1.7, q.y * 0.7));
  float wpx = mix(0.7, 1.9, thick);
  float line = exp(-(d / (fwx * wpx)) * (d / (fwx * wpx)));
  float hw = min(0.09 + 3.0 * fwx, 0.22);
  float halo = exp(-(d / hw) * (d / hw)) * 0.34;
  // Strands closer than a few pixels blur into one soft band instead of aliasing.
  float vis = 1.0 - smoothstep(0.12, 0.34, fwx);
  line = mix(0.30, line, vis);
  halo = mix(0.30, halo, vis);
  // A wide, faint sheet around each strand: where strands crowd these merge into smoke.
  // (its strength varies smoothly across strands, so no seam where one strand hands over to the next)
  float wideAmp = 0.25 + 0.75 * smoothstep(-0.3, 0.6, snoise(vec2(sx * 0.42, q.y * 0.9 + time * 0.03)));
  float wide = exp(-(d / 0.40) * (d / 0.40)) * wideAmp;
  float hid = hash(vec2(id, 7.3));
  float life = smoothstep(-0.30, 0.50, snoise(vec2(id * 3.7, q.y * 1.1 + time * 0.04)) + 0.25 * snoise(vec2(id * 1.3, q.y * 3.1)));
  float strand = (line + halo) * (0.25 + 0.75 * hid * hid) * life;
  // The plume thins out at its flanks and at the top.
  float flank = exp(-pow(abs(r) / 1.15, 2.4));
  float tip = 1.0 - smoothstep(0.85, 1.55, hq);
  float strandLight = strand * flank * (0.35 + 0.65 * tip);
  float smoke = wide * flank * (0.3 + 0.7 * tip);

  // Veils: soft translucent sheets stretched along the flow, and darker sheets.
  float vA = snoise(vec2(r * 0.9, q.y * 0.55) + vec2(4.0, time * 0.02));
  float vB = snoise(vec2(r * 2.0, q.y * 1.2) + vec2(0.0, 9.0));
  float veil = smoothstep(-0.2, 0.8, vA * 0.7 + vB * 0.3) * flank * (0.3 + 0.7 * tip);
  float darkSheet = smoothstep(0.0, 0.7, snoise(vec2(r * 1.2, q.y * 0.8) + vec2(-5.0, 2.0)));

  vec3 water = mix(getGradientColor(0.0), getGradientColor(0.07), smoothstep(0.5, -0.5, p.y));
  vec3 col = water;
  col += getGradientColor(0.18 + 0.42 * veil) * pow(veil, 1.4) * (1.0 - 0.55 * darkSheet) * 1.5;
  col += getGradientColor(0.22 + 0.45 * smoke) * smoke * (1.0 - 0.6 * darkSheet) * 1.15;
  float b = clamp(strandLight * 1.6, 0.0, 1.4);
  col += getGradientColor(0.40 + 0.60 * clamp(b, 0.0, 1.0)) * b * (1.0 - 0.35 * darkSheet) * 1.7;
  return col;
}
#endif

// Orb: suspended sheets of plasma inside a glass sphere. Looking through
// the sphere maps a ray onto two bent, counter-rotating surfaces. Light
// collects along their folds and escapes as a soft glow around the limb.
#if WAVR_GRADIENT == 22
// Signed distance to a fold in the projected sheet. Tilt the sheet about
// its centre as it turns, so ribbons foreshorten as they slide behind it.
float plasmaFold(vec3 n, float t) {
  vec2 axis = vec2(cos(t), sin(t));
  vec2 p = vec2(dot(n.xy, axis), dot(n.xy, vec2(-axis.y, axis.x)));
  p.y += 0.72 * sin(t * 1.3) * n.z;
  float turbulence = snoise(p * 1.45 + vec2(0.35 * t, n.z));
  float bend = (0.25 + 0.6 * u_distortion) * sin(p.x * (2.1 + 0.46 * u_complexity)
                                                 + 1.7 * t + 0.74 * turbulence);
  return p.y + bend + 0.25 * u_distortion * turbulence;
}
#endif

#if WAVR_GRADIENT == 22
vec3 plasmaOrbGradient(vec2 uv, float time) {
  float aspect = u_resolution.x / u_resolution.y;
  float radius = 0.34 * u_scale * min(1.0, 1.24 * aspect) * (1.0 + 0.04 * sin(time));
  vec2 q = centeredUV(uv) / radius;
  q -= 0.11 * vec2(sin(0.5 * time), cos(0.63 * time));
  float r = length(q);
  float soft = clamp(u_softness, 0.0, 1.0);
  float px = 1.0 / (u_resolution.y * radius);
  float blur = px + 0.006 + 0.043 * soft * soft;
  float shell = 1.0 - smoothstep(1.0 - blur, 1.0 + blur, r);
  vec2 key = vec2(cos(0.72 * time - 0.6), sin(0.72 * time - 0.6));
  float side = dot(q, key) / max(1.0, r);
  vec3 dark = srgbToLinear(getGradientColor(0.0));
  vec3 cold = srgbToLinear(getGradientColor(0.27));
  vec3 warm = srgbToLinear(getGradientColor(0.75));
  vec3 hot = srgbToLinear(getGradientColor(1.0));
  vec3 tint = mix(cold, warm, smoothstep(-0.45, 0.87, side));
  vec3 light = 0.27 * dark + tint * (0.27 + 0.16 * side * side) * exp(-2.65 * abs(r - 1.0));

  if (shell > 0.0) {
    vec3 n = vec3(q, sqrt(max(1.0 - r * r, 0.0)));
    float a = plasmaFold(n, 0.39 * time - 0.83);
    float b = plasmaFold(vec3(n.xy, -n.z), -0.31 * time + 2.3);
    float width = 0.05 + 0.31 * soft;
    float front = exp(-abs(a) / width);
    float back = exp(-abs(b) / (1.6 * width));
    float focus = exp(-abs(a) / (0.013 + 0.22 * width));
    float rim = pow(1.0 - n.z, 3.0);
    // The front sheet partly occludes the rear one. Both refract toward
    // the limb, where the edge picks up a curved reflection of the source.
    vec3 volume = cold * (0.04 + 0.96 * back) * (1.0 - smoothstep(-0.22, 0.58, a));
    float inner = exp(-abs(b) / (0.035 + 0.15 * width));
    volume += mix(hot, cold, 0.48) * inner * (0.5 - 0.35 * side);
    volume += warm * (0.17 * smoothstep(0.0, 0.5, a) + 0.64 * front);
    volume += hot * (0.17 + back) * (0.84 * focus + 0.4 * front);
    volume += tint * (0.048 + 1.15 * rim + 0.56 * r * r * r * r);
    float glint = exp(-abs(r - 0.91) / (0.013 + 0.04 * soft)) * smoothstep(0.62, 0.92, side);
    volume += hot * (1.75 * glint + rim * (0.52 + side * 0.47));
    light = mix(light, volume, shell);
  }

  return lightToDisplay(light * mix(1.0, framePeak(), shell));
}
#endif

// flow: broad ribbons of coloured light streaming across the frame like silk in
// a slow current. The ribbons are the level lines of the height across a
// current that runs mostly left to right and bends gently, offset by a simplex
// field domain-warped twice (the second warp reads the first); the field is
// stretched along the current and carried along it, so the ribbons ripple and
// fold as they stream through the frame. The level goes to the palette through
// pingPong, the deep stops in the troughs; a slower field picks which ribbons
// burn brightest, and their crests get a soft lift of light toward white.
// Scale is the ribbon width, complexity the number of folds, distortion the
// turbulence of the warp, softness the softness of the ribbons' edges.
#if WAVR_GRADIENT == 27
vec3 flowGradient(vec2 uv, float time) {
  vec2 p = centeredUV(uv) / u_scale;
  // The current's heading bends across the frame, and the bends drift.
  float bend = 0.18 * sin(p.x * 1.4 - time * 0.13) + 0.1 * sin(p.x * 0.6 + time * 0.08 + 2.0);
  vec2 q = vec2((p.x - time * 0.1) * 0.55, p.y + bend);
  float amt = 0.2 + 0.55 * u_distortion;
  vec2 w1 = vec2(snoise(q * 1.1 + vec2(0.0, time * 0.04)),
                 snoise(q * 1.1 + vec2(5.2, 1.3 - time * 0.035)));
  vec2 w2 = vec2(snoise(q * 1.1 + amt * w1 + vec2(1.7, 9.2 + time * 0.03)),
                 snoise(q * 1.1 + amt * w1 + vec2(8.3, 2.8 - time * 0.025)));
  float h = q.y + (0.12 + 0.12 * u_distortion) * snoise(q * 0.9 + amt * w2);
  float folds = 1.5 + 0.7 * u_complexity;
  // The smoothstep rounds pingPong's fold, which the curve below would sharpen
  // into a hairline along every crest.
  float t = smoothstep(0.0, 1.0, pingPong(h * folds + 0.3));
  // Low softness gathers each ribbon toward its crest, so its edges fall off faster.
  t = pow(t, mix(2.2, 1.3, u_softness));
  float glow = smoothstep(-0.6, 0.6, snoise(vec2(q.x * 0.6 + 3.0, h * 0.7 - time * 0.03)));
  t *= 0.62 + 0.38 * glow;
  vec3 col = getGradientColor(t);
  float crest = smoothstep(0.85, 1.0, t);
  col += crest * crest * 0.3 * mix(getGradientColor(1.0), vec3(1.0), 0.5);
  return col;
}
#endif

// pulse: a breathing light in a dark room. Swells of colour roll out from a
// slowly drifting centre on a slow beat (about 4.5 s at speed 1) and fade as
// they travel. The beat is a smoothed sawtooth, a soft attack and a long
// release with no corner in value or slope, and each swell carries it outward:
// at radius r the light is the beat as it was r / (swell speed) ago, so a
// swell's outer edge is its attack and its inner tail the release. The light
// goes to the palette like a heat ramp, the first stop where there is none.
// The radial field is warped by slow noise so the swells are organic, not
// circles. Scale is the reach, complexity how many swells are visible at once,
// distortion how organic the rings are, softness how soft they are.
#if WAVR_GRADIENT == 28
// A smoothed falling sawtooth in 0..1 (period 1): sum of a^n sin(2 pi n x) / n.
// a < 1 rounds its jump into a fast, smooth rise.
float pulseBeat(float x, float a) {
  float th = 6.2831853 * x;
  return 0.5 + 0.5 * atan(a * sin(th), 1.0 - a * cos(th)) / asin(a);
}
#endif

#if WAVR_GRADIENT == 28
vec3 pulseGradient(vec2 uv, float time) {
  vec2 p = centeredUV(uv);
  vec2 c = vec2(0.07 * sin(time * 0.13), 0.05 * cos(time * 0.11 + 1.0));
  // In reaches: the light has faded to 1/e one reach out.
  vec2 d = (p - c) / (0.42 * u_scale);
  float wob = 0.1 + 0.4 * u_distortion;
  d += wob * vec2(snoise(d * 0.6 + vec2(0.0, time * 0.04)),
                  snoise(d * 0.6 + vec2(5.2, 1.3 - time * 0.04)));
  float r = length(d);
  float lambda = 1.0 / (0.4 + 0.4 * u_complexity);
  float a = mix(0.9, 0.4, u_softness);
  // Rounded at the centre, so a new swell is born as a broad bloom, not a point.
  float rs = sqrt(r * r + 0.09) - 0.3;
  float swell = pow(pulseBeat(time / 4.5 - rs / lambda, a), mix(2.6, 1.3, u_softness));
  float centreBeat = pulseBeat(time / 4.5, a);
  float fade = exp(-r);
  float core = exp(-r * r / 0.08) * (0.3 + 0.6 * centreBeat);
  // The swells only carry light outward; the breath lifts the whole room on the beat.
  float breath = 0.7 + 0.45 * centreBeat;
  float I = (2.0 * fade * swell + 0.12 * fade + core) * breath;
  float t = 1.0 - exp(-1.1 * I);
  vec3 col = getGradientColor(t);
  vec3 hot = mix(getGradientColor(1.0), vec3(1.0), 0.6);
  return mix(col, hot, smoothstep(2.0, 3.4, I));
}
#endif

// ============================================================
// Light fields
// ============================================================
// Coloured light in a space, after light installations: an opening of light in
// a wall, a frame lit from its edges, a room seen from its mouth, a luminous
// ring in the dark, a backlit wall. These add light rather
// than walk a palette: they work in linear light, where light sums, blurs and
// spills as it does in a room (common.glsl, "Light"), and every glow is in
// closed form (blurredBox(), exponentials) rather than a blur pass, so it is
// exact at any radius and the code exports carry it. Stops mix in linear light
// too (two lights overlapping), whatever the Oklab switch says. The result
// reaches the display through lightToDisplay(), where light past white bleaches
// toward white, so like the light gradients these may burn toward white.

// Aperture: a knife-edged opening in a wall, filled with light. The first stop
// is the wall; the others are the light in the opening, from its deep core
// (stop 1) out to its rim (the last stop), so the light seems to come from the
// edges: pale where they are, deepening to a saturated core. Softness widens
// the passage from rim to core. Distortion is the haze in the room: it softens
// and rounds the opening and spills its light onto the wall. Complexity sets
// the proportions (a tall slit at 1, square at 4, a wide band at 8) and scale
// the size. The light breathes and drifts, slowly; the opening stays put.
#if WAVR_GRADIENT == 23
// Width over height of the opening: 0.42 at complexity 1, 1 at 4, 3.2 at 8.
float apertureAspect() {
  return exp2((clamp(u_complexity, 1.0, 8.0) - 4.0) * 0.42);
}

// The light at depth `k` into the opening: 0 on the rim (the last stop), 1 in
// the core (stop 1).
vec3 apertureLight(float k) {
  int last = max(u_colorCount - 1, 0);
  int first = min(1, last);
  return lightStops(mix(float(last), float(first), clamp(k, 0.0, 1.0)), first, last);
}

// min(a, b), rounded where they are within about k of each other.
float apertureSmin(float a, float b, float k) {
  return min(a, b) - k * log(1.0 + exp(-abs(a - b) / k));
}
#endif

#if WAVR_GRADIENT == 23
vec3 apertureGradient(vec2 uv, float time) {
  float px = 1.0 / u_resolution.y;
  vec2 p = centeredUV(uv);
  float haze = clamp(u_distortion, 0.0, 1.0);
  float soft = clamp(u_softness, 0.0, 1.0);

  vec2 halfSize = vec2(apertureAspect(), 1.0) * 0.32 * u_scale;
  float minHalf = min(halfSize.x, halfSize.y);

  // The opening: a knife edge, anti-aliased over about a pixel. Haze softens
  // and rounds it, as fog does an edge seen through it.
  float d = sdRoundedBox(p, halfSize, minHalf * 0.45 * haze * haze);
  float edgeSigma = 0.6 * px + 0.012 * haze;
  float open = 0.5 - 0.5 * erfApprox(d / (1.41421 * edgeSigma));

  // Light comes in from every edge and falls off exponentially into the
  // opening, so near a corner the light of two edges adds up: the corners run
  // pale and the iso-lines round off. `depth` is how deep a point sits in that
  // light (the two edges' depths smoothly combined; negative in a corner lit
  // from both sides). Softness lengthens the falloff: at 1 the colour follows
  // the light itself, from the rim stop at the edge toward the core; at 0 the
  // rim holds its colour, then turns to the core over a short passage.
  float breathe = 0.6 * sin(time * 0.21) + 0.4 * sin(time * 0.13 + 1.7);
  vec2 drift = 0.09 * minHalf * vec2(sin(time * 0.17), cos(time * 0.11 + 0.6));
  vec2 inset = halfSize - abs(p - drift);
  float lambda = mix(0.06, 0.34, soft) * minHalf * (1.0 + 0.28 * breathe);
  float depth = apertureSmin(inset.x, inset.y, lambda);
  float rim = mix(0.36, 0.3, soft) * minHalf * (1.0 + 0.22 * breathe);
  float crisp = smoothstep(rim - 0.07 * minHalf, rim + 0.07 * minHalf, depth);
  float falloff = 1.0 - exp(-max(depth, 0.0) / lambda);
  vec3 light = apertureLight(mix(crisp, falloff, smoothstep(0.1, 0.9, soft)));
  // The lip runs a little hot, and a corner lit from both sides hotter still;
  // lightToDisplay pales them toward white.
  light *= 1.0 + 0.1 * exp(-abs(depth) / (0.02 * minHalf)) + 0.6 * clamp(-depth / lambda, 0.0, 1.0);
  // ...and the whole field glows a little brighter and dimmer, slowly.
  light *= 1.0 + 0.07 * sin(time * 0.29 + 0.8);

  // The wall, falling off a little toward the corners of the frame (a room,
  // not a flat card).
  vec2 v = p / vec2(0.5 * u_resolution.x / u_resolution.y, 0.5);
  vec3 wall = srgbToLinear(u_colors[0]) * (1.0 - 0.1 * smoothstep(0.3, 1.6, dot(v, v)));
  vec3 col = lightToDisplay(mix(wall, light * framePeak(), open));

  // Haze scatters the opening's light into the room: around it the wall takes
  // on its colour (a mix, not an addition, so pink light in a cyan room turns
  // the wall around it violet), and in front of it the light is veiled a
  // little. The glow is the exact blur of the opening, normalised to its middle
  // and wider along the opening's long side, as in a lit fog.
  vec2 spread = (0.9 * halfSize + 0.08) * mix(0.35, 1.0, haze);
  float glow = blurredBox(p, halfSize, spread) / blurredBox(vec2(0.0), halfSize, spread);
  vec3 mean = lightToDisplay(mix(apertureLight(1.0), apertureLight(0.0), 0.35) * framePeak());
  return mix(col, mean, haze * mix(0.82 * min(glow, 1.0), 0.3, open));
}
#endif

// Halo: a loop of light hanging in a dark, hazy room, seen from a little above,
// so it reads as an ellipse. The palette is a light ramp: the room (first stop),
// the haze, the glow, the hot core (last). A thin luminous ring is brightest
// where we look along it, at the two ends of the ellipse (limb brightening:
// the light per unit of screen length is 1 / sqrt(sin^2 + cos^2 tilt cos^2) of
// the angle round it), so the ends burn white. Around the line, a glow and a
// wide haze; the glow is dispersed (red reaches a little further out than blue)
// so the edges fringe like light through glass, and the near, lower arc is
// softer and warmer than the far one. Fine vertical striations cross the glow,
// as a spinning blade of LEDs leaves them in a long exposure, faded out before
// they would alias. Complexity adds fainter echo loops (two from 3, three from
// 6), distortion lets the loop sway out of round, softness widens the glow.
#if WAVR_GRADIENT == 24
// A soft profile across the line: Gaussian near the middle, a gentler tail.
float haloProfile(float d, float w) {
  float x = abs(d) / w;
  return exp(-x * x * 0.7 - x * 0.3);
}

// One loop. Returns the core line and the glow (each r g b: red sits a little
// outside blue, so the edges fringe) through `core` and `glow`; x = the haze,
// y = how far inside the loop the point is (0..1), z = how far toward the
// near, out-of-focus arc. `blur` widens everything (the echo loops are out of
// focus).
vec3 haloLoop(vec2 p, float a, float cosTilt, float time, float soft, float wobble, float blur,
              float px, out vec3 core, out vec3 glow) {
  float b = a * cosTilt;
  vec2 q = p / vec2(a, b);
  float r = length(q) + 1e-5;
  vec2 dir = q / r;
  float onLoop = smoothstep(0.3, 0.9, r);  // 0 in the middle, where the direction means nothing
  // Sway: the loop bends out of round by a slow noise read on the unit circle,
  // so there is no seam where the angle wraps.
  float target = 1.0 + 0.08 * wobble * snoise(dir * 0.9 + vec2(time * 0.07, 3.0 - time * 0.05));
  // Signed distance to the swaying ellipse in canvas heights, positive outside:
  // to first order (the radial excess over the gradient of r) near the loop,
  // easing toward the middle to a measure that doesn't depend on direction
  // (the first-order one jumps there).
  float d = (r - target) * mix(b, 1.0 / length(dir / vec2(a, b)), onLoop);
  float s = dir.y;
  float c = dir.x;
  // Limb brightening, and an emission that drifts slowly round the loop; both
  // eased out toward the middle, where the angle round the loop means nothing.
  float limb = mix(1.0, 1.0 / sqrt(s * s + cosTilt * cosTilt * c * c), onLoop);
  float ang = atan(dir.y, dir.x);
  float emit = 0.75 + 0.25 * onLoop * sin(ang + time * 0.23) * sin(ang * 2.0 - time * 0.11 + 1.0);
  // The near (lower) arc is out of focus: wider, dimmer and warmer.
  float near = smoothstep(0.1, -0.9, s) * onLoop;
  float defocus = blur * (1.0 + 1.1 * near);
  float coreW = max(mix(0.008, 0.014, soft) * defocus, 1.2 * px);
  float glowW = mix(0.034, 0.06, soft) * defocus;
  // Dispersion belongs to the loop in focus; the echoes are just soft light.
  float shift = (0.006 + 0.006 * soft) * defocus / (blur * blur);
  float energy = limb * emit / defocus;
  core = vec3(haloProfile(d - 0.4 * shift, coreW), haloProfile(d, coreW), haloProfile(d + 0.4 * shift, coreW))
       * energy * limb;
  glow = vec3(haloProfile(d - shift, glowW), haloProfile(d, glowW), haloProfile(d + shift, glowW)) * energy;
  float haze = haloProfile(d, mix(0.055, 0.09, soft) * sqrt(blur)) * mix(limb, 1.0, 0.5) * emit;
  return vec3(haze, smoothstep(0.02, -0.08, d) * (0.55 + 0.45 * r), near);
}
#endif

#if WAVR_GRADIENT == 24
vec3 haloGradient(vec2 uv, float time) {
  float px = 1.0 / u_resolution.y;
  vec2 p = centeredUV(uv) - vec2(0.0, 0.01 * sin(time * 0.17));
  float soft = clamp(u_softness, 0.0, 1.0);
  float wobble = 0.15 + 0.85 * clamp(u_distortion, 0.0, 1.0);
  float a = 0.31 * u_scale;
  int loops = 1 + int(u_complexity >= 3.0) + int(u_complexity >= 6.0);

  vec3 col = lightRamp(0.0);
  vec3 hazeCol = lightRamp(0.58);
  vec3 innerCol = lightRamp(0.45);
  vec3 glowCol = lightRamp(0.8);
  vec3 coreCol = lightRamp(1.0);

  // Striations: about 110 per canvas height, so the same in a 4x export, and
  // faded out where they would come closer than about 4 pixels.
  float sx = (p.x + 0.003 * sin(p.y * 37.0 + time * 0.3)) * 110.0 + time * 0.4;
  float stripes = cos(6.28318 * sx) * (1.0 - smoothstep(0.2, 0.32, fwidth(sx)));

  for (int i = 0; i < 3; i++) {
    if (i >= loops) break;
    float fi = float(i);
    // Echo loops: higher up, more open, tilted, softer and fainter.
    float tiltAngle = 0.06 * fi * sin(time * 0.13 + fi);
    mat2 rot = mat2(cos(tiltAngle), sin(tiltAngle), -sin(tiltAngle), cos(tiltAngle));
    vec2 lp = rot * (p - vec2(0.0, 0.06 * fi));
    float cosTilt = (0.34 + 0.05 * sin(time * 0.19 + fi * 2.0)) * (1.0 + 0.3 * fi);
    vec3 core;
    vec3 glow;
    vec3 l = haloLoop(lp, a * (1.0 + 0.05 * fi), cosTilt, time + fi * 7.0, soft, wobble, 1.0 + 2.0 * fi, px, core, glow);
    float weight = (i == 0 ? 1.0 : 0.22 / fi) * framePeak();
    // Striations on the main loop only, where its far arc is in focus.
    float striated = i == 0 ? 1.0 + 0.45 * stripes * clamp(glow.g * 1.5, 0.0, 1.0) * clamp(1.0 + lp.y / (0.3 * a), 0.0, 1.0) : 1.0;
    col += weight * (
        hazeCol * l.x * 0.2
      + innerCol * l.y * 0.11
      + mix(glowCol, hazeCol, max(min(fi, 1.0) * 0.6, l.z)) * glow * 0.5 * striated
      + coreCol * core * 0.9 * striated);
  }
  return lightToDisplay(col);
}
#endif

// Corona: light pouring out in fine streamers, as in a long exposure of light
// through ribbed glass. The streamers run along hyperbolas,
// x = tan(u) sqrt(y^2 + k^2): rays from the middle far out, vertical where
// they pass the waist, so the frame reads as an hourglass of light round a
// dark eye. Focus sets the waist k: a burst of rays round a small eye at 0,
// streamers hanging as curtains either side of a wide dark at 1. The light is
// mirror-symmetric across the vertical axis. Broad lobes of light drift up
// the streamers over a haze they scatter; fine filaments run along them,
// flowing outward, faded out before they alias and dispersed (red sits a
// little outside blue). Fill opens the lobes from a few streamers to a bright
// wash. The palette is a light ramp: the dark (first stop), then the light
// from its faintest to its hottest (last). Scale sizes the lobes and
// filaments, complexity adds finer filaments, softness blurs them, distortion
// lets the streamers waver.
#if WAVR_GRADIENT == 26
// Noise mirrored across u = 0 without a crease: the sum of the two sides.
float coronaSym(vec2 q) {
  return 0.5 * (snoise(q) + snoise(vec2(-q.x, q.y)));
}

// Filaments along the streamers, f of them per radian of u, flowing outward;
// 0..1, faded to their mean where they would come closer than a few
// pixels.
float coronaFilaments(float u, float s, float f, float time, float fw) {
  float n = snoise(vec2(abs(u) * f, s * 0.6 - time * 0.12));
  float sharp = 0.5 + 0.5 * n;
  return mix(sharp * sharp * 1.6, 0.53, smoothstep(0.25, 0.6, fw * f));
}
#endif

#if WAVR_GRADIENT == 26
vec3 coronaGradient(vec2 uv, float time) {
  vec2 p = centeredUV(uv);
  float soft = clamp(u_softness, 0.0, 1.0);
  float warp = clamp(u_distortion, 0.0, 1.0);
  float fill = clamp(u_fill, 0.0, 1.0);
  float z = 1.0 / u_scale;
  float t = time * 0.8;

  // Streamer coordinates: u across (constant along each streamer), s along,
  // signed (the lobes) and folded smoothly at the waist (the filaments flow
  // outward both ways without a crease there). u is the angle of the
  // streamer's far-out ray from the vertical, so it stays bounded: beside
  // the waist, where the streamers lie flat, it barely changes and the light
  // there is smooth. The waist runs from 0.03 to 0.48 canvas heights, 0.12 at
  // the default focus.
  float k = 0.03 * exp2(4.0 * clamp(u_focus, 0.0, 1.0));
  float sy = asinh(p.y / k);
  float s = sqrt(sy * sy + 0.3);
  float u = atan(p.x, sqrt(p.y * p.y + k * k));
  u += warp * 0.3 * coronaSym(vec2(u * 0.5 * z, sy * 0.3 * z - t * 0.05)) * min(s, 1.5);
  float fw = fwidth(u);

  // Broad lobes of light along the streamers, drifting upward; fill lowers
  // the threshold they show above, so more of them join up.
  float lobe = coronaSym(vec2(u * 0.8 * z, sy * 0.35 * z - t * 0.07))
             + 0.35 * coronaSym(vec2(u * 2.1 * z + 3.1, sy * 0.8 * z - t * 0.1));
  lobe = smoothstep(-0.15 - 0.4 * fill, 0.95 - 0.2 * fill, lobe);
  // The eye, sized with the waist: dark round it, the light gathering just
  // outside. The light falls off across the frame; more fill carries it
  // further and lets it a little way into the eye.
  float r = length(p * vec2(0.8, 1.0));
  float re = r * 0.12 / k * (0.7 + 0.6 * fill);
  float eye = smoothstep(0.03, 0.17, re) * (1.0 + 0.8 * exp(-re * re / 0.05));
  float fall = exp(-r * (1.8 - fill));

  // Filaments: one to three octaves by complexity, blurred by softness.
  float fBase = mix(16.0, 7.0, soft) * z;
  int octaves = 1 + int(u_complexity >= 3.0) + int(u_complexity >= 6.0);
  float disp = 0.004 + 0.003 * soft;
  vec3 fil = vec3(0.0);
  float amp = 1.0;
  float norm = 0.0;
  for (int i = 0; i < 3; i++) {
    if (i >= octaves) break;
    float f = fBase * pow(2.3, float(i));
    float ti = t * (1.0 + 0.4 * float(i)) + float(i) * 11.0;
    fil += amp * vec3(coronaFilaments(u - disp, s, f, ti, fw),
                      coronaFilaments(u, s, f, ti, fw),
                      coronaFilaments(u + disp, s, f, ti, fw));
    norm += amp;
    amp *= 0.7;
  }
  fil /= norm;

  // The streamers, and a haze they scatter: the lobes without filaments,
  // reaching a little into the eye. Fill brightens both, the haze most, so a
  // full frame washes toward the hottest stops.
  float glow = lobe * eye * fall;
  vec3 light = glow * (0.15 + 0.85 * fil) * 1.25 * exp2(fill - 0.5);
  float haze = lobe * fall * smoothstep(0.0, 0.3, re) * 0.8 * fill * fill;
  float level = dot(light, vec3(0.333));
  vec3 col = lightRamp(0.0)
           + (lightRamp(clamp(0.35 + 0.65 * level, 0.0, 1.0)) * light
           + lightRamp(0.55) * haze) * framePeak();
  return lightToDisplay(col);
}
#endif

// Light wall: a bank of cast-glass fins with moving lights behind it.
// Each curved pane shifts the view sideways, breaking pools of light into
// overlapping colours. The highlights slide across the glass with the lamps.
#if WAVR_GRADIENT == 25
vec3 lightWallGradient(vec2 uv, float time) {
  vec2 p = centeredUV(uv) / u_scale;
  float soft = clamp(u_softness, 0.0, 1.0);
  float warp = clamp(u_distortion, 0.0, 1.0);
  int last = max(u_colorCount - 1, 0);
  int lights = max(last, 1);

  float panelW = 1.0 / (2.5 + 0.85 * u_complexity);
  float panel = p.x / panelW + 0.5;
  float id = floor(panel);
  float face = fract(panel) * 2.0 - 1.0;
  float bevel = face * face * face;
  float phase = time * 0.72 - id * 0.48;
  float tilt = sin(phase) * 0.45;
  vec2 q = p;
  q.x += (0.25 * face + 0.8 * bevel + tilt) * panelW;
  q.y += 0.055 * sin(id * 1.7 + 0.36 * time) - 0.045 * bevel;
  q.y += (0.04 + 0.20 * warp) * snoise(q * vec2(0.9, 1.2) + vec2(-0.15, 0.1) * time);

  vec3 light = srgbToLinear(u_colors[0]) * 0.19;
  // Alternate broad washes and narrower, brighter light. Independent
  // orbits carry the light through the wall without wrapping or popping.
  float span = 0.5 * u_resolution.x / u_resolution.y / u_scale;
  int count = min(9, max(5, lights * 2));
  for (int i = 0; i < 9; i++) {
    if (i >= count) break;
    float fi = float(i);
    float orbit = (0.31 + 0.035 * fi) * time + fi * 2.4;
    vec2 centre = vec2((span + 0.22) * sin(orbit), 0.38 * sin(orbit * 1.83 + fi * 3.1));
    float size = mix(0.09, 0.21, soft);
    vec2 d = q - centre;
    d.y += d.x * 0.35 * sin(orbit + fi);
    d /= vec2(0.23 + span * 0.53, size * (1.0 + 0.35 * cos(orbit)));
    float r2 = dot(d, d);
    float intensity = (0.6 + 0.28 * sin(2.1 * orbit)) * (exp(-r2) + 1.5 * exp(-6.0 * r2));
    light += srgbToLinear(u_colors[min(1 + i % lights, last)]) * intensity;
  }

  // A narrow bevel catches the lights even where the glass is dark.
  float edge = 1.0 - abs(face);
  float px = 2.0 / (panelW * u_resolution.y * u_scale);
  float seam = 1.0 - smoothstep(0.0, max(0.024, px), edge);
  float shine = exp(-abs(face - 0.72 * sin(phase)) / (0.07 + 0.24 * soft));
  light *= (0.86 - 0.34 * face * face + 0.64 * shine) * (1.0 - 0.72 * seam);
  light += srgbToLinear(u_colors[0]) * 0.38 * exp(-edge * 16.0) * smoothstep(-1.0, 1.0, face);
  return lightToDisplay(light * framePeak());
}
#endif

// Cove: light pouring into the frame from behind its edges, as cove lighting
// washes a room, round a dark core. The first stop is the dark the light falls
// into and the last the rim, the pale light right at the edge; the stops
// between are the coloured lights: soft pools that drift round the frame just
// inside its edges, passing each other, and tint the edge light where they
// are. Light comes in from all four edges and falls off exponentially, with no
// crease along the diagonals, and it exposes the frame as light does film, so
// it pales toward the rim instead of clipping. The frame is the canvas itself,
// whatever its shape: every length is a share of its shorter side, so a wide
// banner, a square and a tall card are the same room. Softness is the reach
// of the edge light, from a thin rim to light that fills the frame, and the
// size of the pools. Distortion lets the light wander: the pools shine into
// the frame, the edge light reaches further in some places than others and
// the rim is paler along some stretches, so the core drifts and changes
// shape; at 0 the frame is evenly lit. Complexity adds pools. Scale sizes the
// frame of light against the canvas: above 1 its edges lie outside and only
// their glow reaches in; below 1 it sits inside a margin of the rim's light.
#if WAVR_GRADIENT == 29
// The light an edge sends to a point `inset` inside it (negative outside),
// falling to 1/e every `reach`. Outside the frame it levels off at 1 without a
// corner (a softplus of the inset), so nothing shows where the frame ends.
float coveEdge(float inset, float reach) {
  float k = 0.25 * reach;
  float depth = max(inset, 0.0) + k * log(1.0 + exp(-abs(inset) / k));
  return exp(-depth / reach);
}

// The light of all four edges at `p`: their root sum of squares, which is the
// one edge's light beside an edge, 1.4 of it in a corner (two edges light it,
// but each from the side), and smooth everywhere between.
float coveLight(vec2 p, vec2 halfSize, float reach) {
  vec4 e = vec4(coveEdge(halfSize.x + p.x, reach), coveEdge(halfSize.x - p.x, reach),
                coveEdge(halfSize.y + p.y, reach), coveEdge(halfSize.y - p.y, reach));
  return sqrt(dot(e, e));
}
#endif

#if WAVR_GRADIENT == 29
vec3 coveGradient(vec2 uv, float time) {
  vec2 p = centeredUV(uv);
  vec2 halfSize = vec2(0.5 * u_resolution.x / u_resolution.y, 0.5) * u_scale;
  // One unit is the frame's shorter half side.
  float unit = max(min(halfSize.x, halfSize.y), 1e-3);
  float soft = clamp(u_softness, 0.0, 1.0);
  float wander = clamp(u_distortion, 0.0, 1.0);
  int last = max(u_colorCount - 1, 0);
  int first = min(1, last);
  int lights = max(last - first, 1);

  // The pools: each circles the frame at its own pace, alternate ones the
  // other way, on an ellipse along the edges.
  int n = clamp(int(u_complexity) + 2, 3, 10);
  vec3 pools = vec3(0.0);
  vec3 tint = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 10; i++) {
    if (i >= n) break;
    float fi = float(i);
    vec2 h = hash22(vec2(fi, 4.3));
    float dir = mod(fi, 2.0) < 1.0 ? 1.0 : -0.8;
    float a = 6.28318 * (fi + 0.5 * h.x) / float(n)
            + dir * time * (0.05 + 0.04 * h.y) + 0.4 * sin(time * 0.07 + fi * 1.9);
    vec2 c = halfSize * (0.86 + 0.2 * h.y) * vec2(cos(a), sin(a));
    vec2 d = (p - c) / (unit * mix(0.36, 0.66, soft) * (0.8 + 0.4 * h.x));
    float g = exp(-dot(d, d));
    vec3 col = srgbToLinear(u_colors[min(first + i % lights, last)]);
    pools += col * g;
    // The edge light takes the colour of the pools near it (and of all of
    // them, a little, so it never runs out of colour between two).
    tint += col * (g + 0.05);
    total += g + 0.05;
  }
  tint /= total;

  // The edge light. Its reach breathes, and wanders with a slow, broad field;
  // a second field makes it brighter along some stretches of the frame than
  // others, the pale light at the rim most of all.
  vec2 q = p / unit;
  float n1 = snoise(q * 0.3 + vec2(time * 0.06, -time * 0.05));
  float n2 = snoise(q * 0.3 + vec2(5.2 - time * 0.055, 1.3 + time * 0.06));
  float reach = unit * mix(0.08, 0.42, soft)
              * (1.0 + 0.06 * sin(time * 0.21))
              * (1.0 + 0.45 * wander * n1);
  float body = coveLight(p, halfSize, reach) * exp(0.35 * wander * n2);
  float lip = coveLight(p, halfSize, 0.38 * reach) * exp(0.9 * wander * n2);

  // Exposure: light adds without limit and the frame takes it up as film does.
  vec3 light = tint * 2.9 * body + pools * 0.8 * wander + srgbToLinear(u_colors[last]) * 1.4 * lip;
  return lightToDisplay(srgbToLinear(u_colors[0]) + (1.0 - exp(-light)) * framePeak());
}
#endif

// Chamber: the eye looks down a vaulted gallery flooded to the base of its
// piers. Each pixel intersects the vault once. Below the waterline it sees
// the same vault from the reflected eye, through lightly rippling water.
#if WAVR_GRADIENT == 30
// In units of half the canvas, side walls start at x = ±1 and the roof is
// the upper half of the unit cylinder. Take the positive root at the roof.
float chamberVault(vec2 eye, vec2 ray) {
  float a = dot(ray, ray);
  if (a < 1e-8) return 1e4; // Looking straight down the axis.
  float b = dot(ray, eye);
  float roof = (-b + sqrt(max(b * b - a * (dot(eye, eye) - 1.0), 0.0))) / a;
  float wall = (1.0 - sign(ray.x) * eye.x) / max(abs(ray.x), 1e-6);
  return eye.y + ray.y * wall < 0.0 ? wall : roof;
}
#endif

#if WAVR_GRADIENT == 30
vec3 chamberGradient(vec2 uv, float time) {
  vec2 p = 2.0 * uv - 1.0;
  float soft = clamp(u_softness, 0.0, 1.0);
  float haze = clamp(u_distortion, 0.0, 1.0);
  float far = clamp(0.35 * u_scale, 0.12, 0.8);
  float px = 2.0 / min(u_resolution.x, u_resolution.y);

  // The eye crosses the room slowly. Pointer travel stays inside the vault.
  vec2 eye = vec2(-0.3 * cos(time * 0.35), 0.21 + 0.09 * sin(time * 0.29))
           + mouseEye() * vec2(0.41, 0.31);
  vec2 ray = p - eye;

  // Mirror the ray if it reaches the pool before a wall. Waves grow wider
  // near the viewer, with two opposing currents to break up the reflection.
  float hull = min(chamberVault(eye, ray), 1.0 / far);
  float waterDepth = max(0.0, -1.0 - eye.y - ray.y * hull) / max(hull, 1e-6);
  float water = smoothstep(0.0, 2.0 * px, waterDepth);
  float ripple = 0.0;
  if (waterDepth > 0.0) {
    vec2 pool = vec2(p.x, p.y * 22.0) / max(0.2, eye.y - p.y);
    ripple = snoise(pool * 5.0 + vec2(0.2, -0.8) * time)
           + 0.36 * snoise(pool * 13.0 + vec2(0.7, 1.2) * time);
    eye.y = -2.0 - eye.y;
    ray.y = -ray.y + ripple * min(0.065, waterDepth) * (0.25 + haze);
    hull = min(chamberVault(eye, ray), 1.0 / far);
  }
  vec2 pos = eye + ray * hull;
  float depth = (hull - 1.0) * far / (1.0 - far);

  // A sequence of recessed arches. A moving source catches each inside
  // edge, with the opposite face in shadow. Fade out subpixel details.
  float bays = 2.0 + 0.55 * u_complexity;
  float z = depth * bays;
  float edge = fract(z + 0.5) - 0.5;
  float footprint = px * bays * far * hull * hull / (1.0 - far);
  float width = 0.018 + 0.08 * soft + footprint;
  float rim = exp(-abs(edge) / width) / (1.0 + 7.0 * footprint);
  float shade = smoothstep(-0.22, 0.0, edge) * (1.0 - smoothstep(0.0, 0.045 + 0.09 * water, edge));
  shade *= 1.0 - smoothstep(0.9, 1.0, depth);
  float wave = 0.5 + 0.5 * cos(1.3 * z - 1.15 * time + 1.1 * pos.x + pos.y);
  float rise = 0.5 + 0.5 * sin(time * 0.59 + pos.x * 2.0);
  vec3 wall = srgbToLinear(u_colors[0]);
  int last = max(0, u_colorCount - 1);
  int first = min(1, last);
  vec3 body = lightStop(first, first, last);
  vec3 glow = lightStops(mix(float(first), float(last), 0.48 + 0.22 * rise), first, last);
  vec3 light = wall * (0.55 + 0.45 * depth)
             + body * (0.025 + 0.24 * depth * depth + 0.14 * wave * wave);
  light *= (1.0 - 0.8 * shade) * (0.25 + 0.75 * smoothstep(-0.15, 0.0, depth));
  light += glow * rim * (0.09 + 0.52 * wave) * (1.0 - smoothstep(0.92, 1.0, depth));

  // The arched exit glows down to the pool. Its reflected light fades
  // toward the foreground, where the surface breaks into short glints.
  vec2 q = eye + ray / far;
  float radius = mix(0.45, 0.99, clamp((u_complexity - 1.0) / 7.0, 0.0, 1.0));
  float d = length(vec2(q.x, max(q.y, 0.0))) - radius;
  float blur = px / far + 0.025 * haze + 0.05 * water;
  float portal = 1.0 - smoothstep(-blur, blur, d);
  float air = exp(-max(d, 0.0) / (0.12 + 0.7 * haze));
  float sun = exp(-abs(q.y + 0.89 - 0.14 * rise) / (0.18 + 0.55 * soft));
  vec3 sky = mix(body, lightStop(last, first, last), sun);
  light += glow * air * (0.12 + haze * 0.68);
  light = mix(light, sky * (1.0 + 0.62 * sun) * framePeak(), portal);
  light *= mix(1.0, (0.46 + 0.12 * ripple) * exp(-2.2 * waterDepth), water);
  return lightToDisplay(light);
}
#endif

// Resonance: backlit cloud banks. The large folds set the lighting and
// smaller eddies break up their silhouettes without speckling the shadows.
#if WAVR_GRADIENT == 31
float resonanceBank(vec2 p, float time, out float relief, out float ridge) {
  const mat2 turn = mat2(1.59, 1.24, -1.24, 1.59);
  float footprint = max(length(dFdx(p)), length(dFdy(p)));
  float falloff = 0.68 - 0.15 * u_softness;
  vec2 current = vec2(2.1, 1.8) + vec2(0.06, -0.07) * time;
  float density = 0.0;
  float weight = 0.53;
  relief = 0.0;
  ridge = 0.0;
  for (int i = 0; i < 8; ++i) {
    // Smooth the cusp of abs(noise) to round off each billow.
    float n = snoise(p);
    float billow = sqrt(n * n + 0.02) - 0.362 + 0.31 * n;
    density += weight * billow;
    // Keep a smoother version of this bank for the travelling crests.
    // Fine detail still shapes the light, but can't fragment the wave.
    if (i == 0) ridge = density;
    if (i == 1) {
      ridge = mix(ridge, density, 0.62);
      vec2 slope = vec2(dFdx(density), dFdy(density)) * u_resolution.y;
      relief = dot(slope, vec2(0.32, -0.72)) / (length(slope) + 2.0);
    }
    p = turn * p + current;
    footprint *= 2.016;
    weight *= falloff;
    // Fade features smaller than a pixel. Keep derivatives out of the
    // first two octaves so both the slope and crest width are well-defined.
    if (i >= 1) weight *= 1.0 - smoothstep(0.16, 0.58, footprint);
  }
  return density;
}
#endif

#if WAVR_GRADIENT == 31
vec3 resonanceGradient(vec2 uv, float time) {
  float scale = u_scale / sqrt(max(0.65, u_resolution.x / u_resolution.y));
  vec2 p = centeredUV(uv) * scale;
  vec2 lightAt = 0.048 * vec2(cos(0.32 * time), sin(0.32 * time)) - vec2(0.09, 0.0);
  float lightDistance = length(p - lightAt);
  vec2 flow = vec2(snoise(p * 2.2 + 0.085 * time), snoise(p * 1.5 - 0.055 * time + 2.7));

  // The pulse shares its clock with resonancePulse. At speed 0.65 each
  // breath lasts ten seconds and emits four packets of finer waves.
  float cycle = time * (6.2831853 / 1.625);
  float breath = 0.25 * cycle;
  float frequency = 91.0 + 11.0 * u_complexity;
  float backlight = exp(-2.2 * lightDistance);
  float fog = 0.66 + 0.33 * backlight + 0.072 * flow.y;
  p += flow * (0.007 + 0.019 * u_distortion);

  // The click clock runs in real seconds, independent of the cloud speed.
  // Pull the cloud field toward the tap. Only the arrival time depends on
  // distance, so the crests still follow each bank's folds.
  bool struck = u_sonarEnabled > 0.5 && u_rippleTime < 1.6;
  float hit = 0.0;
  if (struck) {
    vec2 delta = centeredUV(uv) - centeredUV(u_rippleOrigin);
    float reach = sqrt(u_resolution.x / u_resolution.y);
    float inward = 1.0 - smoothstep(-0.15, 1.32, u_rippleTime);
    float arrival = length(delta) / reach * (1.0 + 0.18 * flow.x) - 0.78 * inward;
    float width = 0.105 + 0.14 * inward;
    float fade = smoothstep(0.0, 0.16, u_rippleTime) * (1.0 - smoothstep(1.05, 1.6, u_rippleTime));
    hit = fade * exp(-arrival * arrival / (width * width));
    p += delta * scale * ((0.115 - 0.076 * inward) * hit);
  }

  // Composite from back to front. The near bank expands further and
  // lags behind the others as the wave travels through the clouds.
  for (int i = 0; i < 3; ++i) {
    float z = float(i);
    float swell = sin(breath - 0.37 * z);
    float magnification = (1.89 - 0.517 * z) * (1.0 - (0.052 + 0.026 * z) * swell);
    vec2 drift = vec2(0.026 - 0.034 * z, 0.036 - 0.012 * z) * time;
    vec2 sampleAt = magnification * p + drift + z * (vec2(7.5, 3.2) + 0.006 * flow.yx);
    float relief, ridge;
    float billows = resonanceBank(sampleAt, time, relief, ridge);
    float fold = 0.23 * sin(dot(p, vec2(2.4, 5.2)) + 2.23 * z + 0.22 * sin(0.5 * time));

    // The pulse moves from dense folds into thinner wisps. Each bank
    // has its own moving contours and a slight delay in the same beat.
    float contour = ridge + fold;
    float phase = 11.0 * contour + cycle - 1.1 * z + 2.6 * flow.y;
    float pressure = u_sonarEnabled * exp(2.4 * (cos(phase) - 1.0));
    float echo = frequency * contour + 7.0 * cycle - 2.1 * z;

    // Fade tightly packed crests before they alias on steep slopes.
    float radiansPerPixel = length(vec2(dFdx(echo), dFdy(echo)));
    float packet = pressure * (1.0 - smoothstep(0.9, 3.0, radiansPerPixel));
    float depth = billows + fold + 0.354 * lightDistance - 0.095 * z - 0.083
                + 0.036 * swell + 0.008 * pressure;
    float rim = exp(-7.2 * abs(depth));
    float light = 0.53 - 0.184 * z - 0.39 * depth + 0.22 * relief + 0.166 * backlight;
    light += (0.225 + 0.31 * backlight) * rim;

    // The local density bends the wave crests. A thick foreground cloud
    // can hide an echo in the next bank, even when both are moving.
    float shimmer = sin(echo + 9.0 * billows) * rim * (0.54 + 0.44 * relief);
    light += 0.025 * pressure + (0.23 - 0.105 * u_softness) * shimmer * packet;
    if (struck) {
      float crest = sin(55.0 * contour + 16.0 * u_rippleTime - 2.0 * z + 5.0 * billows);
      crest *= 1.0 - smoothstep(0.9, 3.0, radiansPerPixel * 55.0 / frequency);
      light += hit * (0.055 + 0.026 * rim + (0.034 + 0.122 * rim) * crest);
    }
    fog = mix(fog, light, smoothstep(-0.13, 0.06, depth));
  }
  fog = clamp(fog + 0.02 * sin(breath - 0.3), 0.0, 1.0);
  return lightToDisplay(lightRamp(fog) * mix(1.0, framePeak(), fog * fog));
}
#endif

// ============================================================
// Image Gradient (type 8) — samples uploaded texture
// ============================================================

#if WAVR_GRADIENT == 8
vec3 imageGradient(vec2 uv, float time) {
  vec2 imgUV = (uv - 0.5) / u_imageScale + 0.5 + u_imageOffset;
  return texture(u_imageTexture, clamp(imgUV, 0.0, 1.0)).rgb;
}
#endif

// ============================================================
// Gradient Dispatch
// ============================================================

// Only the branch for this program's gradient is compiled. The Custom GLSL
// program defines WAVR_CUSTOM instead; the engine puts its customGradient()
// ahead of this file.
vec3 computeGradient(vec2 uv, float time) {
#if defined(WAVR_CUSTOM)
  return customGradient(uv, time);
#elif WAVR_GRADIENT == 8
  return imageGradient(uv, time);
#elif WAVR_GRADIENT == 17
  return liquidChromeGradient(uv, time);
#elif WAVR_GRADIENT == 18
  return iridescentFoilGradient(uv, time);
#elif WAVR_GRADIENT == 19
  return horizonGlowGradient(uv, time);
#elif WAVR_GRADIENT == 20
  return lightLeakGradient(uv, time);
#elif WAVR_GRADIENT == 21
  return inkSmokeGradient(uv, time);
#elif WAVR_GRADIENT == 22
  return plasmaOrbGradient(uv, time);
#elif WAVR_GRADIENT == 23
  return apertureGradient(uv, time);
#elif WAVR_GRADIENT == 24
  return haloGradient(uv, time);
#elif WAVR_GRADIENT == 25
  return lightWallGradient(uv, time);
#elif WAVR_GRADIENT == 26
  return coronaGradient(uv, time);
#elif WAVR_GRADIENT == 27
  return flowGradient(uv, time);
#elif WAVR_GRADIENT == 28
  return pulseGradient(uv, time);
#elif WAVR_GRADIENT == 29
  return coveGradient(uv, time);
#elif WAVR_GRADIENT == 30
  return chamberGradient(uv, time);
#elif WAVR_GRADIENT == 31
  return resonanceGradient(uv, time);
#else
#error Unknown WAVR_GRADIENT
#endif
}
