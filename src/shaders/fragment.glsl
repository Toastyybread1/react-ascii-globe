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
uniform float u_time;         // seconds since start (for the city twinkle)

uniform sampler2D u_earth;    // equirectangular Earth map
uniform bool u_hasEarth;      // false until the image has loaded
uniform float u_earthLod;     // which mipmap level of the Earth map to read

uniform sampler2D u_lights;   // equirectangular night-lights map (same layout as u_earth)
uniform bool u_hasLights;
uniform float u_cityGlow;     // 0 = city lights off, 1 = on
uniform vec3 u_cityColor;     // color of glowing cities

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

// Point on the sphere (Earth's own frame) -> latitude/longitude -> map texture coordinate.
vec2 sphereToUV(vec3 p) {
  float lon = atan(p.x, p.z);              // -PI..PI, east positive
  float lat = asin(clamp(p.y, -1.0, 1.0)); // -PI/2..PI/2, north positive
  return vec2(0.5 + lon / (2.0 * PI), 0.5 - lat / PI);
}

// How bright the Earth's surface is at point p, with map coordinate uv.
float surfaceBrightness(vec3 p, vec2 uv) {
  if (u_hasEarth) {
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
  vec2 uv = sphereToUV(p);
  float surface = surfaceBrightness(p, uv);

  // 5. Diffuse (Lambert) lighting from the upper left. Light is fixed in view
  //    space, so the shadow stays put while the Earth turns underneath it.
  vec3 lightDir = normalize(vec3(-0.8, 0.3, 0.5));
  float diffuse = max(dot(n, lightDir), 0.0);
  // Ambient light (0.3) keeps the night side from going fully black: land there still
  // gets dim characters. The 0.08 floor gives even dark ocean at least the faintest
  // character, so the whole sphere reads as a darker shade instead of empty space.
  float brightness = clamp(max(surface * (0.3 + 0.7 * diffuse), 0.08), 0.0, 1.0);

  // 5b. City lights: only on the night side, fading in across the dusk line.
  float city = 0.0; // how strongly this cell's character glows
  float halo = 0.0; // soft light spilling into the background around cities
  if (u_hasLights && u_cityGlow > 0.0) {
    float night = 1.0 - smoothstep(0.0, 0.3, diffuse);
    // The map's dark-blue base has red ~0.05 and city lights are yellow-white, so the
    // red channel isolates the cities.
    // Sharp sample: one mip level FINER than the cell, so small cities aren't averaged away.
    float sharp = textureLod(u_lights, uv, max(u_earthLod - 1.0, 0.0)).r;
    // Blurry sample: the average light of the surrounding area (2 levels coarser = 4×4 patch).
    float area = textureLod(u_lights, uv, u_earthLod + 2.0).r;
    // Peak detection: a cell only lights up if it's brighter than its neighbourhood.
    // Inside a dense region (Europe, US east coast), "sharp" and "area" are both high, so
    // most cells cancel out and only the true hot spots survive. That leaves gaps
    // between cities instead of one solid blob.
    float core = smoothstep(0.05, 0.20, sharp - area * 0.6);
    // A faint glow behind the brightest spots only (not the whole region).
    halo = core * smoothstep(0.06, 0.18, area);
    // Each cell twinkles on its own phase (hash gives it a stable random offset).
    float twinkle = 0.85 + 0.15 * sin(u_time * 3.0 + hash(vec3(cell, 0.0)) * 6.2832);
    city = core * twinkle * night * u_cityGlow;
    halo *= night * u_cityGlow;
  }
  float level = max(brightness, city); // a city can be brighter than the dark ground under it

  // 6. Brightness -> glyph index -> coordinate inside the atlas.
  float idx = floor(level * (u_glyphCount - 1.0) + 0.5);
  vec2 atlasUV = vec2((idx + local.x) / u_glyphCount, 1.0 - local.y);
  // Explicit derivatives: how fast atlasUV changes per screen pixel. Without them the GPU
  // sees the jump between neighbouring tiles at cell edges and picks a blurry mip level.
  vec2 ddx = vec2(1.0 / (u_cellSize.x * u_glyphCount), 0.0);
  vec2 ddy = vec2(0.0, 1.0 / u_cellSize.y);
  float glyph = textureGrad(u_atlas, atlasUV, ddx, ddy).a;

  // 7. Paint: dim glyphs on the dark side, full color on the lit side.
  //    City cells take the city color; the halo tints the background behind them.
  vec3 ink = mix(u_color, u_cityColor, clamp(city * 1.5, 0.0, 1.0));
  vec3 background = u_bgColor + u_cityColor * halo * 0.12;
  vec3 color = mix(background, ink, glyph * (0.35 + 0.65 * level));
  fragColor = vec4(min(color, 1.0), 1.0);
}
