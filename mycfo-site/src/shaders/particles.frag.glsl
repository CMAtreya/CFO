varying vec3 vColor;
varying float vAlpha;

void main() {
  // Distance from point center (0.0 to 1.0)
  vec2 coord = gl_PointCoord - vec2(0.5);
  float dist = length(coord) * 2.0;

  if (dist > 1.0) {
    discard;
  }

  // Soft luminous gaussian falloff
  float intensity = exp(-dist * dist * 3.5);
  float alpha = vAlpha * intensity;

  // Luminous mint core for selective bloom
  vec3 finalColor = vColor;
  if (dist < 0.25) {
    finalColor += vec3(0.4, 0.9, 0.6) * (1.0 - dist * 4.0);
  }

  gl_FragColor = vec4(finalColor, alpha);
}
