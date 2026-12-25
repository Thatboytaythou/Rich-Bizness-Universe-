import { drawCaption, type CaptionLook } from './clip-caption-paint';

export type ClipRange = { start: number; end: number };
export type CaptionCue = ClipRange & { text: string; look?: CaptionLook };
export type CaptionDraft = { source: File; cues: CaptionCue[]; baked: boolean; timeline?: ClipTimeline | undefined };

type TimelineStep = { segments: ClipRange[] | null; active: number; cursor: number; start?: number; end?: number; flip?: boolean };
export type ClipTimeline = TimelineStep & {
  duration: number; start: number; end: number; flip: boolean; history: TimelineStep[];
};
const maxSeconds = 60;
const minimum = 0.5;
const stamp = (t: number) => { const tenths = Math.round(t * 10); return Math.floor(tenths / 600) + ':' + ((tenths % 600) / 10).toFixed(1).padStart(4, '0'); };


// Keep captions in source time. Only the portions viewers actually see are
// projected onto the exported clip; undo can restore a caption in a cut.
export function projectCaptions(cues: readonly CaptionCue[], kept: readonly ClipRange[]): CaptionCue[] {
  return cues.flatMap(cue => {
    let offset = 0;
    const result: CaptionCue[] = [];
    for (const part of kept) {
      const start = Math.max(cue.start, part.start), end = Math.min(cue.end, part.end);
      if (end - start > 1e-6) {
        const span = { ...cue, start: offset + start - part.start, end: offset + end - part.start };
        const previous = result.at(-1);
        if (previous && span.start - previous.end < 1e-6) previous.end = span.end;
        else result.push(span);
      }
      offset += part.end - part.start;
    }
    return result;
  }).sort((a, b) => a.start - b.start);
}

// Decode a few local frames at their source timestamps without touching preview
// playback. A detached HTMLVideoElement's seeked event does not guarantee its
// compositor has published the new decoded frame: drawImage can copy the
// preceding segment. The same timestamp-addressable decoder used for exports
// avoids that race, while the six small canvas results stay bounded.
async function fillFilmstrip(file: File, duration: number, buttons: HTMLButtonElement[], signal: AbortSignal) {
  try {
    const { Input, BlobSource, ALL_FORMATS, CanvasSink } = await import('mediabunny');
    if (signal.aborted) return;
    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
    let stopped = false;
    const dispose = () => { if (!stopped) { stopped = true; input.dispose(); } };
    signal.addEventListener('abort', dispose, { once: true });
    // Match the old bounded seek loop's total sampling budget, including
    // format probing, while releasing the decoder on replacement or timeout.
    const timeout = window.setTimeout(dispose, 24500);
    try {
      const track = await input.getPrimaryVideoTrack();
      if (stopped || !track || !await track.canDecode()) return;
      const first = await track.getFirstTimestamp();
      if (stopped || !Number.isFinite(first)) return;
      const timestamps = buttons.map(button =>
        Math.max(first, Math.min(duration - .03, Number(button.dataset.frameTime) + .035)));
      const sink = new CanvasSink(track, { width: 104, height: 60, fit: 'cover', poolSize: 2 });
      let index = 0;
      for await (const decoded of sink.canvasesAtTimestamps(timestamps)) {
        const button = buttons[index++];
        if (stopped || signal.aborted || !button?.isConnected) return;
        if (!decoded) continue;
        const frame = button.querySelector('canvas')!;
        const context = frame.getContext('2d');
        if (!context) continue;
        // Copy while this pooled canvas contains the exact decoded sample;
        // do not retain a reference that can change on the next decode.
        context.drawImage(decoded.canvas, 0, 0);
        button.dataset.frameReady = 'true';
      }
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', dispose);
      dispose();
    }
  } catch {
    // Time buttons and the exact playhead still work when decoding thumbnails is unavailable.
  }
}

export function mountClipEditor(
  panel: HTMLElement, video: HTMLVideoElement, file: File, original: File | null,
  onBlock: (value: boolean) => void,
  onReplace: (file: File, original: File | null, draft?: CaptionDraft, edit?: "flip" | "remove-captions") => boolean,
  draft?: CaptionDraft, saved?: ClipTimeline,
  onDraft?: (timeline: ClipTimeline, cues: CaptionCue[], changed: boolean) => void,
): () => void {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let job: AbortController | null = null, frame = 0;
  let segments: ClipRange[] | null = null, active = 0, cursor = 0;
  let previewRanges: ClipRange[] = [], previewIndex = 0;
  const history: TimelineStep[] = [];
  const ranges = () => segments ?? [{ start, end }];
  const durationKept = () => ranges().reduce((total, part) => total + part.end - part.start, 0);
  const stopPreview = () => { cancelAnimationFrame(frame); previewRanges = []; video.pause(); };
  const remember = () => { history.push({ segments, active, cursor, start, end, flip }); if (history.length > 30) history.shift(); };
  let duration = 0, start = 0, end = 0, busy = false, flip = false;
  panel.hidden = false;
  if (draft?.baked) {
    const hasCaptions = draft.cues.length > 0;
    panel.innerHTML = '<h3>Edits applied</h3><p>Play the result before posting. Your original is still available.</p><div class="clip-actions"><button type="button" id="captionReopen">' +
      (draft.timeline ? 'Reopen editor' : 'Edit captions') + '</button>' +
      (hasCaptions ? '<button type="button" id="captionRemoveAll">' + (draft.timeline ? 'Edit without captions' : 'Remove captions') + '</button>' : '') +
      (original ? '<button type="button" id="trimOriginal">Restore original</button>' : '') + '</div>';
    panel.querySelector('#captionReopen')?.addEventListener('click', () => onReplace(draft.source, original, { ...draft, baked: false }), { signal });
    panel.querySelector('#captionRemoveAll')?.addEventListener('click', () => {
      if (draft.timeline) onReplace(draft.source, original, { ...draft, cues: [], baked: false });
      else onReplace(draft.source, original === draft.source ? null : original, undefined, "remove-captions");
    }, { signal });
    panel.querySelector('#trimOriginal')?.addEventListener('click', () => { if (original) onReplace(original, null); }, { signal });
    onBlock(false);
    return () => { lifetime.abort(); panel.hidden = true; panel.replaceChildren(); };
  }
  panel.innerHTML = `<h3>Video editor</h3><p>Tap a frame to find the spot. Use the playhead to fine-tune before cutting.</p>
    <fieldset id="clipCutControls" class="clip-cut-controls"><legend class="clip-sr">Trim and split tools</legend><div class="clip-film">
      <div class="clip-film-head"><b>Filmstrip</b><span id="clipFrameTime"></span></div>
      <div id="clipFilmstrip" class="clip-filmstrip" role="group" aria-label="Jump to a video frame"></div>
      <div class="clip-keep-rail" aria-hidden="true"><div id="clipKept"></div><i id="clipMarker"></i></div>
      <div class="clip-cue-rail" id="clipCueRail" aria-hidden="true" hidden></div>
      <div class="clip-film-foot"><span>Green = kept</span><span id="clipCueKey" hidden>Gold = captions</span><span>Shaded = cut</span></div>
    </div><p id="trimRange"></p>
    <label><span>Start</span><input id="trimStart" type="range" min="0" max="0" step="0.1" value="0" disabled></label>
    <label><span>End</span><input id="trimEnd" type="range" min="0" max="0" step="0.1" value="0" disabled></label>
    <section class="clip-timeline" aria-label="Split and delete timeline">
      <label><span>Playhead</span><input id="clipCursor" type="range" min="0" max="0" step="0.1" value="0" disabled></label>
      <p id="clipCursorTime"></p>
      <div class="clip-actions clip-set-ends">
        <button id="clipSetStart" type="button" disabled>Set start here</button>
        <button id="clipSetEnd" type="button" disabled>Set end here</button>
      </div>
      <div id="clipParts" class="clip-actions" aria-label="Kept segments"></div>
      <div class="clip-actions">
        <button id="clipSplit" type="button" disabled>Split here</button>
        <button id="clipDelete" type="button" disabled>Delete selected</button>
        <button id="clipUndo" type="button" disabled>Undo</button>
      </div>
    </section>
    <div class="clip-actions">
      <button id="trimPreview" type="button" disabled>Preview selection</button>
      <button id="clipFlip" type="button" aria-pressed="false" disabled>Flip left/right</button>
      <button id="trimReset" type="button" hidden>Reset cuts and flip</button>
    </div></fieldset>
    <section id="captionTools" class="clip-timeline" aria-label="Captions">
      <h3>Captions</h3>
      <p>Add timed text. Captions stay with your footage when you cut, and appear in the exported video even with the sound off.</p>
      <p id="captionStatus" role="status"></p>
      <div id="captionList" class="clip-actions" aria-label="Saved captions"></div>
      <div class="clip-actions"><button type="button" id="captionAdd" disabled>Add caption at playhead</button></div>
      <fieldset id="captionForm" class="caption-form" hidden>
        <legend>Caption details</legend>
        <label>Words <textarea id="captionText" maxlength="84" rows="2" required></textarea></label>
        <label>Start (seconds) <input id="captionStart" type="number" inputmode="decimal" step="0.01" min="0"></label>
        <label>End (seconds) <input id="captionEnd" type="number" inputmode="decimal" step="0.01" min="0"></label>
        <label>Look <select id="captionLook"><option value="classic">Classic · Bottom</option><option value="gold">Rich Gold · Bottom</option><option value="top">Classic · Top</option></select></label>
        <div class="clip-actions"><button type="button" id="captionStartHere">Set caption start here</button><button type="button" id="captionEndHere">Set caption end here</button></div>
        <div class="clip-actions"><button type="button" id="captionSave">Save caption</button><button type="button" id="captionCancel">Cancel</button><button type="button" id="captionDelete" hidden>Delete caption</button></div>
      </fieldset>
    </section>
    <div class="clip-actions clip-apply-row">
      <button id="trimApply" type="button" disabled>Apply trim</button>
      <button id="trimCancel" type="button" hidden>Cancel export</button>
      ${original ? '<button id="trimOriginal" type="button">Restore original</button>' : ''}
    </div>
    <p id="trimStatus" role="status">Reading video…</p>
    <small>Powered by Mediabunny. <a href="https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz" target="_blank" rel="noopener noreferrer">Source and MPL 2.0 license</a></small>`;
  const q = <T extends HTMLElement>(id: string) => panel.querySelector<T>('#' + id)!;
  const from = q<HTMLInputElement>('trimStart'), to = q<HTMLInputElement>('trimEnd');
  const apply = q<HTMLButtonElement>('trimApply'), preview = q<HTMLButtonElement>('trimPreview');
  const flipButton = q<HTMLButtonElement>('clipFlip');
  const reset = q<HTMLButtonElement>('trimReset'), cancel = q<HTMLButtonElement>('trimCancel'), restore = q<HTMLButtonElement>('trimOriginal');
  const status = q('trimStatus'), range = q('trimRange');
  const playhead = q<HTMLInputElement>('clipCursor'), parts = q('clipParts');
  const split = q<HTMLButtonElement>('clipSplit'), remove = q<HTMLButtonElement>('clipDelete'), undo = q<HTMLButtonElement>('clipUndo');
  const cueRail = q('clipCueRail'), cueKey = q('clipCueKey');
  const film = q('clipFilmstrip'), kept = q('clipKept'), marker = q('clipMarker'), frameTime = q('clipFrameTime');
  const setStart = q<HTMLButtonElement>('clipSetStart'), setEnd = q<HTMLButtonElement>('clipSetEnd');
  const filmButtons: HTMLButtonElement[] = [];
  let filmObserver: IntersectionObserver | undefined;
  let filmJob: AbortController | undefined;
  const stopSampling = () => { filmObserver?.disconnect(); filmJob?.abort(); };
  const supported = typeof VideoEncoder !== 'undefined' && typeof VideoDecoder !== 'undefined';
  const changed = () => duration > 0 && (flip || durationKept() < duration - 0.001);
  const minPiece = 0.2;
  let cues = draft?.cues.map(cue => ({ ...cue })) ?? [];
  let editing: number | null = null;
  const snapshot = (): ClipTimeline => ({ duration, start, end, flip, segments, active, cursor, history: history.slice() });
  const saveDraft = (changed = true) => { if (duration > 0) onDraft?.(snapshot(), cues, changed); };
  const captionForm = q<HTMLFieldSetElement>('captionForm'), captionList = q('captionList');
  const captionStatus = q('captionStatus');
  const captionStart = q<HTMLInputElement>('captionStart'), captionEnd = q<HTMLInputElement>('captionEnd');
  const captionText = q<HTMLTextAreaElement>('captionText'), captionLook = q<HTMLSelectElement>('captionLook');
  const captionAdd = q<HTMLButtonElement>('captionAdd');
  const captionDelete = q<HTMLButtonElement>('captionDelete');
  const cuts = q<HTMLFieldSetElement>('clipCutControls');
  const overlay = document.createElement('canvas');
  overlay.className = 'caption-overlay';
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  if (video.parentElement) video.after(overlay);
  const paint = () => {
    const time = video.currentTime;
    const cue = duration && ranges().some(part => time >= part.start && time < part.end)
      ? cues.find(part => time >= part.start && time < part.end) : undefined;
    const w = video.videoWidth, h = video.videoHeight, parent = overlay.parentElement;
    overlay.hidden = !cue || !w || !h || !parent;
    if (!cue || !w || !h || !parent) return;
    const vr = video.getBoundingClientRect(), pr = parent.getBoundingClientRect();
    const scale = Math.min(vr.width / w, vr.height / h);
    const vw = w * scale, vh = h * scale;
    if (!vw || !vh) return;
    overlay.style.left = (vr.left - pr.left + (vr.width - vw) / 2) + 'px';
    overlay.style.top = (vr.top - pr.top + (vr.height - vh) / 2) + 'px';
    overlay.style.width = vw + 'px'; overlay.style.height = vh + 'px';
    const resolution = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.ceil(vw * resolution), ph = Math.ceil(vh * resolution);
    if (overlay.width !== pw) overlay.width = pw;
    if (overlay.height !== ph) overlay.height = ph;
    const ctx = overlay.getContext('2d');
    if (ctx) { ctx.clearRect(0, 0, pw, ph); drawCaption(ctx, pw, ph, cue.text, cue.look); }
  };
  const observer = new ResizeObserver(paint);
  observer.observe(video);
  for (const event of ['timeupdate', 'seeked', 'loadedmetadata']) video.addEventListener(event, paint, { signal });
  const splitAllowed = () => {
    const piece = ranges()[active];
    return !!piece && ranges().length < 16 && cursor >= piece.start + minPiece - 1e-6 && cursor <= piece.end - minPiece + 1e-6;
  };
  const showMarker = (time: number) => {
    marker.style.left = Math.min(100, Math.max(0, duration ? time / duration * 100 : 0)) + '%';
    frameTime.textContent = stamp(time) + ' / ' + stamp(duration);
  };
  const renderFilm = (ready: boolean) => {
    showMarker(previewRanges.length ? video.currentTime : cursor);
    setStart.disabled = !ready || busy || !!segments || cursor < 0 || cursor > end - minimum + 1e-6 || Math.abs(cursor - start) < .001;
    setEnd.disabled = !ready || busy || !!segments || cursor < start + minimum - 1e-6 || cursor > duration || Math.abs(cursor - end) < .001;
    const pieces = duration ? ranges() : [];
    while (kept.childElementCount < pieces.length) kept.appendChild(document.createElement('i'));
    while (kept.childElementCount > pieces.length) kept.lastElementChild?.remove();
    pieces.forEach((piece, index) => {
      const rail = kept.children[index] as HTMLElement;
      rail.style.left = (piece.start / duration * 100) + '%';
      rail.style.width = ((piece.end - piece.start) / duration * 100) + '%';
    });
    let selected = -1;
    for (let i = 0; i < filmButtons.length; i++) if (Number(filmButtons[i]?.dataset.frameTime) <= cursor + .001) selected = i;
    for (const [index, button] of filmButtons.entries()) {
      button.disabled = !ready || busy;
      button.setAttribute('aria-pressed', String(index === selected));
      const position = Number(button.dataset.frameTime);
      const bucketEnd = Number(filmButtons[index + 1]?.dataset.frameTime ?? duration);
      button.dataset.cut = String(!pieces.some(part => part.end > position && part.start < bucketEnd));
    }
  };
  // Rebuild the caption rail only when edits change, not on every playhead move.
  let renderedRail = '';
  const renderCueRail = () => {
    const pieces = duration ? ranges() : [];
    const key = JSON.stringify([duration, pieces, cues]);
    if (key === renderedRail) return;
    renderedRail = key;
    cueRail.hidden = cueKey.hidden = !duration || !cues.length;
    const markers = duration ? cues.flatMap(({start, end}) => pieces.flatMap(part => {
      const left = Math.max(start, part.start), right = Math.min(end, part.end);
      if (right <= left) return [];
      const mark = document.createElement('i');
      mark.style.left = (left / duration * 100) + '%';
      mark.style.width = ((right - left) / duration * 100) + '%';
      return [mark];
    })) : [];
    cueRail.replaceChildren(...markers);
    cues.forEach((cue, index) => {
      const included = pieces.some(part => cue.start < part.end && part.start < cue.end);
      const button = captionList.children[index] as HTMLButtonElement | undefined;
      const label = stamp(cue.start) + ' · ' + cue.text + (included ? '' : ' · In cut footage');
      if (button) { button.textContent = label; button.dataset.captionCut = String(!included); }
    });
  };
  const render = () => {
    const ready = supported && duration >= minimum;
    from.disabled = to.disabled = !ready || busy || segments !== null;
    preview.disabled = !ready || busy || (!changed() && !cues.length);
    apply.disabled = !ready || busy || editing !== null || (!changed() && !cues.length) || durationKept() > maxSeconds;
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
    apply.textContent = cues.length && !changed() ? 'Apply captions' : cues.length || flip || (segments && changed()) ? 'Apply edits' : 'Apply trim';
    flipButton.disabled = !ready || busy;
    flipButton.setAttribute('aria-pressed', String(flip));
    video.style.transform = flip ? 'scaleX(-1)' : '';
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
    const captionReady = ready && !busy;
    cuts.disabled = busy;
    captionAdd.disabled = !captionReady || editing !== null || cues.length >= 20;
    captionForm.hidden = editing === null;
    captionForm.disabled = !captionReady || editing === null;
    q('captionTools').setAttribute('aria-busy', String(busy));
    if (editing === null) {
      captionStatus.textContent = !ready ? '' : durationKept() > maxSeconds
        ? 'Keep 60 seconds or less to apply your edit.'
        : cues.length ? 'Preview your cuts and captions together before applying.' : 'Pause where the words start, then add a caption.';
    }
    for (const button of captionList.querySelectorAll('button')) button.disabled = !captionReady || editing !== null;
    renderFilm(ready);
    renderCueRail();
    paint();
    onBlock(busy || (ready && changed()) || cues.length > 0 || editing !== null);
  };
  const setDuration = (value: number) => {
    if (!Number.isFinite(value) || value <= 0 || duration > 0 || signal.aborted) return;
    duration = end = value;
    const priorTimeline = saved ?? draft?.timeline;
    if (supported && priorTimeline && Math.abs(priorTimeline.duration - duration) < .02) {
      ({ start, end, flip, segments, active, cursor } = priorTimeline);
      end = Math.min(duration, end);
      history.push(...priorTimeline.history);
      video.currentTime = Math.min(duration, cursor);
    }
    status.textContent = !supported ? 'Trimming isn’t supported in this browser. You can still use the original.'
      : duration < minimum ? 'This clip is too short to trim.' : priorTimeline ? 'Your edit is ready to continue.' : 'Set the ends or split out a section. Edits export at up to 1080p and 30 fps, for up to 60 seconds.';
    if (supported && duration >= minimum) {
      const count = Math.min(6, Math.max(2, Math.ceil(duration / .5)));
      for (let index = 0; index < count; index++) {
        const time = Math.min(duration, Math.round((duration * index / count) * 10) / 10);
        const button = document.createElement('button');
        button.type = 'button'; button.dataset.frameTime = String(time);
        button.setAttribute('aria-label', 'Jump to ' + stamp(time));
        const thumb = document.createElement('canvas');
        thumb.width = 104; thumb.height = 60; thumb.setAttribute('aria-hidden', 'true');
        const label = document.createElement('span'); label.textContent = stamp(time);
        button.append(thumb, label); film.appendChild(button); filmButtons.push(button);
      }
      const sample = () => {
        filmObserver?.disconnect();
        if (signal.aborted || filmJob) return;
        filmJob = new AbortController();
        void fillFilmstrip(file, duration, filmButtons, filmJob.signal);
      };
      if (typeof IntersectionObserver === 'function') {
        filmObserver = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) sample(); }, {rootMargin:'200px'});
        filmObserver.observe(film);
      } else sample();
    }
    render();
    saveDraft(false);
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
  let activeHandle: HTMLInputElement | null = null;
  const adjust = (isStart: boolean) => {
    stopPreview();
    const next = Number(isStart ? from.value : to.value);
    if (Math.abs(next - (isStart ? start : end)) < .001) return;
    const handle = isStart ? from : to;
    if (activeHandle !== handle) { remember(); activeHandle = handle; }
    if (isStart) start = Math.max(0, Math.min(Number(from.value), Math.floor((end - minimum) * 10 + 1e-6) / 10));
    else end = Math.min(duration, Math.max(Number(to.value), Math.ceil((start + minimum) * 10 - 1e-6) / 10));
    cursor = isStart ? start : Math.max(start, end - 0.1);
    video.currentTime = cursor;
    status.textContent = durationKept() > maxSeconds ? 'Choose 60 seconds or less to apply a cut.' : 'Apply the trim or reset to use the full clip.';
    render();
    saveDraft();
  };
  from.addEventListener('input', () => adjust(true), { signal });
  to.addEventListener('input', () => adjust(false), { signal });
  for (const handle of [from, to]) for (const event of ['change', 'blur']) handle.addEventListener(event, () => { activeHandle = null; }, { signal });
  video.addEventListener('loadedmetadata', init, { signal });
  video.addEventListener('error', () => { if (!duration) status.textContent = 'This browser couldn’t open this clip for editing.'; }, { signal });
  const seek = (time: number) => { cursor = time; video.currentTime = time; };
  const jump = (time: number) => {
    stopPreview(); seek(time);
    const index = ranges().findIndex(part => cursor >= part.start && cursor < part.end);
    if (index >= 0) active = index;
    render();
  };
  film.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-frame-time]');
    if (!button || button.disabled) return;
    jump(Number(button.dataset.frameTime)); saveDraft();
  }, {signal});
  setStart.addEventListener('click', () => {
    if (setStart.disabled) return;
    stopPreview(); remember(); start = cursor; status.textContent = 'New start set. Preview or apply your edit.'; render(); saveDraft();
  }, {signal});
  setEnd.addEventListener('click', () => {
    if (setEnd.disabled) return;
    stopPreview(); remember(); end = cursor; status.textContent = 'New end set. Preview or apply your edit.'; render(); saveDraft();
  }, {signal});
  video.addEventListener('timeupdate', () => {
    if (previewRanges.length) showMarker(video.currentTime);
  }, {signal});
  const showCues = () => {
    captionList.replaceChildren(...cues.map((cue, index) => {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.cue = String(index);
      button.textContent = stamp(cue.start) + ' · ' + cue.text;
      return button;
    }));
    renderedRail = '';
    paint();
  };
  const openCue = (index: number) => {
    if (busy) return;
    stopPreview();
    editing = index;
    const cue = cues[index];
    const position = Math.min(Math.max(0, duration - .2), Math.round(video.currentTime * 100) / 100);
    let startAt = position;
    const current = cues.find(item => startAt >= item.start && startAt < item.end);
    if (current && current.end <= duration - .2) startAt = current.end;
    const next = cues.find(item => item.start > startAt);
    const endAt = Math.min(duration, next?.start ?? duration, startAt + 2);
    captionStart.value = String(cue?.start ?? startAt);
    captionEnd.value = String(cue?.end ?? endAt);
    captionText.value = cue?.text ?? '';
    captionLook.value = cue?.look ?? 'classic';
    captionDelete.hidden = !cue;
    captionStatus.textContent = 'Set when the words should appear and disappear.';
    if (cue) seek(cue.start);
    render(); captionText.focus();
  };
  captionAdd.addEventListener('click', () => { if (!captionAdd.disabled) openCue(-1); }, { signal });
  captionList.addEventListener('click', event => {
    const item = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-cue]');
    if (item && !item.disabled) openCue(Number(item.dataset.cue));
  }, { signal });
  q('captionStartHere').addEventListener('click', () => { captionStart.value = String(Math.round(video.currentTime * 100) / 100); }, { signal });
  q('captionEndHere').addEventListener('click', () => { captionEnd.value = String(Math.min(duration, Math.round(video.currentTime * 100) / 100)); }, { signal });
  q('captionSave').addEventListener('click', () => {
    if (editing === null || captionForm.disabled) return;
    const text = captionText.value.trim().replace(/\s+/g, ' ');
    const start = captionStart.valueAsNumber, end = captionEnd.valueAsNumber;
    if (!text || text.length > 84 || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > duration || end - start < .2 - 1e-6) {
      captionStatus.textContent = 'Enter words and a start and end inside the clip, at least 0.2 seconds apart.'; return;
    }
    const others = cues.filter((_, i) => i !== editing);
    if (others.some(cue => cue.start < end && start < cue.end)) { captionStatus.textContent = 'These times overlap another caption. Adjust the start or end.'; return; }
    const look: CaptionLook = captionLook.value === 'gold' || captionLook.value === 'top' ? captionLook.value : 'classic';
    cues = [...others, { text, start, end, look }].sort((a,b) => a.start - b.start);
    editing = null; showCues(); seek(start + .01); render(); saveDraft();
    (captionList.children[0] as HTMLElement | undefined)?.focus();
  }, { signal });
  q('captionCancel').addEventListener('click', () => { editing = null; render(); captionAdd.focus(); }, { signal });
  captionDelete.addEventListener('click', () => {
    if (editing === null || captionForm.disabled) return;
    cues = cues.filter((_, i) => i !== editing);
    editing = null; showCues(); render(); saveDraft(); captionAdd.focus();
  }, { signal });
  playhead.addEventListener('input', () => {
    jump(Math.min(Number(playhead.value), duration));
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
    render(); saveDraft();
  }, { signal });
  remove.addEventListener('click', () => {
    if (remove.disabled || !segments) return;
    stopPreview(); remember();
    segments = segments.filter((_,i) => i !== active);
    active = Math.min(active, segments.length - 1);
    seek(segments[active]?.start ?? start);
    status.textContent = 'Segment removed. Preview the join, or undo.';
    render(); saveDraft();
  }, { signal });
  undo.addEventListener('click', () => {
    const last = history.pop();
    if (!last) return;
    stopPreview(); ({segments,active} = last);
    start = last.start ?? start; end = last.end ?? end; flip = last.flip ?? flip;
    seek(last.cursor);
    status.textContent = 'Last edit undone.';
    render(); saveDraft();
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
  flipButton.addEventListener('click', () => {
    if (flipButton.disabled) return;
    stopPreview(); remember(); flip = !flip;
    status.textContent = flip ? 'Left and right are flipped in the preview. Apply edits to keep this direction.' : 'Preview shows the source direction.';
    render(); saveDraft();
  }, { signal });
  reset.addEventListener('click', () => {
    stopPreview(); remember(); flip = false; start = 0; end = duration; segments = null; active = 0; seek(0);
    status.textContent = cues.length ? 'Cuts and flip reset. Captions kept.' : 'Selection reset.';
    render(); saveDraft();
  }, { signal });
  restore?.addEventListener('click', () => { if (original) onReplace(original, null); }, { signal });
  cancel.addEventListener('click', () => job?.abort(), { signal });
  apply.addEventListener('click', async () => {
    if (apply.disabled || busy || signal.aborted) return;
    stopSampling();
    const work = new AbortController();
    job = work; busy = true; stopPreview(); render();
    status.textContent = 'Exporting your edit…';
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
        if (percent > last) { last = percent; status.textContent = 'Exporting your edit… ' + percent + '%'; }
      };
      const first = kept[0];
      if (!first) return;
      const projected = projectCaptions(cues, kept);
      const output = kept.length === 1 && !flip && !projected.length ? await exportClip(file, first.start, first.end, work.signal, progress)
        : await exportJoinedClip(file, kept, work.signal, progress, projected, flip);
      if (!signal.aborted && !work.signal.aborted) {
        const changedCuts = durationKept() < duration - .001;
        // Caption-only legacy behavior remains valid. Combined edits retain the
        // original timeline so they can reopen without decoding the export.
        const next = { source: file, cues, baked: true, timeline: changedCuts || flip ? snapshot() : undefined };
        if (!onReplace(output, original || file, next, flip ? "flip" : undefined)) status.textContent = 'This edit format or file size isn’t allowed here. The original is unchanged.';
      }
    } catch (error) {
      if (!signal.aborted) status.textContent = work.signal.aborted ? 'Cut canceled. Your original is unchanged.'
        : error instanceof Error ? error.message + ' Reset to use your original.' : 'Couldn’t make the cut. Reset to use your original.';
    } finally {
      if (!signal.aborted && work.signal.aborted) status.textContent = 'Cut canceled. Your original is unchanged.';
      job = null; busy = false; if (!signal.aborted) render();
    }
  }, { signal });
  showCues();
  if (video.readyState >= 1) init(); else render();
  return () => { lifetime.abort(); stopPreview(); job?.abort(); observer.disconnect(); stopSampling(); video.style.transform = ''; overlay.remove(); panel.hidden = true; panel.replaceChildren(); };
}
