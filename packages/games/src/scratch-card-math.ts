/** Downsample RGBA alpha so we do not walk every pixel (SPEC G2). */
export function clearedPercent(data: Uint8ClampedArray, pixelStep: number): number {
  const stride = Math.max(1, Math.round(pixelStep)) * 4;
  let seen = 0;
  let clear = 0;
  for (let i = 3; i < data.length; i += stride) {
    seen += 1;
    if ((data[i] ?? 0) < 16) clear += 1;
  }
  return seen ? (100 * clear) / seen : 0;
}
