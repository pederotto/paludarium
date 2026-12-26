// How much of the light a pane of glass throws back, by the angle it is met at (Fresnel's equations, unpolarised light, both faces and
// every bounce between them, no absorption). render/glassmirror.js has the same sum in the shader. No three.js here (tests).
export const GLASS_N = 1.52;                     // soda-lime float glass
export function paneReflectance(cosI, n = GLASS_N) {
  const c = Math.min(1, Math.max(0.001, cosI)), ct = Math.sqrt(1 - (1 - c * c) / (n * n));
  const both = (r) => (2 * r) / (1 + r);
  return (both(((c - n * ct) / (c + n * ct)) ** 2) + both(((ct - n * c) / (ct + n * c)) ** 2)) / 2;
}
