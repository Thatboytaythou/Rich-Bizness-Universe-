export type ClipRange = { start: number; end: number };

const maxSeconds = 60;
const minimum = 0.5;
const stamp = (t: number) => { const tenths = Math.round(t * 10); return Math.floor(tenths / 600) + ':' + ((tenths % 600) / 10).toFixed(1).padStart(4, '0'); };

export function mountClipEditor(
  panel: HTMLElement, video: HTMLVideoElement, file: File, original: File | null,
  onBlock: (value: boolean) => void,
  onReplace: (file: File, original: File | null) => boolean,
): () => void {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let job: AbortController | null = null, frame = 0;
  let segments: ClipRange[] | null = null, active = 0, cursor = 0;
  let previewRanges: ClipRange[] = [], previewIndex = 0;
  const history: { segments: ClipRange[] | null; active: number; cursor: number }[] = [];
  const ranges = () => segments ?? [{ start, end }];
  const durationKept = () => ranges().reduce((total, part) => total + part.end - part.start, 0);
  const stopPreview = () => { cancelAnimationFrame(frame); previewRanges = []; video.pause(); };
  const remember = () => { history.push({ segments, active, cursor }); };
  let duration = 0, start = 0, end = 0, busy = false;
  panel.hidden = false;
  panel.innerHTML = `<h3>Edit video</h3><p>Trim the ends or split and delete a section. Editing stays on this device.</p>
    <p id="trimRange"></p>
    <label><span>Start</span><input id="trimStart" type="range" min="0" max="0" step="0.1" value="0" disabled></label>
    <label><span>End</span><input id="trimEnd" type="range" min="0" max="0" step="0.1" value="0" disabled></label>
    <section class="clip-timeline" aria-label="Split and delete timeline">
      <label><span>Playhead</span><input id="clipCursor" type="range" min="0" max="0" step="0.1" value="0" disabled></label>
      <p id="clipCursorTime"></p>
      <div id="clipParts" class="clip-actions" aria-label="Kept segments"></div>
      <div class="clip-actions">
        <button id="clipSplit" type="button" disabled>Split here</button>
        <button id="clipDelete" type="button" disabled>Delete selected</button>
        <button id="clipUndo" type="button" disabled>Undo</button>
      </div>
    </section>
    <div class="clip-actions">
      <button id="trimPreview" type="button" disabled>Preview selection</button>
      <button id="trimApply" type="button" disabled>Apply trim</button>
      <button id="trimReset" type="button" hidden>Reset selection</button>
      <button id="trimCancel" type="button" hidden>Cancel export</button>
      ${original ? '<button id="trimOriginal" type="button">Restore original</button>' : ''}
    </div>
    <p id="trimStatus" role="status">Reading video…</p>
    <small>Powered by Mediabunny. <a href="https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz" target="_blank" rel="noopener noreferrer">Source and MPL 2.0 license</a></small>`;
  const q = <T extends HTMLElement>(id: string) => panel.querySelector<T>('#' + id)!;
  const from = q<HTMLInputElement>('trimStart'), to = q<HTMLInputElement>('trimEnd');
  const apply = q<HTMLButtonElement>('trimApply'), preview = q<HTMLButtonElement>('trimPreview');
  const reset = q<HTMLButtonElement>('trimReset'), cancel = q<HTMLButtonElement>('trimCancel'), restore = q<HTMLButtonElement>('trimOriginal');
  const status = q('trimStatus'), range = q('trimRange');
  const playhead = q<HTMLInputElement>('clipCursor'), parts = q('clipParts');
  const split = q<HTMLButtonElement>('clipSplit'), remove = q<HTMLButtonElement>('clipDelete'), undo = q<HTMLButtonElement>('clipUndo');
  const supported = typeof VideoEncoder !== 'undefined' && typeof VideoDecoder !== 'undefined';
  const changed = () => duration > 0 && durationKept() < duration - 0.001;
  const minPiece = 0.2;
  const splitAllowed = () => {
    const piece = ranges()[active];
    return !!piece && ranges().length < 16 && cursor >= piece.start + minPiece - 1e-6 && cursor <= piece.end - minPiece + 1e-6;
  };
  const render = () => {
    const ready = supported && duration >= minimum;
    from.disabled = to.disabled = !ready || busy || segments !== null;
    preview.disabled = !ready || busy || !changed();
    apply.disabled = !ready || busy || !changed() || durationKept() > maxSeconds;
    reset.hidden = (!changed() && !segments) || busy;
    cancel.hidden = !busy;
    if (restore) restore.disabled = busy;
    const trackEnd = Math.ceil(duration * 10) / 10;
    from.max = to.max = String(trackEnd);
    from.value = String(start);
    to.value = String(end >= duration ? trackEnd : end);
    from.setAttribute('aria-valuetext', stamp(start));
    to.setAttribute('aria-valuetext', stamp(end));
    range.textContent = duration ? durationKept().toFixed(1) + 's kept' + (segments ? ' · ' + segments.length + (segments.length === 1 ? ' segment' : ' segments') : ' · ' + stamp(start) + ' to ' + stamp(end)) : '';
    playhead.disabled = !ready || busy;
    playhead.max = String(trackEnd);
    playhead.value = String(cursor);
    playhead.setAttribute('aria-valuetext', stamp(cursor));
    q('clipCursorTime').textContent = duration ? stamp(cursor) + (segments ? ' · Choose a segment to delete, or undo to adjust the end handles.' : ' · Drag here, then tap Split here.') : '';
    split.disabled = !ready || busy || !splitAllowed();
    const selected = ranges()[active];
    remove.disabled = !ready || busy || !segments || segments.length < 2 || !selected || durationKept() - (selected.end - selected.start) < minimum - 1e-6;
    undo.disabled = busy || history.length === 0;
    apply.textContent = segments && changed() ? 'Apply edits' : 'Apply trim';
    if (parts.children.length !== (segments?.length ?? 0)) {
      parts.replaceChildren(...(segments ?? []).map((_,i) => {
        const button = document.createElement('button');
        button.type = 'button'; button.dataset.clipPart = String(i);
        return button;
      }));
    }
    (segments ?? []).forEach((part,i) => {
      const button = parts.children[i] as HTMLButtonElement;
      button.textContent = (i+1) + ' · ' + stamp(part.start) + '–' + stamp(part.end);
      button.setAttribute('aria-pressed', String(i === active));
      button.disabled = busy;
    });
    onBlock(busy || (ready && changed()));
  };
  const setDuration = (value: number) => {
    if (!Number.isFinite(value) || value <= 0 || duration > 0 || signal.aborted) return;
    duration = end = value;
    status.textContent = !supported ? 'Trimming isn’t supported in this browser. You can still use the original.'
      : duration < minimum ? 'This clip is too short to trim.' : original ? 'Trim applied. Check the cut before publishing.' : 'Set the ends or split out a section. Edits export at up to 1080p and 30 fps, for up to 60 seconds.';
    render();
  };
  const init = () => {
    if (Number.isFinite(video.duration) && video.duration > 0) { setDuration(video.duration); return; }
    if (!supported) { status.textContent = 'Trimming isn’t supported in this browser. You can still use the original.'; return; }
    // Device recordings may lack a duration in their container header.
    void import('./clip-export').then(({ readClipDuration }) => readClipDuration(file, signal)).then(value => {
      if (signal.aborted) return;
      if (!(value > 0 && Number.isFinite(value))) throw new Error('Invalid duration');
      setDuration(value);
    }).catch(() => { if (!signal.aborted && !duration) status.textContent = 'Couldn’t measure this clip. You can still use the original.'; });
  };
  const adjust = (isStart: boolean) => {
    stopPreview();
    if (isStart) start = Math.max(0, Math.min(Number(from.value), Math.floor((end - minimum) * 10 + 1e-6) / 10));
    else end = Math.min(duration, Math.max(Number(to.value), Math.ceil((start + minimum) * 10 - 1e-6) / 10));
    cursor = isStart ? start : Math.max(start, end - 0.1);
    video.currentTime = cursor;
    status.textContent = durationKept() > maxSeconds ? 'Choose 60 seconds or less to apply a cut.' : 'Apply the trim or reset to use the full clip.';
    render();
  };
  from.addEventListener('input', () => adjust(true), { signal });
  to.addEventListener('input', () => adjust(false), { signal });
  video.addEventListener('loadedmetadata', init, { signal });
  video.addEventListener('error', () => { if (!duration) status.textContent = 'This browser couldn’t open this clip for editing.'; }, { signal });
  const seek = (time: number) => { cursor = time; video.currentTime = time; };
  playhead.addEventListener('input', () => {
    stopPreview(); seek(Math.min(Number(playhead.value), duration));
    const index = ranges().findIndex(part => cursor >= part.start && cursor < part.end);
    if (index >= 0) active = index;
    render();
  }, { signal });
  parts.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-clip-part]');
    if (!button || busy) return;
    stopPreview(); active = Number(button.dataset.clipPart); seek(ranges()[active]?.start ?? start); render();
  }, { signal });
  split.addEventListener('click', () => {
    if (split.disabled) return;
    const source = ranges(), piece = source[active];
    if (!piece) return;
    stopPreview(); remember();
    segments = [...source.slice(0,active), { start: piece.start, end: cursor }, { start: cursor, end: piece.end }, ...source.slice(active+1)];
    active++;
    status.textContent = 'Split added. Choose a segment to delete.';
    render();
  }, { signal });
  remove.addEventListener('click', () => {
    if (remove.disabled || !segments) return;
    stopPreview(); remember();
    segments = segments.filter((_,i) => i !== active);
    active = Math.min(active, segments.length - 1);
    seek(segments[active]?.start ?? start);
    status.textContent = 'Segment removed. Preview the join, or undo.';
    render();
  }, { signal });
  undo.addEventListener('click', () => {
    const last = history.pop();
    if (!last) return;
    stopPreview(); ({segments,active} = last); seek(last.cursor);
    status.textContent = 'Last edit undone.';
    render();
  }, { signal });
  const watchPreview = () => {
    if (!previewRanges.length) return;
    const piece = previewRanges[previewIndex];
    if (!piece) { stopPreview(); return; }
    if (!video.seeking && (video.ended || video.currentTime >= piece.end - 0.012)) {
      const next = previewRanges[++previewIndex];
      if (!next) { stopPreview(); return; }
      if (next.start > piece.end + 0.001) video.currentTime = next.start;
      if (video.paused) void video.play().catch(stopPreview);
    }
    frame = requestAnimationFrame(watchPreview);
  };
  preview.addEventListener('click', () => {
    if (preview.disabled) return;
    stopPreview(); previewRanges = ranges(); previewIndex = 0;
    video.currentTime = previewRanges[0]?.start ?? start;
    void video.play().then(() => { if (previewRanges.length) frame = requestAnimationFrame(watchPreview); })
      .catch(() => { stopPreview(); status.textContent = 'Couldn’t start the preview. You can still apply the edit.'; });
  }, { signal });
  reset.addEventListener('click', () => {
    stopPreview(); start = 0; end = duration; segments = null; active = 0; history.length = 0; seek(0);
    status.textContent = 'Selection reset.';
    render();
  }, { signal });
  restore?.addEventListener('click', () => { if (original) onReplace(original, null); }, { signal });
  cancel.addEventListener('click', () => job?.abort(), { signal });
  apply.addEventListener('click', async () => {
    if (apply.disabled || busy || signal.aborted) return;
    const work = new AbortController();
    job = work; busy = true; stopPreview(); render();
    status.textContent = 'Making your cut…';
    let last = 0;
    try {
      const { exportClip, exportJoinedClip } = await import('./clip-export');
      const kept = ranges().reduce<ClipRange[]>((merged, next) => {
        const tail = merged[merged.length - 1];
        if (tail && Math.abs(tail.end - next.start) < 0.001) tail.end = next.end;
        else merged.push({ ...next });
        return merged;
      }, []);
      const progress = (v: number) => {
        if (signal.aborted || work.signal.aborted) return;
        const percent = Math.floor(v * 10) * 10;
        if (percent > last) { last = percent; status.textContent = 'Making your cut… ' + percent + '%'; }
      };
      const first = kept[0];
      if (!first) return;
      const output = kept.length === 1 ? await exportClip(file, first.start, first.end, work.signal, progress)
        : await exportJoinedClip(file, kept, work.signal, progress);
      if (!signal.aborted && !work.signal.aborted) {
        if (!onReplace(output, original || file)) status.textContent = 'This cut format or file size isn’t allowed here. Reset to keep your original.';
      }
    } catch (error) {
      if (!signal.aborted) status.textContent = work.signal.aborted ? 'Cut canceled. Your original is unchanged.'
        : error instanceof Error ? error.message + ' Reset to use your original.' : 'Couldn’t make the cut. Reset to use your original.';
    } finally {
      if (!signal.aborted && work.signal.aborted) status.textContent = 'Cut canceled. Your original is unchanged.';
      job = null; busy = false; if (!signal.aborted) render();
    }
  }, { signal });
  if (video.readyState >= 1) init(); else render();
  return () => { lifetime.abort(); stopPreview(); job?.abort(); panel.hidden = true; panel.replaceChildren(); };
}
