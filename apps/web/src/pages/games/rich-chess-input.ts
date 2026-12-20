/** One pointer owns a drag. Tap, keyboard activation, and the chess rules stay independent. */
export function bindChessBoardInput(
  board: HTMLElement,
  canLift: (from: number) => boolean,
  drop: (from: number, to: number) => void,
  pick: (square: number) => void,
  cancelSelection: () => void,
) {
  type Drag = { id: number; from: number; x: number; y: number; cell: HTMLButtonElement; touch: boolean; moved: boolean; ghost?: HTMLElement };
  let drag: Drag | undefined;
  let swallowClick = false;
  let hover: HTMLButtonElement | undefined;
  const cellAt = (node: EventTarget | null) => {
    const cell = node instanceof Element ? node.closest<HTMLButtonElement>('.rc-square[data-i]') : null;
    return cell && board.contains(cell) ? cell : undefined;
  };
  const hoverAt = (next?: HTMLButtonElement) => {
    if (hover === next) return;
    hover?.classList.remove('rc-drop-hover');
    hover = next;
    hover?.classList.add('rc-drop-hover');
  };
  function clear() {
    if (!drag) return;
    const current = drag;
    drag = undefined;
    current.ghost?.remove();
    current.cell.classList.remove('rc-drag-source');
    hoverAt();
    if (board.hasPointerCapture(current.id)) board.releasePointerCapture(current.id);
  }
  board.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    swallowClick = false;
    const cell = cellAt(event.target);
    if (!cell || (event.pointerType !== 'touch' && !canLift(Number(cell.dataset.i)))) return;
    drag = { id: event.pointerId, from: Number(cell.dataset.i), x: event.clientX, y: event.clientY, cell, touch:event.pointerType==='touch', moved:false };
  });
  board.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 8) return;
      drag.moved=true;
      if(!canLift(drag.from))return;
      const piece = drag.cell.querySelector('.rc-piece');
      if (!piece) return clear();
      const ghost = document.createElement('div');
      ghost.className = 'rc-drag-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      ghost.style.setProperty('--rc-ghost-size', drag.cell.getBoundingClientRect().width + 'px');
      ghost.append(piece.cloneNode(true));
      // The floating piece is a single own instance, with private SVG paint ids.
      ghost.querySelectorAll('[id]').forEach(el => {
        const id = el.id;
        ghost.querySelectorAll('*').forEach(child => {
          for (const attr of [...child.attributes]) {
            if (attr.value === 'url(#'+id+')') child.setAttribute(attr.name,'url(#drag-'+id+')');
          }
        });
        el.id='drag-'+id;
      });
      const floating=ghost.firstElementChild as HTMLElement;
      const art=getComputedStyle(piece);
      if(art.backgroundImage!=='none'){
        floating.style.background=art.background;
        floating.querySelector('svg')?.remove();
      }
      document.body.append(ghost);
      drag.ghost = ghost;
      drag.cell.classList.add('rc-drag-source');
      board.setPointerCapture(event.pointerId);
    }
    drag.ghost.style.translate = event.clientX + 'px ' + event.clientY + 'px';
    hoverAt(cellAt(document.elementFromPoint(event.clientX, event.clientY)));
  });
  board.addEventListener('pointerup', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const { from, ghost, touch, moved, cell } = drag;
    const target = cellAt(document.elementFromPoint(event.clientX,event.clientY));
    clear();
    if (ghost || touch) swallowClick = true;
    if (ghost && target) drop(from, Number(target.dataset.i));
    else if (touch && !moved && target===cell) pick(from);
  });
  const cancel = (event: PointerEvent) => {
    if (drag?.id !== event.pointerId) return;
    const lifted=!!drag.ghost;clear();
    if(lifted)cancelSelection();
  };
  board.addEventListener('pointercancel', cancel);
  board.addEventListener('lostpointercapture', event => {
    // Touch starts with implicit capture on the square; transferring it to the board is not a cancel.
    if (event.target === board) cancel(event);
  });
  board.addEventListener('pointerleave', event => { if (!drag?.ghost) cancel(event); });
  board.addEventListener('click', event => {
    if (swallowClick && event.detail > 0) { swallowClick = false; return; }
    const cell = cellAt(event.target);
    if (cell) pick(Number(cell.dataset.i));
  });
  board.addEventListener('keydown', event => {
    const cell = cellAt(event.target);
    if (!cell) return;
    if (event.key === 'Escape') { event.preventDefault(); clear(); cancelSelection(); return; }
    const keys: Record<string, [number,number]> = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
    const delta = keys[event.key];
    if (!delta || !Object.hasOwn(keys,event.key)) return;
    event.preventDefault();
    const cells=Array.from(board.querySelectorAll<HTMLButtonElement>('.rc-square'));
    const i=cells.indexOf(cell), x=i%8+delta[0], y=Math.floor(i/8)+delta[1];
    if (x>=0 && x<8 && y>=0 && y<8) cells[y*8+x]?.focus();
  });
  const blur=()=>clear();
  window.addEventListener('blur', blur);
  window.addEventListener('pagehide', () => {clear();window.removeEventListener('blur',blur);},{once:true});
  return clear;
}
