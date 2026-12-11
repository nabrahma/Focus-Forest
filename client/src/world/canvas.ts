/** Palette buffers → canvases. Kept apart from the renderer so small UI bits don't pull it in. */
import { type Buf, PAL_DAY, PAL_NIGHT } from './art';

type Pal = readonly string[];

function rgba(pal: Pal) {
  return pal.map(h => {
    const v = h.replace('#', '');
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16), v.length > 6 ? parseInt(v.slice(6, 8), 16) : 255];
  });
}
const RGBA_DAY = rgba(PAL_DAY);
const RGBA_NIGHT = rgba(PAL_NIGHT);

/** Render a palette buffer to a canvas (cached by the caller). */
export function bufToCanvas(b: Buf, night = false): HTMLCanvasElement {
  const pal = night ? RGBA_NIGHT : RGBA_DAY;
  const cv = document.createElement('canvas');
  cv.width = b.w;
  cv.height = b.h;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(b.w, b.h);
  for (let i = 0; i < b.px.length; i++) {
    const c = b.px[i];
    if (!c) continue;
    const p = pal[c];
    img.data[i * 4] = p[0];
    img.data[i * 4 + 1] = p[1];
    img.data[i * 4 + 2] = p[2];
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}
