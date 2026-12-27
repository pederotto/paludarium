// Lights of a tank that is gone are freed a second later (N20c; why: engine/stage.js). In a file of its own, so that it can be tested without a browser.
export function disposeLightsLater(lights, ms = 1000, later = setTimeout) {
  if (lights.length) later(() => { for (const l of lights) l.dispose?.(); }, ms);
  return lights.length;
}
