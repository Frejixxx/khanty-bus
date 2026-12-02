import { useEffect, useState } from 'react';

/**
 * Generates an optical convex-bevel displacement map as a Data URL.
 * Red channel = X displacement (128 = neutral), Green channel = Y displacement (128 = neutral).
 * Center stays optically flat so text stays crisp, while edges refract like curved liquid glass.
 */
function buildBevelDisplacementMap(width: number, height: number, bezelPx: number): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dl = x;
      const dr = width - 1 - x;
      const dt = y;
      const db = height - 1 - y;

      let nx = 0;
      let ny = 0;

      if (dl < bezelPx) {
        const t = 1 - dl / bezelPx;
        nx -= Math.pow(t, 1.65);
      }
      if (dr < bezelPx) {
        const t = 1 - dr / bezelPx;
        nx += Math.pow(t, 1.65);
      }
      if (dt < bezelPx) {
        const t = 1 - dt / bezelPx;
        ny -= Math.pow(t, 1.65);
      }
      if (db < bezelPx) {
        const t = 1 - db / bezelPx;
        ny += Math.pow(t, 1.65);
      }

      const r = Math.max(0, Math.min(255, Math.round(128 + Math.max(-1, Math.min(1, nx)) * 120)));
      const g = Math.max(0, Math.min(255, Math.round(128 + Math.max(-1, Math.min(1, ny)) * 120)));

      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Mounts hidden SVG optical refraction filters (#ios-liquid-pill and #ios-liquid-card)
 * so Chromium/Android WebView bends edge light like genuine iOS 26 Liquid Glass.
 */
export function LiquidGlassDefs() {
  const [pillMap, setPillMap] = useState<string>('');
  const [cardMap, setCardMap] = useState<string>('');

  useEffect(() => {
    setPillMap(buildBevelDisplacementMap(240, 64, 18));
    setCardMap(buildBevelDisplacementMap(240, 160, 22));
  }, []);

  if (!pillMap || !cardMap) return null;

  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      style={{ position: 'fixed', width: 0, height: 0, pointerEvents: 'none', overflow: 'hidden' }}
    >
      <defs>
        <filter id="ios-liquid-pill" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="blurred" />
          <feImage href={pillMap} x="0%" y="0%" width="100%" height="100%" preserveAspectRatio="none" result="dispMap" />
          <feDisplacementMap
            in="blurred"
            in2="dispMap"
            scale="22"
            xChannelSelector="R"
            yChannelSelector="G"
            result="refracted"
          />
          <feColorMatrix in="refracted" type="saturate" values="1.85" result="vivid" />
        </filter>

        <filter id="ios-liquid-card" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="14" result="blurred" />
          <feImage href={cardMap} x="0%" y="0%" width="100%" height="100%" preserveAspectRatio="none" result="dispMap" />
          <feDisplacementMap
            in="blurred"
            in2="dispMap"
            scale="12"
            xChannelSelector="R"
            yChannelSelector="G"
            result="refracted"
          />
          <feColorMatrix in="refracted" type="saturate" values="1.65" result="vivid" />
        </filter>
      </defs>
    </svg>
  );
}

/**
 * Luminous midnight-aurora ambient backdrop underneath the glass panels.
 */
export function AmbientBackdrop() {
  return (
    <div className="ambient-backdrop" aria-hidden="true">
      <div className="ambient-orb ambient-orb-1" />
      <div className="ambient-orb ambient-orb-2" />
      <div className="ambient-orb ambient-orb-3" />
      <div className="ambient-orb ambient-orb-4" />
    </div>
  );
}
