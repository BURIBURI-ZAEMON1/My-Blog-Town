type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const tint = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => mix(v, b[i], t)) as RGB;
export const daylightStep = (a: number, b: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Keep day-mode solar angle within luminous sculptural daylight hours [9.2..15.8]. */
function curatedDayHour(rawHour: number) {
  const h = ((rawHour % 24) + 24) % 24;
  if (h >= 9 && h <= 16) return 9.2 + ((h - 9) / 7) * 6.6;
  const t = (((h - 16) + 24) % 24) / 17;
  return mix(15.8, 9.2, 0.5 - 0.5 * Math.cos(t * Math.PI));
}

/** Curated cinematic lighting that always respects the active day/night theme. */
export function getTownDaylight(date: Date, forceNight: boolean, wet: boolean) {
  const rawHour = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  const cloud = Number(wet);
  if (forceNight) {
    const direction: RGB = [-0.44, -0.68, 0.48];
    return {
      hour: 22,
      elevation: -0.5,
      night: 1,
      cloud,
      direction,
      sunColor: wet ? rgb('#7c9ed4') : rgb('#86ace8'),
      skyColor: wet ? rgb('#39517a') : rgb('#334d7a'),
      groundColor: rgb('#1b263d'),
      sun: wet ? 0.72 : 0.92,
      sky: wet ? 0.68 : 0.62,
      rimDirection: [-direction[0], -0.50, -direction[2]] as RGB,
      rimColor: rgb('#5b7ec2'),
      rimIntensity: 0.28,
      shadowDarkness: wet ? 0.48 : 0.34,
      exposure: wet ? 0.95 : 0.98,
      glowIntensity: 0.52,
    };
  }

  const hour = curatedDayHour(rawHour);
  const angle = ((hour - 12) * Math.PI) / 12;
  const elevation = Math.cos(angle) * Math.sin(Math.PI / 3);
  const high = daylightStep(0.42, 0.86, elevation);
  const direction: RGB = [Math.sin(angle) * 0.82 + 0.24, -Math.max(0.48, elevation), 0.46 * Math.cos(angle)];
  const clearSunColor = tint(rgb('#ffe0b3'), rgb('#fff6e8'), high);
  const wetSunColor = tint(rgb('#ede4d4'), rgb('#f6f0e4'), high);
  const clearSkyColor = tint(rgb('#cfe2f8'), rgb('#e6f1fc'), high);

  return {
    hour,
    elevation,
    night: 0,
    cloud,
    direction,
    sunColor: wet ? wetSunColor : clearSunColor,
    skyColor: wet ? rgb('#d5e1ee') : clearSkyColor,
    groundColor: wet ? rgb('#6f747b') : rgb('#7e7869'),
    sun: wet ? 1.35 : mix(2.35, 3.25, high),
    sky: wet ? 0.95 : 0.78,
    rimDirection: [-direction[0], -0.52, -direction[2]] as RGB,
    rimColor: wet ? rgb('#c2daf8') : rgb('#bad8ff'),
    rimIntensity: wet ? 0.44 : 0.48,
    shadowDarkness: wet ? 0.42 : 0.18,
    exposure: wet ? 1.07 : 1.12,
    glowIntensity: 0.22,
  };
}

export type TownDaylight = ReturnType<typeof getTownDaylight>;

export function blendTownDaylight(from: TownDaylight, to: TownDaylight, amount: number): TownDaylight {
  if (amount >= 1) return to;
  return {
    hour: to.hour,
    elevation: mix(from.elevation, to.elevation, amount),
    night: mix(from.night, to.night, amount),
    cloud: mix(from.cloud, to.cloud, amount),
    direction: tint(from.direction, to.direction, amount),
    sunColor: tint(from.sunColor, to.sunColor, amount),
    skyColor: tint(from.skyColor, to.skyColor, amount),
    groundColor: tint(from.groundColor, to.groundColor, amount),
    sun: mix(from.sun, to.sun, amount),
    sky: mix(from.sky, to.sky, amount),
    rimDirection: tint(from.rimDirection, to.rimDirection, amount),
    rimColor: tint(from.rimColor, to.rimColor, amount),
    rimIntensity: mix(from.rimIntensity, to.rimIntensity, amount),
    shadowDarkness: mix(from.shadowDarkness, to.shadowDarkness, amount),
    exposure: mix(from.exposure, to.exposure, amount),
    glowIntensity: mix(from.glowIntensity, to.glowIntensity, amount),
  };
}
