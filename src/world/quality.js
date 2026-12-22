// Device tiers. Chosen once at start-up; only the pixel ratio changes after that.
export const TIERS = {
  high: { name: 'high', dpr: 1.75, samples: 4, shadow: 2048, mirror: 0.5, mirrorEvery: 1, ocean: [200, 224], oct: 22, bloom: 6, aniso: 8, low: false, towers: 170, lights: 2600, lights_: 6, rain: 3200, ao: true, dof: true },
  medium: { name: 'medium', dpr: 1.5, samples: 2, shadow: 1024, mirror: 0.28, mirrorEvery: 2, ocean: [120, 128], oct: 14, bloom: 5, aniso: 4, low: true, towers: 90, lights: 1200, lights_: 3, rain: 1000, ao: false, dof: true },
  low: { name: 'low', dpr: 1.15, samples: 0, shadow: 0, mirror: 0, mirrorEvery: 1, ocean: [90, 96], oct: 10, bloom: 4, aniso: 2, low: true, towers: 60, lights: 700, lights_: 2, rain: 400, ao: false, dof: false },
};
