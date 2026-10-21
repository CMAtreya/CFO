uniform float uTime;
uniform vec3 uPointerWorld;
uniform float uDeflectionRadius;
uniform float uDeflectionStrength;

attribute vec3 aRandom;
attribute float aScale;

varying vec3 vColor;
varying float vAlpha;

// Simplex-style 3D pseudo noise for smooth fluid curl drift
vec3 curlNoise(vec3 p) {
  float n1 = sin(p.y * 1.5 + uTime * 0.4) * cos(p.z * 1.2 + uTime * 0.3);
  float n2 = sin(p.z * 1.5 + uTime * 0.4) * cos(p.x * 1.2 + uTime * 0.3);
  float n3 = sin(p.x * 1.5 + uTime * 0.4) * cos(p.y * 1.2 + uTime * 0.3);
  return vec3(n1, n2, n3) * 0.35;
}

void main() {
  vec3 pos = position;

  // Gentle upward float loop with periodic respawn
  float verticalSpeed = 0.45 + aRandom.y * 0.35;
  pos.y += mod(uTime * verticalSpeed + aRandom.x * 20.0, 16.0) - 8.0;

  // Curl noise drift
  vec3 drift = curlNoise(pos * 0.3 + aRandom);
  pos += drift;

  // Repulsion from pointer in world space (magnetic deflection)
  vec3 toPointer = pos - uPointerWorld;
  float dist = length(toPointer);
  if (dist < uDeflectionRadius && dist > 0.001) {
    float factor = 1.0 - (dist / uDeflectionRadius);
    pos += normalize(toPointer) * (factor * factor * uDeflectionStrength);
  }

  // Camera projection
  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // Size attenuation with perspective
  gl_PointSize = (aScale * 35.0) / -mvPosition.z;

  // Color blending: Obsidian emerald core with luminous mint tips
  vec3 emeraldDark = vec3(0.0, 0.4, 0.28);
  vec3 mintLuminous = vec3(0.2, 0.85, 0.58);
  vColor = mix(emeraldDark, mintLuminous, aRandom.z);

  // Soft edge fading based on vertical bounds
  float edgeFade = smoothstep(-7.5, -4.0, pos.y) * (1.0 - smoothstep(4.0, 7.5, pos.y));
  vAlpha = (0.35 + aRandom.x * 0.45) * edgeFade;
}
