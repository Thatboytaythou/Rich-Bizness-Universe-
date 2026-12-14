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
  let job: AbortController | null = null, endPreview: number | null = null;
  let duration = 0, start = 0, end = 0, busy = false;
  panel.hidden = false;
  panel.innerHTML = `<h3>Trim video</h3><p>Keep only the part you want. Editing stays on this device.</p>
    <p id="trimRange"></p>
    <label><span>Start</span><input id="trimStart" type="range" min="0" max="0" step="0.1" value="0" disabled></label>
    <label><span>End</span><input id="trimEnd" type="range" min="0" max="0" step="0.1" value="0" disabled></label>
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
  const supported = typeof VideoEncoder !== 'undefined' && typeof VideoDecoder !== 'undefined';
  const changed = () => start > 0.001 || end < duration - 0.001;
  const render = () => {
    const ready = supported && duration >= minimum;
    from.disabled = to.disabled = !ready || busy;
    preview.disabled = !ready || busy || !changed();
    apply.disabled = !ready || busy || !changed() || end - start > maxSeconds;
    reset.hidden = !changed() || busy;
    cancel.hidden = !busy;
    if (restore) restore.disabled = busy;
    const trackEnd = Math.ceil(duration * 10) / 10;
    from.max = to.max = String(trackEnd);
    from.value = String(start);
    to.value = String(end >= duration ? trackEnd : end);
    from.setAttribute('aria-valuetext', stamp(start));
    to.setAttribute('aria-valuetext', stamp(end));
    range.textContent = duration ? stamp(start) + ' to ' + stamp(end) + ' · ' + (end - start).toFixed(1) + 's' : '';
    onBlock(busy || (ready && changed()));
  };
  const setDuration = (value: number) => {
    if (!Number.isFinite(value) || value <= 0 || duration > 0 || signal.aborted) return;
    duration = end = value;
    status.textContent = !supported ? 'Trimming isn’t supported in this browser. You can still use the original.'
      : duration < minimum ? 'This clip is too short to trim.' : original ? 'Trim applied. Check the cut before publishing.' : 'Choose a start and end. Cuts export at up to 1080p and 30 fps, for up to 60 seconds.';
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
    endPreview = null;
    video.pause();
    if (isStart) start = Math.max(0, Math.min(Number(from.value), Math.floor((end - minimum) * 10 + 1e-6) / 10));
    else end = Math.min(duration, Math.max(Number(to.value), Math.ceil((start + minimum) * 10 - 1e-6) / 10));
    video.currentTime = isStart ? start : Math.max(start, end - 0.1);
    status.textContent = end - start > maxSeconds ? 'Choose 60 seconds or less to apply a cut.' : 'Apply the trim or reset to use the full clip.';
    render();
  };
  from.addEventListener('input', () => adjust(true), { signal });
  to.addEventListener('input', () => adjust(false), { signal });
  video.addEventListener('loadedmetadata', init, { signal });
  video.addEventListener('error', () => { if (!duration) status.textContent = 'This browser couldn’t open this clip for editing.'; }, { signal });
  video.addEventListener('timeupdate', () => {
    if (endPreview !== null && video.currentTime >= endPreview) { video.pause(); endPreview = null; }
  }, { signal });
  preview.addEventListener('click', () => {
    if (preview.disabled) return;
    endPreview = end;
    video.currentTime = start;
    void video.play().catch(() => { endPreview = null; status.textContent = 'Couldn’t start the preview. You can still apply the trim.'; });
  }, { signal });
  reset.addEventListener('click', () => {
    endPreview = null;
    video.pause(); video.currentTime = 0; start = 0; end = duration;
    status.textContent = 'Selection reset.';
    render();
  }, { signal });
  restore?.addEventListener('click', () => { if (original) onReplace(original, null); }, { signal });
  cancel.addEventListener('click', () => job?.abort(), { signal });
  apply.addEventListener('click', async () => {
    if (apply.disabled || busy || signal.aborted) return;
    const work = new AbortController();
    job = work; busy = true; endPreview = null; video.pause(); render();
    status.textContent = 'Making your cut…';
    let last = 0;
    try {
      const { exportClip } = await import('./clip-export');
      const output = await exportClip(file, start, end, work.signal, (v) => {
        if (signal.aborted || work.signal.aborted) return;
        const percent = Math.floor(v * 10) * 10;
        if (percent > last) { last = percent; status.textContent = 'Making your cut… ' + percent + '%'; }
      });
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
  return () => { lifetime.abort(); job?.abort(); panel.hidden = true; panel.replaceChildren(); };
}
