export interface ExtractedArtworkPalette {
  dominantColor: string;
  secondaryColor: string;
}

const SAMPLE_SIZE = 24;
const MAX_CACHE_SIZE = 24;
const paletteCache = new Map<string, ExtractedArtworkPalette>();

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = clampByte(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, tIn: number) => {
    let t = tIn;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    clampByte(hue2rgb(p, q, h + 1 / 3) * 255),
    clampByte(hue2rgb(p, q, h) * 255),
    clampByte(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

/**
 * Pure RGBA pixel analyzer — buckets pixels into 12 hue slices, prefers vibrant mid-tone
 * pixels for the Car Thing radial backdrop, and computes a darker secondary companion tone.
 */
export function computePaletteFromRgba(
  rgba: Uint8ClampedArray | number[],
  fallbackPrimary = '#1E3A5F',
  fallbackSecondary = '#0B0F17'
): ExtractedArtworkPalette {
  const buckets = Array.from({ length: 12 }, () => ({
    r: 0,
    g: 0,
    b: 0,
    weight: 0,
  }));

  let totalR = 0;
  let totalG = 0;
  let totalB = 0;
  let totalCount = 0;

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const a = rgba[i + 3];
    if (a < 180) continue;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];

    totalR += r;
    totalG += g;
    totalB += b;
    totalCount += 1;

    const [h, s, l] = rgbToHsl(r, g, b);
    // Filter out near-black and near-white extremes when picking the vibrant accent bucket
    if (l < 0.1 || l > 0.9 || s < 0.14) continue;
    const bucketIdx = Math.min(11, Math.floor(h * 12));
    const lumBalance = 1 - Math.abs(l - 0.48) * 1.4;
    const w = (0.3 + s * 2.2) * Math.max(0.2, lumBalance);
    const bucket = buckets[bucketIdx];
    bucket.r += r * w;
    bucket.g += g * w;
    bucket.b += b * w;
    bucket.weight += w;
  }

  if (totalCount === 0) {
    return { dominantColor: fallbackPrimary, secondaryColor: fallbackSecondary };
  }

  let best = buckets[0];
  for (const b of buckets) {
    if (b.weight > best.weight) best = b;
  }

  let domR: number;
  let domG: number;
  let domB: number;

  if (best.weight > 0.5) {
    domR = best.r / best.weight;
    domG = best.g / best.weight;
    domB = best.b / best.weight;
  } else {
    // Monochrome / desaturated cover art: use average luminance softly tinted
    domR = totalR / totalCount;
    domG = totalG / totalCount;
    domB = totalB / totalCount;
  }

  // Clamp lightness into automotive-readable range (prevents harsh glaring white or dead black)
  const [dh, ds, dl] = rgbToHsl(domR, domG, domB);
  const tunedL = Math.max(0.22, Math.min(0.46, dl));
  const tunedS = Math.min(0.82, ds * 1.08);
  const [pr, pg, pb] = hslToRgb(dh, tunedS, tunedL);

  // Harmonious deeper secondary color for radial gradient edge
  const [sr, sg, sb] = hslToRgb((dh + 0.06) % 1, Math.min(0.65, tunedS * 0.78), Math.max(0.08, tunedL * 0.36));

  return {
    dominantColor: rgbToHex(pr, pg, pb),
    secondaryColor: rgbToHex(sr, sg, sb),
  };
}

function artworkCacheKey(src: string): string {
  return `${src.length}:${src.slice(0, 48)}:${src.slice(-32)}`;
}

/**
 * Extracts dominant + secondary colors from a Base64 data URL (or image URL)
 * using a tiny 24x24 offscreen canvas (<1 ms on Car Thing ARM64 Chromium).
 */
export async function extractArtworkColors(
  src: string,
  fallbackPrimary = '#1E3A5F',
  fallbackSecondary = '#0B0F17'
): Promise<ExtractedArtworkPalette> {
  if (!src || typeof document === 'undefined' || typeof Image === 'undefined') {
    return { dominantColor: fallbackPrimary, secondaryColor: fallbackSecondary };
  }

  const key = artworkCacheKey(src);
  const cached = paletteCache.get(key);
  if (cached) return cached;

  return new Promise<ExtractedArtworkPalette>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = SAMPLE_SIZE;
        canvas.height = SAMPLE_SIZE;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve({ dominantColor: fallbackPrimary, secondaryColor: fallbackSecondary });
          return;
        }
        ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        const data = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;
        const result = computePaletteFromRgba(data, fallbackPrimary, fallbackSecondary);
        if (paletteCache.size >= MAX_CACHE_SIZE) {
          const oldest = paletteCache.keys().next().value;
          if (oldest) paletteCache.delete(oldest);
        }
        paletteCache.set(key, result);
        resolve(result);
      } catch {
        resolve({ dominantColor: fallbackPrimary, secondaryColor: fallbackSecondary });
      }
    };

    img.onerror = () => {
      resolve({ dominantColor: fallbackPrimary, secondaryColor: fallbackSecondary });
    };

    img.src = src;
  });
}
