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
  vec3 v = normalize(vec3(0.22 * mouseEye(), 1.0));
  vec3 r = reflect(-v, n);
  float s = chromeEnv(r);
  vec3 col = srgbToLinear(getGradientColor(s));
  // tight specular streak from a key light (softness widens it toward satin)
  vec3 l = normalize(vec3(-0.45, 0.55, 0.7));
  float d = dot(n, normalize(l + v));
  float sc = mix(1.0 / 300.0, 1.0 / 30.0, u_softness);
  float sc2 = sc + 0.9 * fwidth(d);
  float spec = exp(-(1.0 - d) / sc2) * (sc / sc2);
  col += 2.0 * spec * srgbToLinear(getGradientColor(1.0));
  return lightToDisplay(col);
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
  float s0 = 0.12 + 0.30 * sin(time * 0.0931 + 0.9) + 0.13 * sin(time * 0.0353 + 2.2) + 0.05 * sin(time * 0.241 + 1.3);
  // Guide the sun along the limb. Height changes the reach of its glow.
  vec3 hand = lightPointer();
  s0 = mix(s0, hand.x, 0.78 * hand.z);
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
  spread *= 1.0 + hand.y * hand.z;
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

// Light leak: light entering the side of a film gate. The brightest part
// of the exposure follows the uneven lip of the fold in the emulsion.
#if WAVR_GRADIENT == 20
float lightLeakReflection(vec2 film, float edge, float scale, float time) {
  // A second, much fainter exposure grazes the opposite edge.
  float echo = 0.5 + 0.5 * cos(time * 1.35 + 0.98);
  vec2 fold = vec2(film.x + edge, film.y + 0.29 - 0.24 * sin(time * 0.86 + 0.4)) / scale;
  float seam = fold.x - (0.4 * echo - 0.2) + fold.y * (0.38 + 0.64 * fold.y);
  float feather = seam / (0.074 + 0.14 * u_softness + 0.038 * echo);
  float burn = (0.11 + 0.62 * echo) * exp(-4.0 * fold.y * fold.y);
  return burn * (0.57 * exp(-feather * feather) + 0.79 * exp(-2.8 * abs(seam)));
}

// The portable player uses standard range, so it can omit both conversions.
vec3 lightLeakHDR(vec3 color, float light) {
  if (framePeak() <= 1.0) return color;
  float gain = mix(1.0, framePeak(), smoothstep(0.18, 1.3, light));
  return linearToSrgb(srgbToLinear(color) * gain);
}
#endif

#if WAVR_GRADIENT == 20
vec3 lightLeakGradient(vec2 uv, float time) {
  vec2 p = centeredUV(uv);
  float aspect = u_resolution.x / u_resolution.y;
  float edge = 0.5 * aspect;
  float scale = u_scale * min(1.0, sqrt(aspect));
  float scatter = 0.52 + 0.15 * u_complexity;

  // Travel and exposure breathe at different rates. The flare can recede
  // while the light is still crossing the gate, or bloom near the edge.
  float phase = time * 0.92 + 0.48 * sin(time * 0.59) + 0.13 * sin(time * 1.32);
  float sweep = 0.5 + 0.5 * sin(phase + 0.16);
  float lift = 0.24 * cos(time * 1.17 + 0.73) + 0.087 * sin(time * 0.82 + 0.15);
  float pulse = 0.5 + 0.5 * sin(1.72 * time + 0.45 * sin(time * 1.03));
  float exposure = smoothstep(0.06, 0.96, 0.40 * sweep + 0.60 * pulse);

  // Pull the burn in from the edge and lift it with the pointer.
  vec3 hand = lightPointer();
  lift = mix(lift, hand.y, hand.z * 0.84);
  sweep = mix(sweep, clamp(0.94 - hand.x / edge, 0.0, 1.0), hand.z * 0.74);
  exposure += 0.28 * hand.z * (1.0 - exposure);

  // The film bows slightly. Finer variations travel with the fold.
  float wobble = 0.018 + 0.12 * u_distortion;
  vec2 film = p + wobble * vec2(snoise(p * 1.3 + vec2(time * 0.13, 3.0)),
                               snoise(p * 1.1 + vec2(8.0, -time * 0.15)));
  float y = (film.y - lift) / scale;
  float bend = 0.41 * sin(phase + 0.4) + 0.30;
  float x = (film.x - edge * (0.96 - 0.88 * sweep)) / scale;
  float curl = snoise(vec2(3.1 * y + 0.1 * time, x + time * 0.33));
  float lip = x + y * (bend - 0.78 * y) + 0.18 * wobble * curl;
  float width = (0.054 + 0.13 * u_softness) * (1.0 + 0.26 * curl);
  float veil = snoise(vec2(5.1 * lip + 0.24 * time, 1.65 * y - time * 0.18));

  // Light trails out towards the gate, falling away faster on the dark side.
  float reach = width + (0.39 + 0.26 * exposure) * smoothstep(-0.16, 0.35, lip);
  float spread = lip / reach;
  float wash = exp(-spread * spread - 5.3 * y * y);
  float falloff = (y + 0.063 * curl) / (0.26 + 0.10 * pulse);
  float d = lip / width;
  float burn = exp(-d * d - falloff * falloff);
  float light = (0.28 + 0.64 * exposure) * wash * (1.0 + 0.30 * veil);
  light += scatter * (0.34 + 1.19 * exposure) * burn;
  light += 0.24 * exp(-abs(lip) / 0.48 - 2.8 * y * y);

  // A diffused reflection lingers at the edge as the bright fold passes.
  float lag = 0.5 + 0.5 * sin(phase - 1.15);
  vec2 gate = vec2(edge - film.x, film.y - 0.32 * cos(phase + 0.2)) / scale;
  float trace = gate.x - 0.21 * lag + 0.18 * gate.y;
  float glow = exp(-2.5 * gate.y * gate.y);
  light += (0.18 + 0.89 * glow) * exp(-abs(gate.x) / (0.16 + 0.36 * lag));
  light += lag * glow * exp(-trace * trace / (width * width * 1.6)) * 0.34;
  light += lightLeakReflection(film, edge, scale, time);

  // Light scattered along the grain of the film softens the transition.
  float fibres = snoise(vec2(2.4 * film.x, 17.0 * film.y + 0.18 * time));
  light *= 1.0 + 0.024 * fibres + 0.06 * curl;
  light += (0.04 + 0.15 * pulse) * exp(-abs(y + 0.21 * x) * 3.2 - abs(x) * 1.5);

  // Film base through to burnt white. Reserve the HDR gain for the flare.
  light += 0.006;
  float t = pow(1.0 - exp(-light * 1.15), 1.3);
  vec3 col = getGradientColor(clamp(t, 0.0, 1.0));
  vec3 hot = mix(getGradientColor(1.0), vec3(1.0), 0.55);
  col = mix(col, hot, smoothstep(1.7, 4.2, light));
  return lightLeakHDR(col, light);
}
#endif

// inkSmoke: a plume of ink or incense smoke in dark water. Soft ribbons leave a
// point at the lower left and fan out as they rise; the whole plume is read at
// a point carried along a curl (divergence-free) flow whose strength grows with
// height, so the ribbons start straight and end up folding, curling and
// shearing like something advected, not like cloud fbm. Soft veils and darker
// sheets sit in the same flow for depth.
// Palette convention: stop 0 = the water, the last stop = the brightest ribbon.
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
  float h = smoothstep(-0.55, 0.95, p.y);
  float a = amount * (0.12 + 0.88 * h);
  vec2 q = p;
  q.x += 0.04 * sin(p.y * 2.6 - time * 0.35) * (0.3 + h);
  q += a * 0.17 * inkSmokeCurl(q * 1.1 + vec2(1.3, -time * 0.05));
  q += a * 0.045 * inkSmokeCurl(q * 2.2 + vec2(7.1, -time * 0.09) + 3.0);
  q += a * 0.012 * inkSmokeCurl(q * 4.6 + vec2(-2.4, 5.5 - time * 0.15));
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

  // Strands: soft ribbons at whole numbers of r, each with its own brightness
  // and its own stretches of life along its length.
  float Fs = 4.5 + 3.5 * cx;
  float sx = r * Fs;
  float id = floor(sx + 0.5);
  float d = abs(sx - id);
  float fwx = max(fwidth(sx), 1e-4);
  float hw = min(0.20 + 3.0 * fwx, 0.34);
  float halo = exp(-(d / hw) * (d / hw)) * 0.55;
  // Strands closer than a few pixels blur into one soft band instead of aliasing.
  float vis = 1.0 - smoothstep(0.12, 0.34, fwx);
  halo = mix(0.30, halo, vis);
  // A wide, faint sheet around each strand: where strands crowd these merge into smoke.
  // (its strength varies smoothly across strands, so no seam where one strand hands over to the next)
  float wideAmp = 0.25 + 0.75 * smoothstep(-0.3, 0.6, snoise(vec2(sx * 0.42, q.y * 0.9 - time * 0.06)));
  float wide = exp(-(d / 0.62) * (d / 0.62)) * wideAmp;
  float hid = hash(vec2(id, 7.3));
  float life = smoothstep(-0.30, 0.50, snoise(vec2(id * 3.7, q.y * 1.1 - time * 0.08)) + 0.25 * snoise(vec2(id * 1.3, q.y * 3.1 - time * 0.2)));
  float strand = halo * (0.25 + 0.75 * hid * hid) * life;
  // The plume thins out at its flanks and at the top.
  float flank = exp(-pow(abs(r) / 1.15, 2.4));
  float tip = 1.0 - smoothstep(0.85, 1.55, hq);
  float strandLight = strand * flank * (0.35 + 0.65 * tip);
  float smoke = wide * flank * (0.3 + 0.7 * tip);

  // Veils: soft translucent sheets stretched along the flow, and darker sheets.
  float vA = snoise(vec2(r * 0.9, q.y * 0.55) + vec2(4.0, -time * 0.04));
  float vB = snoise(vec2(r * 2.0, q.y * 1.2) + vec2(0.0, 9.0));
  float veil = smoothstep(-0.2, 0.8, vA * 0.7 + vB * 0.3) * flank * (0.3 + 0.7 * tip);
  float darkSheet = smoothstep(0.0, 0.7, snoise(vec2(r * 1.2, q.y * 0.8) + vec2(-5.0, 2.0)));

  vec3 water = mix(srgbToLinear(getGradientColor(0.0)), srgbToLinear(getGradientColor(0.07)), smoothstep(0.5, -0.5, p.y));
  vec3 col = water;
  col += srgbToLinear(getGradientColor(0.18 + 0.42 * veil)) * pow(veil, 1.4) * (1.0 - 0.55 * darkSheet) * 1.5;
  col += srgbToLinear(getGradientColor(0.22 + 0.45 * smoke)) * smoke * (1.0 - 0.6 * darkSheet) * 1.15;
  float b = clamp(strandLight * 1.6, 0.0, 1.4);
  col += srgbToLinear(getGradientColor(0.40 + 0.60 * clamp(b, 0.0, 1.0))) * b * (1.0 - 0.35 * darkSheet) * 3.0;
  return lightToDisplay(col);
}
#endif

// Orb: suspended sheets of plasma inside a glass sphere. Looking through
// the sphere maps a ray onto two bent, counter-rotating surfaces. Light
// collects along their folds and escapes as a soft glow around the limb.
#if WAVR_GRADIENT == 22
float plasmaFold(vec3 n, float t) {
  vec2 axis = vec2(cos(t), sin(t));
  vec2 p = vec2(dot(n.xy, axis), dot(n.xy, vec2(-axis.y, axis.x)));
  p.y += 0.46 * sin(t * 1.3) * n.z;
  float turbulence = snoise(p * 1.05 + vec2(0.35 * t, n.z));
  float bend = (0.23 + 0.52 * u_distortion) * sin(p.x * (2.1 + 0.46 * u_complexity)
                                                 + 1.7 * t + 0.74 * turbulence);
  float drift = snoise(p * 2.8 + vec2(turbulence, t * 0.32));
  return p.y + bend + (0.073 + 0.32 * u_distortion) * (turbulence + 0.32 * drift);
}
#endif

#if WAVR_GRADIENT == 22
vec3 plasmaOrbGradient(vec2 uv, float time) {
  float aspect = u_resolution.x / u_resolution.y;
  float radius = 0.34 * u_scale * min(1.0, 1.24 * aspect) * (1.0 + 0.031 * sin(time));
  vec2 q = centeredUV(uv) / radius;
  q -= 0.11 * vec2(sin(0.5 * time), cos(0.63 * time));
  float r = length(q);
  float soft = clamp(u_softness, 0.0, 1.0);
  float px = 1.0 / (u_resolution.y * radius);
  float blur = px + 0.001 + 0.012 * soft * soft;
  float shell = 1.0 - smoothstep(1.0 - blur, 1.0 + blur, r);
  vec2 key = vec2(cos(0.37 * time - 0.6), sin(0.37 * time - 0.6));
  float side = dot(q, key) / max(1.0, r);
  vec3 dark = srgbToLinear(getGradientColor(0.0));
  vec3 cold = srgbToLinear(getGradientColor(0.27));
  vec3 warm = srgbToLinear(getGradientColor(0.75));
  vec3 hot = srgbToLinear(getGradientColor(1.0));
  vec3 tint = mix(cold, warm, smoothstep(-0.45, 0.87, side));
  vec3 light = 0.12 * dark + tint * (0.12 + 0.12 * side * side) * exp(-3.1 * abs(r - 1.0));

  if (shell > 0.0) {
    vec3 n = vec3(q, sqrt(max(1.0 - r * r, 0.0)));
    n.xy *= 1.0 - 0.17 * n.z;
    float a = plasmaFold(n, 0.32 * time - 0.83);
    float b = plasmaFold(vec3(n.xy * (1.0 + 0.17 * n.z), -n.z), -0.26 * time + 2.3);
    float width = 0.065 + 0.27 * soft;
    float front = exp(-abs(a) / width);
    float back = exp(-abs(b) / (1.55 * width));
    float rim = pow(1.0 - n.z, 3.0);

    vec2 flow = vec2(1.7 * b, 3.2 * a + time * 0.21);
    float eddy = snoise(flow + n.xy);
    float filament = eddy + 0.46 * snoise(flow * 2.7 + vec2(eddy, n.z + time * 0.25));
    filament += 0.18 * snoise(flow * 6.2 + vec2(time * 0.34, filament));
    float crest = a + 0.047 * filament;
    float focus = exp(-abs(crest) / (0.007 + 0.075 * width + px));
    float silk = 0.5 + 0.5 * sin(42.0 * crest + 2.5 * filament);
    float veil = exp(-abs(crest + width * 0.52) / width);
    float inner = exp(-abs(b) / (0.012 + 0.12 * width));

    float shadow = smoothstep(-0.19, 0.38, a);
    vec3 volume = cold * (0.021 + 0.97 * back);
    volume += mix(hot, cold, 0.57) * inner * (0.54 - 0.33 * side);
    volume *= 1.0 - 0.72 * shadow;
    volume += warm * (0.07 * shadow + 0.43 * front + veil * (0.27 + 0.12 * silk));
    volume += hot * (0.21 + back + 0.13 * eddy) * (1.28 * focus + 0.39 * veil);

    // A third sheet crosses the core.
    float pulse = 0.5 + 0.5 * sin(2.7 * time + eddy);
    float field = plasmaFold(vec3(n.yx, n.z - 1.0), 0.41 * time) + 0.12 * filament;
    float core = exp(-5.2 * r * r);
    // Draw the current beneath the glass without distorting its silhouette.
    vec3 hand = touchPointer();
    vec2 delta = (centeredUV(uv) - hand.xy) / radius;
    float charge = hand.z * exp(-4.2 * dot(delta, delta));
    field *= 1.0 - 0.89 * charge;
    core += 1.45 * charge * n.z;
    // Orb uses fill as core exposure. At the curated midpoint the gain is 1.
    // Only the inner sheet changes, leaving the glass and silhouette intact.
    float energy = exp2(5.0 * (clamp(u_fill, 0.0, 1.0) - 0.5));
    core *= energy;
    float arc = exp(-abs(field) / (0.015 + 0.15 * width + px));
    float current = exp(-abs(field + 0.21 * eddy) / width);
    volume += mix(cold, warm, 0.28) * current * (0.37 + core);
    volume += hot * arc * n.z * (0.64 + pulse + charge) * mix(1.0, energy, n.z);
    volume += mix(cold, hot, 0.39) * core * (0.69 + pulse) * (0.32 + front + back + current);

    volume += tint * (0.022 + 0.89 * rim + 0.13 * r * r * r * r);
    float glint = exp(-abs(r - 0.94) / (0.018 + 0.057 * soft)) * smoothstep(0.45, 0.94, side);
    volume += hot * (glint * (0.16 + max(front, back)) + rim * (0.64 + side * 0.54));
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
//
// This is the first Flow, kept as it was. flow2 below is its rebuild, and shares
// no code with it, so that work on one cannot change the other.
#if WAVR_GRADIENT == 27
vec3 flowGradient(vec2 uv, float time) {
  vec2 p = centeredUV(uv) / u_scale;
  // The current's heading bends across the frame, and the bends drift.
  float bend = 0.18 * sin(p.x * 1.4 - time * 0.13) + 0.1 * sin(p.x * 0.6 + time * 0.08 + 2.0);
  // Lift a length of ribbon along the current.
  vec3 hand = touchPointer();
  vec2 d = (centeredUV(uv) - hand.xy) * vec2(1.7, 4.0);
  bend += hand.z * (0.16 * d.y - 0.092) * exp(-dot(d, d)) / u_scale;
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
  // The tone map it was made for, which post.glsl no longer applies.
  return highlightShoulder(min(col, 1.0), 0.8);
}
#endif

// flow2: broad ribbons of coloured light streaming across the frame like silk in
// a slow current. The ribbons are the level lines of the height across a
// current that runs mostly left to right and bends gently, offset by a simplex
// field domain-warped twice (the second warp reads the first); the field is
// stretched along the current and carried along it, so the ribbons ripple and
// fold as they stream through the frame. The level goes to the palette through
// pingPong, the deep stops in the troughs; a slower field picks which ribbons
// burn brightest, and their crests get a soft lift of light toward white.
// Scale is the ribbon width, complexity the number of folds, distortion the
// turbulence of the warp, softness the softness of the ribbons' edges.
#if WAVR_GRADIENT == 32
// The height across the current: a warped field, sampled twice for its slope.
float flow2Height(vec2 q, float time) {
  float amt = 0.2 + 0.55 * u_distortion;
  vec2 w1 = vec2(snoise(q * 1.1 + vec2(0.0, time * 0.04)),
                 snoise(q * 1.1 + vec2(5.2, 1.3 - time * 0.035)));
  vec2 w2 = vec2(snoise(q * 1.1 + amt * w1 + vec2(1.7, 9.2 + time * 0.03)),
                 snoise(q * 1.1 + amt * w1 + vec2(8.3, 2.8 - time * 0.025)));
  return q.y + (0.12 + 0.12 * u_distortion) * snoise(q * 0.9 + amt * w2);
}
#endif

#if WAVR_GRADIENT == 32
vec3 flow2Gradient(vec2 uv, float time) {
  vec2 p = centeredUV(uv) / u_scale;
  // The current's heading bends across the frame, and the bends drift.
  float bend = 0.18 * sin(p.x * 1.4 - time * 0.13) + 0.1 * sin(p.x * 0.6 + time * 0.08 + 2.0);
  // Lift a length of ribbon along the current.
  vec3 hand = touchPointer();
  vec2 d = (centeredUV(uv) - hand.xy) * vec2(1.7, 4.0);
  bend += hand.z * (0.16 * d.y - 0.092) * exp(-dot(d, d)) / u_scale;
  vec2 q = vec2((p.x - time * 0.1) * 0.55, p.y + bend);
  float h = flow2Height(q, time);
  // Light rakes across the folds from above. One more sample toward the light
  // is enough: the slope along it decides how much a fold catches.
  const float e = 0.008;
  vec2 toLight = q + e * vec2(-0.23, 0.91);
  float slope = 1.4 * (flow2Height(toLight, time) - h) / e;
  float sheen = 0.5 + 0.5 * (0.5 - 0.87 * slope) * inversesqrt(1.0 + slope * slope);
  float folds = 1.5 + 0.7 * u_complexity;
  // The smoothstep rounds pingPong's fold, which the curve below would sharpen
  // into a hairline along every crest.
  float t = smoothstep(0.0, 1.0, pingPong(h * folds + 0.3));
  // Low softness gathers each ribbon toward its crest, so its edges fall off faster.
  t = pow(t, mix(2.2, 1.3, u_softness));
  float glow = smoothstep(-0.6, 0.6, snoise(vec2(q.x * 0.6 + 3.0, h * 0.7 - time * 0.03)));
  t *= 0.62 + 0.38 * glow;
  t *= mix(0.42, 1.0, smoothstep(0.1, 0.95, sheen));
  vec3 col = srgbToLinear(getGradientColor(t));
  float crest = smoothstep(0.85, 1.0, t);
  col += crest * crest * 0.6 * srgbToLinear(getGradientColor(0.82));
  return lightToDisplay(col);
}
#endif

// pulse: a lamp breathing in front of a wall, about six breaths a minute at
// speed 1. The beat is a smoothed sawtooth, a soft attack and a long release
// with no corner in value or slope, and it reaches the edge of the room a
// little after the middle. The light goes to the palette like a heat ramp, the
// first stop where there is none. Scale is the reach, complexity how far the
// edge lags, distortion how unevenly the air carries the light, softness how
// far the lamp stands from the wall.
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
  vec3 hand = lightPointer();
  c = mix(c, hand.xy, 0.45 * hand.z);
  // On a tall screen the lamp keeps its place in the room instead of filling it.
  float fit = min(1.0, 0.25 + 0.75 * u_resolution.x / u_resolution.y);
  vec2 d = (p - c) / (0.42 * u_scale * fit);
  // Air in the room carries the light unevenly.
  float wob = 0.04 + 0.16 * u_distortion;
  d += wob * vec2(snoise(d * 0.35 + vec2(0.0, time * 0.05)),
                  snoise(d * 0.35 + vec2(5.2, 1.3 - time * 0.04)));
  float r = length(d);
  // The breath reaches the edge of the room a little after the middle.
  float a = mix(0.6, 0.2, u_softness);
  float beat = pulseBeat(time / 9.6 - r * (0.02 + 0.022 * u_complexity), a);
  // Lambert's falloff from a small lamp `near` in front of a wall: no plateau
  // and no edge. As it leans in, the light tightens and warms.
  float near = mix(0.95, 0.62, beat) * mix(0.8, 1.25, u_softness);
  float wall = pow(1.0 + r * r / (near * near), -1.5);
  float air = 1.0 / (1.0 + r * r * 0.55);
  // A dim filament is red; only the full breath burns through to the last
  // stop. The room takes the light up as film does, so nothing flattens.
  float light = mix(0.42, 1.0, beat) * (0.30 * air + 1.55 * wall);
  return getGradientColor(0.98 * (1.0 - exp(-1.25 * light)));
}
#endif

// ============================================================
// Light fields
// ============================================================
// Glass, water and glowing surfaces mix light in linear space. Sample the
// stops directly so the colour of the light is independent of palette blur.
// lightToDisplay() rolls the brightest highlights towards white.

// Aperture: one sharp opening in a softly lit plane. The light drifts
// beneath the cut while the opening itself stays perfectly still.
#if WAVR_GRADIENT == 23
// The first stop is the wall. The others run from deep light to the lip.
vec3 apertureLight(float depth) {
  int last = max(u_colorCount - 1, 0);
  int first = min(1, last);
  return lightStops(mix(float(first), float(last), clamp(depth, 0.0, 1.0)), first, last);
}
#endif

#if WAVR_GRADIENT == 23
vec3 apertureGradient(vec2 uv, float time) {
  float px = 1.0 / u_resolution.y;
  vec2 p = centeredUV(uv);
  vec2 eye = mouseEye();
  float haze = clamp(u_distortion, 0.0, 1.0);
  float soft = clamp(u_softness, 0.0, 1.0);
  float aspect = exp2((clamp(u_complexity, 1.0, 8.0) - 4.0) * 0.42);
  // Keep the frame visible on narrow screens without changing its proportions.
  float fit = min(1.0, u_resolution.x / (aspect * u_resolution.y));
  vec2 halfSize = vec2(aspect, 1.0) * (0.32 * u_scale * fit);
  float width = min(halfSize.x, halfSize.y);
  float d = sdRoundedBox(p, halfSize, 0.14 * width * haze * haze);
  float blur = 0.73 * px + 0.017 * haze * haze;
  float open = 1.0 - smoothstep(-blur, blur, d);

  // The core drifts under the cut. Warmth pools on the opposite side.
  vec2 q = clamp(p / halfSize, -1.0, 1.0);
  float breath = 0.66 * sin(0.61 * time + 0.5 * sin(0.227 * time)) + 0.34 * sin(0.0831 * time + 1.1);
  vec2 sweep = vec2(0.74 * sin(0.383 * time + 0.4) + 0.42 * sin(0.1417 * time + 2.1),
                    0.70 * cos(0.457 * time) + 0.46 * sin(0.0977 * time + 0.8)) + 1.5 * eye;
  vec2 center = vec2(0.39, 0.6) * sweep;
  vec2 offset = q - center;
  float warmth = 1.0 - exp(-dot(offset, offset) * (0.44 + 0.14 * breath));

  // Edge light falls off over a different distance on each side.
  vec2 reach = (1.0 - 0.35 * q * sweep) * (0.08 + 0.30 * soft) * width;
  vec2 inset = max(halfSize - abs(p), 0.0);
  vec2 fall = 1.0 - exp(-inset / reach);
  float edge = 1.0 - fall.x * fall.y;
  float crisp = 1.0 - smoothstep(0.1, 0.28, -d / width);
  float depth = mix(crisp, 0.1 + 0.40 * edge + 0.59 * warmth + 0.092 * breath, smoothstep(0.0, 1.0, soft));
  vec3 light = apertureLight(depth);
  vec3 lip = srgbToLinear(u_colors[max(u_colorCount - 1, 0)]);
  float line = exp(-abs(d) / (0.66 * px + 0.004 * width));
  light = mix(light, lip, 0.12 * line);
  light *= 0.85 + 0.08 * breath + 0.08 * line + 0.11 * edge + 0.16 * warmth;

  // A broad wash of reflected light on the wall and a narrow halo at the cut.
  vec2 screen = uv * 2.0 - 1.0;
  vec3 wall = srgbToLinear(u_colors[0]) * (1.0 - 0.73 * smoothstep(0.0, 1.6, dot(screen, screen)));
  vec2 gap = max(abs(p) - halfSize, 0.0);
  float spill = exp(-length(gap / (halfSize + 0.09)) * (1.33 - haze));
  float halo = exp(-max(d, 0.0) / (0.028 + 0.18 * haze));
  vec3 core = srgbToLinear(u_colors[clamp(u_colorCount - 1, 0, 1)]);
  vec3 bounce = mix(core, lip, 0.065 + 0.68 * warmth);
  float wash = (0.53 * spill + 0.28 * halo) * (1.0 + 0.2 * breath);
  wall = mix(wall, bounce * framePeak(), min(1.0, haze * wash));
  return lightToDisplay(mix(wall, light * framePeak(), open));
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
  // Signed distance to the swaying ellipse in canvas heights, positive outside,
  // easing toward the middle to a measure that doesn't depend on direction.
  // Out of focus, the first-order distance is enough: the radial excess over
  // the gradient of r.
  float toLoop = blur > 1.0 ? (r - target) / length(dir / vec2(a, b)) : sdEllipse(p, vec2(a, b) * target);
  float d = mix((r - target) * b, toLoop, onLoop);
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
  // A narrow screen steps back from the loop until it fits, glow and all.
  float fit = min(1.0, 1.28 * u_resolution.x / u_resolution.y);
  float px = 1.0 / (fit * u_resolution.y);
  vec2 p = centeredUV(uv) / fit - vec2(0.0, 0.01 * sin(time * 0.17));
  float soft = clamp(u_softness, 0.0, 1.0);
  float wobble = 0.15 + 0.85 * clamp(u_distortion, 0.0, 1.0);
  float a = 0.31 * u_scale;
  vec2 tilt = mouseEye();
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
    float tiltAngle = 0.38 * tilt.x + 0.06 * fi * sin(time * 0.13 + fi);
    mat2 rot = mat2(cos(tiltAngle), sin(tiltAngle), -sin(tiltAngle), cos(tiltAngle));
    vec2 lp = rot * (p - vec2(0.0, 0.06 * fi));
    // Never a circle: sdEllipse divides by the difference of the half axes.
    float cosTilt = min(0.95, (0.34 + 0.23 * tilt.y + 0.05 * sin(time * 0.19 + fi * 2.0)) * (1.0 + 0.3 * fi));
    vec3 core;
    vec3 glow;
    vec3 l = haloLoop(lp, a * (1.0 + 0.05 * fi), cosTilt, time + fi * 7.0, soft, wobble, 1.0 + 2.0 * fi, px, core, glow);
    float weight = (i == 0 ? 1.0 : 0.22 / fi) * framePeak();
    // Striations on the main loop only, where its far arc is in focus.
    float striated = i == 0 ? 1.0 + 0.2 * stripes * clamp(glow.g * 1.5, 0.0, 1.0) * clamp(1.0 + lp.y / (0.3 * a), 0.0, 1.0) : 1.0;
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
  return 0.72 * snoise(q) + 0.28 * snoise(vec2(-q.x, q.y));
}

// Filaments along the streamers, f of them per radian of u, flowing outward;
// 0..1, faded to their mean where they would come closer than a few
// pixels.
float coronaFilaments(float u, float s, float f, float time, float fw) {
  float n = snoise(vec2(u * f, s * 0.6 - time * 0.12));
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
  // Fan the streamers about the waist, leaving the central eye anchored.
  vec2 fan = mouseEye();
  k *= exp2(0.82 * fan.y);
  p.x -= fan.x * p.y * 0.64;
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

  // The glass stays still. Small differences in thickness along each flute
  // change how a moving source is refracted and where its reflection falls.
  float panelW = 1.0 / (2.5 + 0.85 * u_complexity);
  float panel = p.x / panelW + 0.5;
  float id = floor(panel);
  float face = fract(panel) * 2.0 - 1.0;
  // Round off the refraction at each seam instead of blurring the whole
  // image. At a shared edge both panes converge on the same ray.
  float blur = clamp(u_focus, 0.0, 1.0);
  float edge = 1.0 - abs(face);
  float px = 2.0 / (panelW * u_resolution.y * u_scale);
  // A shallow focal plane crosses the glass as the lights pass behind it.
  float depth = sin(2.4 * p.x + 0.84 * time + 0.4 * p.y);
  blur += 0.58 * blur * (1.0 - blur) * depth;
  float radius = max(px, 0.91 * blur * blur);
  float clarity = smoothstep(0.0, radius, edge);
  float contrast = 1.0 - blur * blur;
  float thickness = snoise(vec2(id * 1.57, p.y * 1.4)) * clarity;
  face *= clarity;
  float bevel = face * face * face;
  float ripple = snoise(vec2(panel * 2.4, p.y * 1.9));
  float bend = warp * contrast * (-0.82 * face + 2.12 * bevel + 0.42 * thickness + 0.09 * ripple);

  vec2 q = p;
  vec3 pull = wallLight(uv);
  q += pull.xy / u_scale;
  q.x += panelW * bend;
  q.y += 0.038 * bend + 0.076 * warp * contrast * thickness;
  q.y += 0.054 * snoise(q * vec2(1.54, 1.27) + vec2(0.13, 0.22) * time);

  vec3 glass = srgbToLinear(u_colors[0]);
  vec3 light = 0.044 * glass;
  float span = 0.5 * u_resolution.x / u_resolution.y / u_scale;
  float size = mix(0.10, 0.35, soft);
  float width = 0.081 + 0.26 * soft + 0.53 * blur * blur;
  // Project red and blue to opposite sides of the reflected highlight.
  float split = min(0.52 * width, 0.24 * warp * contrast * (0.7 + abs(face)));
  vec3 dispersion = vec3(split, 0.0, -split);
  int count = max(4, lights);
  for (int i = 0; i < 7; i++) {
    if (i >= count) break;

    // Soft pools of light come into focus at different distances behind
    // the glass. Each one casts a reflection on the side facing it.
    float fi = float(i);
    float orbit = (0.74 + 0.052 * fi) * time + fi * 2.39 - 0.88 + 0.31 * sin(0.52 * time + fi);
    float focus = 0.5 + 0.5 * cos(orbit + 0.4 * fi);
    float x = (span * 0.87 + 0.09) * sin(orbit);
    float y = 0.325 * sin(orbit * 1.42 + 0.44 * fi);

    vec2 d = q - vec2(x, y);
    d.y += d.x * 0.55 * sin(orbit + fi) + 0.38 * d.x * d.x * cos(orbit);
    d /= vec2(0.21 + 0.39 * span, size * (1.38 - 0.55 * focus));
    float wash = (0.23 + 0.79 * focus) * exp(-dot(d, d));
    float source = exp(-3.2 * d.x * d.x - 2.7 * d.y * d.y);
    float reflection = face + 1.24 * d.x + 0.27 * thickness + 0.065 * ripple;
    vec3 ray = (reflection + dispersion) / width;
    vec3 gleam = exp(-ray * ray);

    // The back surface reflects a faint, broader image of the same source.
    float back = exp(-abs(face - d.x + 0.14 * thickness) / (1.7 * width));
    int stop = min(1 + i % lights, last);
    vec3 reflected = wash * mix(vec3(1.13), 0.68 + 1.03 * gleam + 0.53 * back, contrast);
    vec3 tint = srgbToLinear(u_colors[stop]);
    light += tint * (reflected + source * (0.21 + 0.75 * focus));

    // Only the pane facing a nearby source catches its pale reflection.
    vec3 catchLight = source * gleam * gleam * contrast * focus;
    light += sqrt(tint) * catchLight * 1.07;
  }

  // Spill the existing colours into the reflection, even in darker panes.
  light += pull.z * (0.94 * light + 0.42 * glass) * (1.0 + contrast * face);

  // A thin return of light on one side of the glass spreads as it frosts.
  float seam = exp(-edge / (0.022 + radius * 0.43));
  float rim = exp(-edge / (0.10 + radius * 0.54)) * (0.5 + 0.5 * face);
  float striae = snoise(vec2(panel * 13.0, p.y * 1.9));
  float transmission = 0.32 * face + 0.92 * rim - 0.62 * seam;
  light *= 0.92 + contrast * (transmission + 0.092 * ripple + 0.045 * striae);
  light += glass * 0.42 * rim * contrast;

  // The frosted surface scatters even the brightest reflections.
  light = 1.0 - exp(-1.32 * light);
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
  // Light spills farther inward from the edge nearest the hand.
  vec2 lean = mouseEye();
  reach *= exp(0.78 * dot(clamp(p / halfSize, -1.0, 1.0), lean));
  float body = coveLight(p, halfSize, reach) * exp(0.35 * wander * n2);
  float lip = coveLight(p, halfSize, 0.38 * reach) * exp(0.9 * wander * n2);

  // Exposure: light adds without limit and the frame takes it up as film does.
  vec3 light = tint * 2.9 * body + pools * 0.8 * wander + srgbToLinear(u_colors[last]) * 1.4 * lip;
  return lightToDisplay(srgbToLinear(u_colors[0]) + (1.0 - exp(-light)) * framePeak());
}
#endif

// Chamber: translucent strata surround a sliver of light. Opposing currents
// catch and scatter each stratum's reflection across a shallow pool.
#if WAVR_GRADIENT == 30
vec3 chamberGradient(vec2 uv, float time) {
  vec2 p = (uv - 0.5) * vec2(1.72, 1.0);
  vec2 eye = mouseEye() + vec2(0.35 * sin(0.43 * time), 0.13 * cos(0.36 * time));
  float soft = clamp(u_softness, 0.0, 1.0);
  float turbulence = clamp(u_distortion, 0.0, 1.0);

  // Fold the view at the waterline before shading. The projected currents
  // spread out closer to the eye, and vanish where the two halves meet.
  p.y += 0.152 + 0.044 * eye.y;
  float pool = max(-p.y, 0.0);
  float water = smoothstep(0.0, 0.008, pool);
  p.y = abs(p.y);
  float waves = 0.0;
  if (pool > 0.0) {
    vec2 w = vec2(p.x, 6.7 * p.y) / (0.142 + pool);
    waves = snoise(w * 1.65 + vec2(0.1, 0.64) * time)
          + 0.54 * snoise(w * vec2(3.0, 5.0) - 0.53 * time)
          + 0.24 * snoise(w * vec2(7.7, 13.0) + 1.04 * time);
    p.y += waves * min(0.061, pool * 0.37) * (0.65 + turbulence);
    p.x += water * waves * 0.016;
  }

  // Zoom the light and its reflection together, keeping the horizon steady.
  p /= 0.45 + 0.55 * u_scale;
  float px = max(1.72 / u_resolution.x, 1.0 / u_resolution.y);
  float drift = 0.13 * sin(0.54 * time);
  float beam = p.x + 0.28 * p.y - drift - 0.07;
  float shafts = snoise(vec2(beam * 10.0, 0.19 * time))
               + 0.3 * snoise(vec2(beam * 47.0, time * 0.21));
  float field = 0.765 - 0.13 * p.y + 0.037 * shafts
              + 0.16 * exp(-abs(beam) * 11.0);

  // Share the fine texture across depths. Each layer below only needs
  // one additional noise sample to give the fold its own silhouette.
  vec2 rock = p * vec2(5.3, 3.2) + eye * 0.35;
  float grain = snoise(rock + 0.08 * time)
              + 0.44 * snoise(rock * 3.1 + 0.13 * time)
              + 0.20 * snoise(rock * 10.0 - 0.09 * time);
  vec2 fine = rock * vec2(0.36, 1.05) + vec2(0.0, time * 0.33);
  float nearGrain = snoise(fine);
  float farGrain = snoise(fine + 6.7);

  // Composite back to front. The nearest folds move furthest with the eye.
  float density = 7.0 + u_complexity * 0.60;
  for (int i = 0; i < 10; ++i) {
    float z = float(i) / density;
    vec2 q = p + vec2(0.28, 0.13) * eye * z;
    float fold = 4.7 * q.y + 3.4 * z + 0.5 * time;
    float x = q.x + (0.115 + 0.142 * z) * sin(fold)
            + 0.05 * sin(fold * 1.83 + z) + 0.07 * cos(time * 0.46 + 2.0 * z);
    vec2 v = q * vec2(0.56, 1.35) + vec2(2.1 * z, 0.17 * time);
    float relief = snoise(v) + 0.23 * mix(farGrain, nearGrain, z) + grain * (0.028 + 0.21 * z);
    float d = abs(x) - 0.065 - 0.69 * z + (0.045 + 0.073 * turbulence) * relief
            + 0.033 * sin(11.0 * q.y - 5.3 * z + time);
    float edge = exp(-abs(d) / (0.029 + 0.046 * soft));
    float glow = 0.5 + 0.5 * sin(3.9 * x - 5.1 * z + 4.4 * q.y - 0.97 * time);
    float shade = 0.565 - 0.61 * z + 0.096 * relief + 0.142 * glow - 0.2 * p.y;
    shade += (0.055 + 0.22 * glow) * edge + 0.096 * exp(-abs(d) * 380.0);
    // Follow the contour of each edge with fine veins of light.
    float strata = d * (290.0 + 100.0 * z) + grain * 2.8 + q.y * 3.0;
    float ridges = cos(strata) + 0.44 * cos(2.61 * strata + 1.7);
    shade += (0.009 + 0.024 * glow) * ridges * edge;
    float blur = px + 0.005 * turbulence + 0.013 * water + 0.008 * soft * max(0.0, 1.0 - z);
    field = mix(field, shade, smoothstep(-blur, blur, d));
  }

  // Scatter the light through the folds, then pick out the wave crests.
  field += 0.102 * (1.0 + turbulence) * exp(-abs(beam) * 5.8) * (1.0 + 0.51 * shafts);
  float patina = snoise(p * 47.0 + time * 0.24);
  float threads = snoise(vec2(beam * 138.0, 0.45 * p.y - time * 0.11));
  field += 0.011 * patina + 0.015 * threads * field;
  field += 0.067 * exp(-abs(p.y) * 12.5) * field;
  float glint = 0.19 * smoothstep(0.58, 1.18, waves) * field;
  field -= water * (0.036 + 0.71 * pool - 0.041 * waves - glint);
  return lightToDisplay(lightRamp(field) * mix(1.0, framePeak(), clamp(field, 0.0, 1.0)));
}
#endif

// Resonance: backlit cloud banks. The large folds set the lighting and
// smaller eddies break up their silhouettes without speckling the shadows.
#if WAVR_GRADIENT == 31
float resonanceBank(vec2 p, float time, out float relief, out float ridge) {
  const mat2 turn = mat2(1.59, 1.24, -1.24, 1.59);
  float footprint = max(length(dFdx(p)), length(dFdy(p)));
  float falloff = 0.55 - 0.16 * u_softness;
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
  // Nearby cloud banks part more than the clouds in the distance.
  vec3 hand = touchPointer();
  vec2 fromHand = p - scale * hand.xy;
  float lift = hand.z * exp(-9.0 * dot(fromHand, fromHand));
  float lightDistance = length(p - lightAt);
  vec2 flow = vec2(snoise(p * 2.2 + 0.085 * time), snoise(p * 1.5 - 0.055 * time + 2.7));

  // The pulse shares its clock with resonancePulse. At speed 0.65 each
  // breath lasts ten seconds and beats four times.
  float cycle = time * (6.2831853 / 1.625);
  float breath = 0.25 * cycle;
  float backlight = exp(-2.2 * lightDistance);
  float fog = 0.52 + 0.36 * backlight + 0.072 * flow.y;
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
    float magnification = (1.15 - 0.30 * z) * (1.0 - (0.052 + 0.026 * z) * swell);
    vec2 drift = vec2(0.026 - 0.034 * z, 0.036 - 0.012 * z) * time;
    vec2 sampleAt = magnification * p + drift + z * (vec2(7.5, 3.2) + 0.006 * flow.yx);
    sampleAt -= fromHand * lift * (0.06 + 0.22 * z);
    float relief, ridge;
    float billows = resonanceBank(sampleAt, time, relief, ridge);
    float fold = 0.23 * sin(dot(p, vec2(2.4, 5.2)) + 2.23 * z + 0.22 * sin(0.5 * time));

    // The pulse moves from dense folds into thinner wisps. Each bank
    // has its own moving contours and a slight delay in the same beat.
    float contour = ridge + fold;
    float phase = 11.0 * contour + cycle - 1.1 * z + 2.6 * flow.y;
    float pressure = u_sonarEnabled * exp(2.4 * (cos(phase) - 1.0));
    float depth = billows + fold + 0.354 * lightDistance - 0.095 * z - 0.083
                + 0.036 * swell + 0.008 * pressure;
    // The farthest bank closes the sky: no gap opens on it, and it has no edge.
    float lining = depth + 0.03;
    float rim = i == 0 ? 0.0 : exp(-lining * lining / (lining > 0.0 ? 0.012 : 0.035));
    float light = 0.40 - 0.15 * z - 0.39 * depth + 0.16 * relief + 0.36 * backlight;
    light += (0.225 + 0.31 * backlight) * rim;

    light += lift * (0.095 + 0.14 * rim) + 0.025 * pressure;
    if (struck) {
      // The local density bends the crests. They fade out where a steep slope
      // packs them tighter than the pixels.
      float crest = sin(55.0 * contour + 16.0 * u_rippleTime - 2.0 * z + 5.0 * billows);
      crest *= 1.0 - smoothstep(0.9, 3.0, 55.0 * length(vec2(dFdx(contour), dFdy(contour))));
      light += hit * (0.055 + 0.026 * rim + (0.034 + 0.122 * rim) * crest);
    }
    fog = mix(fog, light, i == 0 ? 0.8 : smoothstep(-0.20, 0.10, depth));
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
#elif WAVR_GRADIENT == 32
  return flow2Gradient(uv, time);
#else
#error Unknown WAVR_GRADIENT
#endif
}
