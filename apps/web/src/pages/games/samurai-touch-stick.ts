type Intent = 'move' | 'jump' | 'crouch';
export const neutralTouchStick = { x: 0, down: false, jump: false, intent: 'move' as Intent };

export function readTouchStick(dx: number, dy: number, size: number, prior: Intent = 'move', diagonals = true) {
  if (![dx, dy, size].every(Number.isFinite) || size <= 0) return neutralTouchStick;
  const x = dx / size;
  const y = dy / size;
  // Require a clear vertical gesture. Hysteresis avoids repeated jumps when a thumb jitters.
  const intent: Intent = prior === 'jump' && y < -.10 ? 'jump'
    : prior === 'crouch' && y > .10 && y >= Math.abs(x) * .85 ? 'crouch'
    : y <= -.23 && -y > Math.abs(x) * (diagonals ? .86 : 1.15) ? 'jump'
    : y >= .20 && y > Math.abs(x) * 1.15 ? 'crouch' : 'move';
  const axis = Math.sign(x) * Math.min(1, Math.max(0, (Math.abs(x) - .066) / .254));
  return { x: intent === 'crouch' ? 0 : axis, down: intent === 'crouch', jump: intent === 'jump' && prior !== 'jump', intent };
}
