#version 300 es
precision highp float;

layout(location = 0) in vec2 a_position;
out vec2 v_uv;
void main() {
  v_uv = clamp(a_position * 0.5 + 0.5, 0.0, 1.0);
  gl_Position = vec4(a_position, 0.0, 1.0);
}
