uniform float uTime;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uProgress;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewPosition;

void main() {
  // Fresnel edge glow
  vec3 normal = normalize(vNormal);
  vec3 viewDir = normalize(vViewPosition);
  float fresnel = pow(1.0 - abs(dot(normal, viewDir)), 2.5);

  // Gradient along ribbon length
  vec3 baseColor = mix(uColorA, uColorB, vUv.x);

  // Subtle wave shimmer along the ribbon
  float shimmer = sin(vUv.x * 20.0 - uTime * 2.5) * 0.5 + 0.5;
  vec3 finalColor = baseColor + vec3(0.1, 0.4, 0.25) * shimmer * fresnel;
  finalColor += vec3(0.2, 0.8, 0.5) * fresnel * 0.8;

  gl_FragColor = vec4(finalColor, 0.85);
}
