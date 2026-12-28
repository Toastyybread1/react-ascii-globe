#version 300 es

// Fragment shaders must say how precise floats are. highp = 32-bit.
precision highp float;

// Our own output variable: the colour of this pixel (r, g, b, a), each 0..1.
out vec4 fragColor;

void main() {
  fragColor = vec4(1.0, 0.2, 0.6, 1.0); // hot pink, so you know the shader ran
}
