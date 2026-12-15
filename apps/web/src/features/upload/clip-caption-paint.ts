export type CaptionLook = 'classic' | 'gold' | 'top';

export function drawCaption(ctx: CanvasRenderingContext2D, width: number, height: number, text: string, look: CaptionLook = 'classic'): void {
  if (!text) return;
  const size = Math.max(8, Math.min(width * .06, height * .06));
  const lineHeight = size * 1.25, pad = size * .47;
  ctx.save();
  ctx.font = '700 ' + size + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines: string[] = [];
  const max = width * .82;
  let line = '';
  for (const word of text.split(' ')) {
    const joined = line ? line + ' ' + word : word;
    if (ctx.measureText(joined).width <= max) { line = joined; continue; }
    if (line) lines.push(line);
    line = '';
    for (const char of word) {
      if (line && ctx.measureText(line + char).width > max) { lines.push(line); line = ''; }
      line += char;
    }
  }
  if (line) lines.push(line);
  const anchor = look === 'top' ? height * .20 + (lines.length - 1) * lineHeight : height * .80;
  lines.forEach((line, i) => {
    const y = anchor - (lines.length - 1 - i) * lineHeight;
    const row = ctx.measureText(line).width + 2 * pad;
    ctx.fillStyle = look === 'gold' ? '#101913' : 'rgba(0,0,0,.86)';
    ctx.fillRect((width - row) / 2, y - lineHeight * .48, row, lineHeight * .96);
    if (look === 'gold') {
      ctx.fillStyle = '#ffc76d';
      ctx.fillRect((width - row) / 2, y + lineHeight * .45, row, Math.max(1,width * .004));
    }
    ctx.fillStyle = look === 'gold' ? '#ffdb91' : '#fff';
    ctx.fillText(line, width / 2, y);
  });
  ctx.restore();
}
