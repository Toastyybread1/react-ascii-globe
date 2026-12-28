#version 300 es
precision highp float;

// ---- Inputs from JavaScript (same value for every pixel in a frame) ----
uniform vec2 u_resolution;    // canvas size, device pixels
uniform vec2 u_cellSize;      // one character cell, device pixels
uniform vec2 u_gridOffset;    // where the character grid starts (centres it vertically)
uniform float u_globeRadius;  // globe radius as a fraction of half the shorter canvas side
uniform float u_yaw;          // spin around the Earth's axis (radians)
uniform float u_pitch;        // extra up/down tilt from dragging (radians)
uniform float u_tilt;         // axial tilt (radians)

uniform sampler2D u_earth;    // equirectangular Earth map
uniform bool u_hasEarth;      // false until the image has loaded
uniform float u_earthLod;     // which mipmap level of the Earth map to read

uniform sampler2D u_atlas;    // all glyphs side by side, white on transparent
uniform float u_glyphCount;

uniform vec3 u_color;         // character color
uniform vec3 u_bgColor;       // background color

out vec4 fragColor;

const float PI = 3.14159265359;
const float CAMERA_DIST = 3.0; // camera sits on the +z axis, looking at the origin

// ---- Rotation matrices. GLSL fills mat3 column by column. ----
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1, 0, 0,  0, c, s,  0, -s, c); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0, -s,  0, 1, 0,  s, 0, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0,  -s, c, 0,  0, 0, 1); }

// ---- Procedural continents (used until/unless earth.jpg loads) ----
float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

// Smoothly blend random values at the 8 corners of the surrounding cube.
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i + vec3(0, 0, 0)), hash(i + vec3(1, 0, 0)), f.x),
                 mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
                 mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

// "Fractal" noise: big blobs plus smaller and smaller detail.
float fbm(vec3 p) {
  float v = 0.0, amp = 0.5;
  for (int i = 0; i < 5; i++) {
    v += amp * noise(p);
    p *= 2.03;
    amp *= 0.5;
  }
  return v;
}

// How bright the Earth's surface is at point p (a unit vector in Earth's own frame).
float surfaceBrightness(vec3 p) {
  if (u_hasEarth) {
    // Point on sphere -> latitude/longitude -> texture coordinate.
    float lon = atan(p.x, p.z);              // -PI..PI, east positive
    float lat = asin(clamp(p.y, -1.0, 1.0)); // -PI/2..PI/2, north positive
    vec2 uv = vec2(0.5 + lon / (2.0 * PI), 0.5 - lat / PI);
    vec3 c = textureLod(u_earth, uv, u_earthLod).rgb;

    // Oceans are blue-dominant; land (even dark forest) and ice are not.
    float ocean = smoothstep(0.02, 0.10, c.b - c.r);
    float lum = dot(c, vec3(0.299, 0.587, 0.114));
    return mix(0.55 + 0.45 * lum, 0.10 + 0.35 * lum, ocean);
  }
  float land = smoothstep(0.47, 0.53, fbm(p * 2.0 + 7.0));
  float ice = smoothstep(0.85, 0.92, abs(p.y));
  return max(mix(0.15, 0.75, land), ice);
}

void main() {
  // 1. Which character cell is this pixel in, and where inside that cell?
  vec2 gridPos = (gl_FragCoord.xy - u_gridOffset) / u_cellSize;
  vec2 cell = floor(gridPos);
  vec2 local = gridPos - cell; // 0..1 inside the cell

  // 2. Every pixel in a cell uses the cell's centre, so the whole cell gets one glyph.
  vec2 center = u_gridOffset + (cell + 0.5) * u_cellSize;
  vec2 screen = (center - 0.5 * u_resolution) / (0.5 * min(u_resolution.x, u_resolution.y));

  // 3. Ray-cast a unit sphere at the origin from a camera at (0, 0, CAMERA_DIST).
  //    The field of view is chosen so the sphere's edge lands at u_globeRadius on screen.
  float edgeTan = tan(asin(1.0 / CAMERA_DIST));
  vec3 ro = vec3(0.0, 0.0, CAMERA_DIST);
  vec3 rd = normalize(vec3(screen * edgeTan / u_globeRadius, -1.0));
  float b = dot(ro, rd);
  float h = b * b - (dot(ro, ro) - 1.0); // discriminant of |ro + t*rd|^2 = 1
  if (h < 0.0) {
    fragColor = vec4(u_bgColor, 1.0); // ray missed the globe
    return;
  }
  float t = -b - sqrt(h);   // nearest of the two hits
  vec3 n = ro + t * rd;     // on a unit sphere, the hit point IS the surface normal

  // 4. Rotate from view space into the Earth's own frame (undo pitch, tilt, spin).
  vec3 p = rotY(-u_yaw) * rotZ(u_tilt) * rotX(-u_pitch) * n;
  float surface = surfaceBrightness(p);

  // 5. Diffuse (Lambert) lighting from the upper-left front. Light is fixed in view
  //    space, so the shadow stays put while the Earth turns underneath it.
  vec3 lightDir = normalize(vec3(-0.6, 0.35, 0.7));
  float diffuse = max(dot(n, lightDir), 0.0);
  float brightness = clamp(surface * (0.06 + 0.94 * diffuse), 0.0, 1.0);

  // 6. Brightness -> glyph index -> coordinate inside the atlas.
  float idx = floor(brightness * (u_glyphCount - 1.0) + 0.5);
  vec2 atlasUV = vec2((idx + local.x) / u_glyphCount, 1.0 - local.y);
  // Explicit derivatives: how fast atlasUV changes per screen pixel. Without them the GPU
  // sees the jump between neighbouring tiles at cell edges and picks a blurry mip level.
  vec2 ddx = vec2(1.0 / (u_cellSize.x * u_glyphCount), 0.0);
  vec2 ddy = vec2(0.0, 1.0 / u_cellSize.y);
  float glyph = textureGrad(u_atlas, atlasUV, ddx, ddy).a;

  // 7. Paint: dim glyphs on the dark side, full color on the lit side.
  vec3 color = mix(u_bgColor, u_color, glyph * (0.35 + 0.65 * brightness));
  fragColor = vec4(color, 1.0);
}
