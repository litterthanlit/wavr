// Layer program: renders one layer. Needs common.glsl, mouse.glsl, gradients.glsl
// (and hsl.glsl + blend-modes.glsl for compositing) ahead of it.

// Main — one layer
// ============================================================

// Per-layer work only: distortion map, mouse warp, the gradient
// (a single call to computeGradient, so it is inlined once), image blend, mask,
// opacity and compositing over the previous layers. Global effects are
// post.glsl's job.
void main() {
  vec2 uv = v_uv;
  float time = u_time * u_speed;
  // Distortion map UV displacement
  if (u_hasDistortionMap > 0.5) {
    vec2 distSample = texture(u_distortionMap, uv).rg;
    uv += (distSample - 0.5) * u_distortionMapIntensity;
  }

  uv = mouseWarp(uv);
  vec3 color = computeGradient(uv, time);

#if WAVR_GRADIENT != 8
  // Image blend over procedural gradient (when type != image but image is
  // uploaded).
  if (u_hasImage > 0.5) {
    vec2 imgUV = (uv - 0.5) / u_imageScale + 0.5 + u_imageOffset;
    vec4 imgSample = texture(u_imageTexture, clamp(imgUV, 0.0, 1.0));
    vec3 imgColor = imgSample.rgb;
    float imgAlpha = imgSample.a * u_imageBlendOpacity;

    if (u_imageBlendMode == 0) color = imgColor;
    else if (u_imageBlendMode == 1) color = mix(color, imgColor, imgAlpha);
    else if (u_imageBlendMode == 2) color = mix(color, color * imgColor, imgAlpha);
    else if (u_imageBlendMode == 3) color = mix(color, 1.0 - (1.0 - color) * (1.0 - imgColor), imgAlpha);
    else if (u_imageBlendMode == 4) {
      vec3 ov = mix(2.0 * color * imgColor,
                    1.0 - 2.0 * (1.0 - color) * (1.0 - imgColor),
                    step(0.5, color));
      color = mix(color, ov, imgAlpha);
    }
  }
#endif

  // Shape mask
  float mask = computeMask(v_uv, u_time * u_speed);

  // Text mask (overrides shape mask when enabled)
  if (u_textMaskEnabled > 0.5) {
    mask = texture(u_textMaskTexture, v_uv).r;
  }

  vec3 layerColor = clamp(color, 0.0, displayPeak());
  float layerAlpha = u_layerOpacity * mask;

  if (u_compositeEnabled) {
    vec3 base = texture(u_compositePrev, compositeUV(v_uv, vec2(textureSize(u_compositePrev, 0)))).rgb;
    vec3 blended = dispatchBlend(base, layerColor, u_blendMode);
    fragColor = vec4(mix(base, blended, layerAlpha), 1.0);
  } else {
    fragColor = vec4(layerColor, layerAlpha);
  }
}
