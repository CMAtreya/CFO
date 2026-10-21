uniform float uTime;
uniform vec3 uColorGrid;
uniform vec3 uColorTrace;
uniform float uDeflectionProgress;

varying vec2 vUv;
varying vec3 vWorldPosition;

void main() {
  vec2 uv = vUv * 16.0; // Silicon block grid frequency
  vec2 grid = abs(fract(uv - 0.5) - 0.5) / fwidth(uv);
  float line = min(grid.x, grid.y);
  float c = 1.0 - min(line, 1.0);

  // High-tech circuit traces pulsing across the silicon wafer
  float tracePulse = sin(vUv.x * 25.0 + uTime * 2.0) * cos(vUv.y * 25.0 + uTime * 1.5);
  tracePulse = smoothstep(0.7, 0.95, tracePulse);

  // Base metallic silicon slab color
  vec3 baseColor = vec3(0.04, 0.08, 0.07);
  vec3 gridColor = mix(baseColor, uColorGrid, c * 0.45);
  vec3 finalColor = mix(gridColor, uColorTrace, tracePulse);

  // Spherical boundary deflection ripple
  float centerDist = length(vUv - vec2(0.5));
  float ripple = sin(centerDist * 40.0 - uTime * 3.0) * 0.5 + 0.5;
  float ring = smoothstep(0.42, 0.45, centerDist) * (1.0 - smoothstep(0.45, 0.48, centerDist));
  finalColor += uColorTrace * ring * ripple * 1.5;

  gl_FragColor = vec4(finalColor, 0.92);
}
