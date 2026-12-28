#version 300 es
// ^ Must be the very first line. Selects GLSL ES 3.00 (the WebGL2 shader language).

// Runs once per vertex. We draw 6 vertices = 2 triangles = one rectangle
// covering the whole canvas. The globe itself is drawn in the fragment shader.

// The 6 corners in clip space (x and y run from -1 to 1, (0,0) = canvas centre).
const vec2 CORNERS[6] = vec2[6](
  vec2(-1.0, -1.0), vec2( 1.0, -1.0), vec2(-1.0,  1.0), // triangle 1: bottom-left half
  vec2(-1.0,  1.0), vec2( 1.0, -1.0), vec2( 1.0,  1.0)  // triangle 2: top-right half
);

void main() {
  // gl_VertexID is built in: 0 for the first vertex, 1 for the second, ... 5.
  vec2 position = CORNERS[gl_VertexID];

  // gl_Position is the required output: (x, y, z, w). Flat 2D -> z = 0, w = 1.
  gl_Position = vec4(position, 0.0, 1.0);
}
