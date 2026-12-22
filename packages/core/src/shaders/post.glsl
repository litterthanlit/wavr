uniform int u_storeAs; // a snapshot for a canvas in the other profile: 1 Display P3, 2 sRGB
uniform sampler2D u_outgoing;
uniform float u_outgoingWeight;

// Post program: global effects on the composited layers (u_sceneTexture). It
// contains no gradient code. Needs common.glsl ahead of it.

// ============================================================
// Tone Mapping
// ============================================================

// Palettes and layer colours are display-referred (0..1, already sRGB), so a
// tone map here must not re-expose them: a plain Reinhard c / (c + 1) sends 1.0
// to 0.5 and halves every frame's brightness.

// Identity up to `knee`, then eases toward 1.0 with the same slope at the join
// (C2: tanh has no curvature at 0). Values far above the knee are capped so
// tanh never sees an argument large enough to overflow on a driver.
vec3 highlightShoulder(vec3 c, float knee) {
  vec3 over = max(c - knee, 0.0) / (1.0 - knee);
  return min(c, vec3(knee)) + (1.0 - knee) * tanh(min(over, vec3(10.0)));
}

// The shoulder under the frame's peak: white, or in HDR the peak, with the
// knee at the same share of it.
vec3 peakShoulder(vec3 c, float knee) {
  float peak = displayPeak();
  return peak * highlightShoulder(c / peak, knee);
}

// ACES filmic fit (Narkowicz) behind an exposure, so it is a contrast curve
// rather than a brightness change: input is scaled by 0.4 and the result by
// 1 / aces(0.4), which keeps white near 0.98 and mid-grey near 0.55, and deepens the
// shadows. A shoulder at 0.9 then rolls off anything the curve pushed past white.
vec3 acesFilmic(vec3 x) {
  x *= 0.4;
  vec3 aces = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  return peakShoulder(aces * 1.8492, 0.9);
}

// 2 = ACES filmic. The rest leave the frame alone: 1, which older scenes carry,
// was a shoulder from 0.8 that stopped white at 243.
vec3 applyToneMap(vec3 c) {
  if (u_toneMapMode == 2) return acesFilmic(c);
  return c;
}

vec4 sampleSceneRGBA(vec2 uv) {
  return textureLod(u_sceneTexture, compositeUV(uv, vec2(textureSize(u_sceneTexture, 0))), 0.0);
}

vec3 sampleScene(vec2 uv) {
  return sampleSceneRGBA(uv).rgb;
}

// ============================================================
// Room view — intersect each viewing ray with a cylindrical light field.
// A reflection across the floor continues the same wall. No extra scene
// render, readback or allocation is needed, even during a two-layer fade.
// ============================================================

uniform vec2 u_roomLook;
uniform float u_roomDepth;

vec2 roomProjection(vec2 screen, out float floorDepth, out float distanceToWall) {
  float aspect = u_resolution.x / u_resolution.y;
  vec2 p = (screen - 0.5) * vec2(aspect, 1.0);
  float yaw = u_roomLook.x, pitch = u_roomLook.y;
  vec2 facing = vec2(sin(yaw), cos(yaw));
  vec2 right = vec2(facing.y, -facing.x);
  float focal = max(0.78, aspect * 0.34);
  vec2 direction = right * p.x + facing * (cos(pitch) * focal - sin(pitch) * p.y);
  float rise = sin(pitch) * focal + cos(pitch) * p.y;

  // Lean as the viewer turns. Positive root of |eye + t * direction| = 1.
  vec2 eye = vec2(0.105 * sin(yaw), 0.065 * cos(yaw));
  float b = dot(eye, direction);
  float a = dot(direction, direction);
  float t = (sqrt(b * b + a * (1.0 - dot(eye, eye))) - b) / a;
  vec2 wall = eye + t * direction;
  float y = t * rise;
  distanceToWall = t * length(direction);
  float floorY = -0.31;
  floorDepth = floorY - y;

  // The wall wraps through the rear without a seam. Match the horizontal
  // magnification to the canvas aspect so circles stay round at the front.
  // Four bays around the viewer. The rounded extrema join adjacent bays
  // with zero slope, avoiding hard seams even on asymmetric images.
  float arc = asin(0.98 * 2.0 * wall.x * wall.y) / 1.37046;
  float span = clamp(0.67 * aspect, 0.25, 2.0);
  float u = 0.5 + 0.5 * arc * inversesqrt(mix(span * span, 1.0, arc * arc));
  float v = floorY + abs(y - floorY);
  v = (v - floorY) / 0.91;
  // A soft cove overhead rather than stretching the top texel to infinity.
  v = 1.0 - abs(1.0 - v);
  return vec2(u, clamp(v, 0.0, 1.0));
}

// Main — global effects on the composited layers
// ============================================================

void main() {
  vec2 uv = v_uv;
  float floorDepth = 0.0, wallDistance = 1.0;
  vec2 surface = v_uv;
  if (u_roomDepth > 0.0) {
    vec2 projected = roomProjection(uv, floorDepth, wallDistance);
    surface = mix(uv, projected, u_roomDepth);
    uv = surface;
  }

  vec3 color = sampleScene(uv);
  // Cinematic bloom: the light of the scene's bright parts, spread at every
  // scale by the bloom pyramid, added back in linear light like an exposure:
  // 1 - (1 - c) e^-bloom adds `bloom` where the scene is dark and eases into
  // white, never past it, where it is bright, so a glow never clips to a flat
  // patch, and where there is no bloom the scene is untouched. In HDR it eases
  // into the peak P instead, P - (P - c) e^(-bloom / P): light P times
  // brighter (with a threshold P times higher) glares P times brighter.
  if (u_realBloomEnabled) {
    vec3 bloom = textureLod(u_bloomTexture, uv, 0.0).rgb * u_realBloomGain;
    float peak = framePeak();
    color = linearToSrgb(peak - (peak - min(srgbToLinear(color), peak)) * exp(-bloom / peak));
  }

  // Vignette — natural lens falloff with elliptical shape
  if (u_vignette > 0.0) {
    vec2 vigUV = uv - 0.5;
    vigUV.x *= u_resolution.x / u_resolution.y; // aspect-correct
    float vig = length(vigUV) * 1.2;
    vig = vig * vig; // quadratic falloff like real optics
    vig = smoothstep(0.3, 1.0, vig);
    color *= 1.0 - vig * u_vignette;
  }

  // Film grain: strongest in the mid-tones, almost none in black and in white.
  if (u_grain > 0.0) {
    float cell = max(1.0, floor(u_resolution.y / 1080.0 + 0.5));
    vec2 frame = 61.0 * hash22(vec2(u_grainFrame, 7.0));
    vec2 g = floor(gl_FragCoord.xy / cell) + floor(frame);
    vec2 a = hash22(g);
    vec2 b = hash22(g + 173.0);
    // Clumps: silver gathers over two or three cells.
    vec2 q = gl_FragCoord.xy / (2.3 * cell) + frame;
    vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
    float clump = mix(mix(hash22(i).x, hash22(i + vec2(1, 0)).x, f.x),
                      mix(hash22(i + vec2(0, 1)).x, hash22(i + vec2(1, 1)).x, f.x), f.y) - 0.5;
    vec3 n = vec3(a.x + b.x - 1.0) + 0.9 * clump;
    n += 0.35 * (vec3(a.y, b.y, fract(a.y + b.y)) - 0.5);
    float lum = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float density = mix(0.35, 1.0, smoothstep(0.0, 0.2, lum)) * mix(1.0, 0.35, smoothstep(0.45, 1.0, lum));
    color += n * u_grain * 0.06 * density;
  }

  // Tone mapping
  color = applyToneMap(color);

  vec3 outColor = clamp(color, 0.0, displayPeak());

  // Spec 0004: Deband — add ±0.5 LSB of noise per channel to smooth 8-bit banding.
  // Interleaved Gradient Noise (Jiménez) spreads error across high frequencies,
  // so the eye averages it against the gradient signal and banding disappears.
  if (u_debandEnabled) {
    float n = interleavedGradientNoise(gl_FragCoord.xy) - 0.5;
    outColor += vec3(n) * (u_debandStrength / 255.0);
  }

  // Alpha is whatever the layers left (opacity and masks).
  fragColor = vec4(outColor, sampleSceneRGBA(surface).a);
  if (u_roomDepth > 0.0) {
    // At a grazing angle the floor catches more of the wall. Scatter the
    // reflection along the polished surface; keep bright HDR cores intact.
    float falloff = 1.0 - 0.35 * smoothstep(0.92, 1.14, wallDistance);
    // Light washing down the wall and a narrow contact shadow anchor the
    // horizon. Its width remains smooth at phone resolution.
    float joint = max(0.002, 2.0 / u_resolution.y);
    float contact = exp(-abs(floorDepth) / joint);
    float wash = exp(-abs(floorDepth) * 10.0);
    vec3 room = fragColor.rgb * (falloff + 0.14 * wash - 0.15 * contact);
    if (floorDepth > 0.0) {
      float d = min(1.0, floorDepth * 2.4);
      float roughness = (hash(gl_FragCoord.xy) - 0.5) * d;
      vec2 spread = vec2(0.006 * roughness, (0.055 + roughness * 0.07) * d);
      vec3 scatter = 0.5 * (sampleScene(surface + spread) + sampleScene(surface - spread));
      room = mix(room, scatter, 0.38 * d);
      float reflectance = (0.80 - 0.51 * sqrt(d)) + 0.045 * roughness;
      room *= mix(1.0, reflectance, smoothstep(0.0, joint, floorDepth));
    }
    // The wash lifts white past the peak. The screen would cut that off, a frozen frame would not.
    fragColor.rgb = min(mix(fragColor.rgb, room, u_roomDepth), displayPeak());
  }
  // The snapshot already contains its own effects and camera projection.
  if (u_outgoingWeight > 0.0) {
    fragColor = mix(fragColor, textureLod(u_outgoing, v_uv, 0.0), u_outgoingWeight);
  }
  if (u_storeAs != 0) {
    // Convert the snapshot once, before the canvas changes primaries: the
    // transforms of palette.ts between linear sRGB and Display P3, by column.
    const mat3 toP3 = mat3(
      0.8224621, 0.0331941, 0.0170827,
      0.1775380, 0.9668058, 0.0723974,
      0.0,       0.0,       0.9105199
    );
    const mat3 toSrgb = mat3(
      1.2249401, -0.0420569, -0.0196376,
      -0.2249402, 1.0420571, -0.0786361,
      0.0,        0.0,        1.0982735
    );
    vec3 light = srgbToLinear(max(fragColor.rgb, 0.0));
    fragColor.rgb = linearToSrgb(max(u_storeAs == 1 ? toP3 * light : toSrgb * light, 0.0));
  }
}
