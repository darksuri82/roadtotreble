/** v15.5 the line through a one-touch move: dots from pass to pass on the grass, a mark where each was struck. */
export function drawComboPath(
  ctx: CanvasRenderingContext2D,
  pitchToScreen: (x: number, y: number) => { x: number; y: number },
  path: { pts: readonly { x: number; y: number }[]; alpha: number },
  color: string,
  pixelScale: number,
): void {
  const pts = path.pts.map((p) => pitchToScreen(p.x, p.y));
  const dot = Math.max(2, Math.round(2 * pixelScale));
  const step = Math.max(6, 5.4 * pixelScale);
  ctx.save();
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    // the older the leg, the fainter
    ctx.globalAlpha = path.alpha * (0.4 + 0.55 * (i / (pts.length - 1)));
    for (let s = step; s < len - step * 0.5; s += step) {
      const x = Math.round(a.x + (b.x - a.x) * (s / len));
      const y = Math.round(a.y + (b.y - a.y) * (s / len));
      ctx.fillStyle = 'rgba(6, 40, 22, 0.55)';
      ctx.fillRect(x, y + dot, dot, 1);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x, y, dot, dot);
    }
  }
  const r = Math.max(4, Math.round(3.4 * pixelScale));
  ctx.globalAlpha = path.alpha * 0.85;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const x = Math.round(pts[i].x);
    const y = Math.round(pts[i].y);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x - r, y - Math.ceil(r / 2), r * 2, r);
    ctx.fillStyle = color;
    ctx.fillRect(x - r + dot, y - Math.ceil(r / 2) + 1, Math.max(1, r * 2 - dot * 2), Math.max(1, r - 2));
  }
  ctx.restore();
}
