// The host's outgoing tracks are borrowed, not cloned, unmuted or sent anywhere.
const sizeLimit = 64 * 1024 * 1024;
const durationLimit = 4 * 60 * 1000;
const flushLimit = 2500;
const formats = ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'] as const;
const leaveMessage = 'Your Live video is not confirmed saved. Leaving this page can remove the temporary copy.';

type State = 'idle' | 'recording' | 'finishing' | 'ready' | 'saved' | 'failed' | 'unsupported';
type Capture = {
  recorder: MediaRecorder; chunks: Blob[]; bytes: number; capped: boolean; failed: boolean;
  deadline: number; flushTimer: number; done: Promise<void>; resolve: () => void;
};

export function bindDeviceCopy(panel: HTMLElement, current: () => boolean) {
  const choice = panel.querySelector<HTMLInputElement>('#liveRecordingEnabled')!;
  const card = panel.querySelector<HTMLElement>('#deviceCopy')!;
  const info = panel.querySelector<HTMLElement>('#copyStatus')!;
  const stop = panel.querySelector<HTMLButtonElement>('#stopCopy')!;
  const save = panel.querySelector<HTMLAnchorElement>('#saveCopy')!;
  const confirmSaved = panel.querySelector<HTMLButtonElement>('#confirmSavedCopy')!;
  const clear = panel.querySelector<HTMLButtonElement>('#clearCopy')!;
  const upload = panel.querySelector<HTMLAnchorElement>('#uploadCopy')!;
  const play = panel.querySelector<HTMLButtonElement>('#playCopy')!;
  const share = panel.querySelector<HTMLButtonElement>('#shareCopy')!;
  const playback = panel.querySelector<HTMLVideoElement>('#deviceCopyPlayback')!;
  const playbackNotice = panel.querySelector<HTMLElement>('#deviceCopyPlaybackNotice')!;
  const format = typeof MediaRecorder === 'function' && typeof MediaRecorder.isTypeSupported === 'function'
    ? formats.find(type => MediaRecorder.isTypeSupported(type)) : undefined;
  const hint = format ? 'Optional. Records only your camera and mic while Live, for up to 4 minutes or about 64 MB. Nothing uploads automatically.'
    : 'Local recording is unavailable in this browser. You can still go Live.';
  let state: State = format ? 'idle' : 'unsupported';
  let capture: Capture | null = null;
  let url = '';
  let localFile: File | null = null;
  let downloaded = false;
  let disposed = false;
  let roomOpen = false;
  let revealAfterEnd = false;
  let protectedExit = false;
  let allowedUntil = 0;
  const unsaved = () => !disposed && current() && ['recording', 'finishing', 'ready'].includes(state);
  const beforeUnload = (e: BeforeUnloadEvent) => {
    if (!unsaved() || performance.now() < allowedUntil) return;
    e.preventDefault();
    e.returnValue = '';
  };
  // In-app links get an explicit warning even on mobile browsers that skip beforeunload.
  const linkLeave = (e: MouseEvent) => {
    if (!unsaved() || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const destination = new URL(link.href, location.href);
    if (!['http:', 'https:'].includes(destination.protocol)) return;
    if (destination.origin === location.origin && destination.pathname === location.pathname && destination.search === location.search && destination.hash) return;
    if (!window.confirm(leaveMessage + ' Leave anyway?')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    allowedUntil = performance.now() + 1000;
  };
  function syncExitGuard() {
    const needed = unsaved();
    if (needed === protectedExit) return;
    protectedExit = needed;
    if (needed) {
      window.addEventListener('beforeunload', beforeUnload);
      document.addEventListener('click', linkLeave, true);
    } else {
      window.removeEventListener('beforeunload', beforeUnload);
      document.removeEventListener('click', linkLeave, true);
    }
  }
  function supportsFileShare(file: File) {
    try { return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({files:[file]}); }
    catch { return false; }
  }
  function resetPlayback() {
    playback.pause();
    playback.removeAttribute('src');
    playback.load();
    playback.hidden = true;
    playbackNotice.textContent = '';
  }
  function render(next: State, message: string) {
    state = next;
    card.dataset.copyState = next;
    info.textContent = message;
    const ready = next === 'ready' || next === 'saved';
    choice.disabled = !format || roomOpen || !!capture || !!url;
    stop.hidden = next !== 'recording';
    clear.hidden = !ready;
    save.hidden = play.hidden = upload.hidden = !ready || roomOpen;
    share.hidden = !ready || roomOpen || !localFile || !supportsFileShare(localFile);
    confirmSaved.hidden = next !== 'ready' || !downloaded || roomOpen;
    syncExitGuard();
  }
  function release() {
    if (url) URL.revokeObjectURL(url);
    url = '';
    localFile = null;
    downloaded = false;
    resetPlayback();
    save.removeAttribute('href');
    save.removeAttribute('download');
    render(format ? 'idle' : 'unsupported', hint);
  }
  function complete(recording: Capture) {
    if (capture !== recording) return;
    capture = null;
    clearTimeout(recording.deadline);
    clearTimeout(recording.flushTimer);
    const {recorder, chunks, bytes, failed, capped} = recording;
    recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
    try {
      if (disposed || !current()) return;
      if (failed || !bytes || bytes > sizeLimit) {
        render('failed', bytes > sizeLimit ? 'This browser returned a video over 64 MB. No copy was kept or uploaded. Try a shorter recording.' : 'This browser could not finish your recording. No video was uploaded.');
        return;
      }
      const mime = (recorder.mimeType || chunks[0]?.type || format || 'video/webm').split(';')[0]!;
      const filename = 'Rich-Bizness-' + new Date().toISOString().replace(/[:.]/g, '-') + (mime === 'video/mp4' ? '.mp4' : '.webm');
      localFile = new File(chunks, filename, {type: mime});
      url = URL.createObjectURL(localFile);
      save.href = url;
      save.download = filename;
      render('ready', (capped ? 'Recording stopped at its limit. ' : '') +
        (roomOpen ? 'Recording finished on this device. End Live to play or save it.' :
        'Video ready (' + (bytes / 1048576).toFixed(1) + ' MB). Play it or save it before leaving. Nothing was uploaded.'));
      if (revealAfterEnd && panel.matches('dialog[open]')) save.focus();
    } catch {
      render('failed', 'This browser could not prepare the download. No video was uploaded.');
    } finally {
      chunks.length = 0;
      recording.resolve();
    }
  }
  function finish(): Promise<void> {
    const recording = capture;
    if (!recording) return Promise.resolve();
    if (recording.flushTimer) return recording.done;
    render('finishing', 'Finishing your video. Keep this page open.');
    recording.flushTimer = window.setTimeout(() => {
      recording.failed = true;
      complete(recording);
    }, flushLimit);
    try {
      if (recording.recorder.state !== 'inactive') recording.recorder.stop();
    } catch {
      recording.failed = true;
      complete(recording);
    }
    return recording.done;
  }

  render(state, hint);
  stop.onclick = () => void finish();
  function noteSaveRequested(message: string) {
    if (!current() || disposed || !url || state !== 'ready' || roomOpen) return;
    downloaded = true;
    render('ready', message);
  }
  save.onclick = () => noteSaveRequested('Download requested. Check Downloads or Files, then confirm it saved.');
  play.onclick = async () => {
    if (!current() || disposed || roomOpen || !url) return;
    if (playback.getAttribute('src') !== url) playback.src = url;
    playback.hidden = false;
    playbackNotice.textContent = '';
    try { await playback.play(); }
    catch { if (current() && !disposed && !roomOpen) playbackNotice.textContent = 'Could not play the copy here. Try downloading or opening Live in Safari.'; }
  };
  share.onclick = async () => {
    const file = localFile;
    if (!current() || disposed || roomOpen || !file || !supportsFileShare(file)) return;
    try {
      await navigator.share({files:[file]});
      if (localFile === file) noteSaveRequested('If you chose Save to Files, check that folder, then confirm it saved.');
    } catch (error) {
      if (current() && localFile === file && (!(error instanceof DOMException) || error.name !== 'AbortError')) {
        playbackNotice.textContent = 'The save menu could not open here. Try Download video.';
      }
    }
  };
  confirmSaved.onclick = () => {
    if (!current() || disposed || state !== 'ready' || !downloaded) return;
    render('saved', 'You confirmed the copy is saved. Nothing was uploaded.');
  };
  clear.onclick = () => {
    if (!current() || disposed || !url || !window.confirm('Discard the temporary copy from this page? A file you already downloaded stays on your device.')) return;
    release();
  };
  return {
    willRecord() { return Boolean(current() && !disposed && !roomOpen && choice.checked && format && !capture && !url); },
    beginHost() {
      roomOpen = true;
      resetPlayback();
      render(state, info.textContent || hint);
    },
    start(video: MediaStreamTrack, audio: MediaStreamTrack) {
      roomOpen = true;
      const optedIn = choice.checked;
      choice.checked = false;
      revealAfterEnd = false;
      render(state, info.textContent || hint);
      if (!current() || disposed || !optedIn || !format || capture || url) return;
      if (video.kind !== 'video' || audio.kind !== 'audio' || video.readyState !== 'live' || audio.readyState !== 'live') {
        render('failed', 'Camera or microphone was unavailable for this device copy. Your broadcast is unaffected.');
        return;
      }
      try {
        const recorder = new MediaRecorder(new MediaStream([video, audio]), {
          mimeType: format, videoBitsPerSecond: 1800000, audioBitsPerSecond: 96000
        });
        let resolve!: () => void;
        const done = new Promise<void>(yes => { resolve = yes; });
        const recording: Capture = {recorder,chunks:[],bytes:0,capped:false,failed:false,deadline:0,flushTimer:0,done,resolve};
        capture = recording;
        recorder.ondataavailable = event => {
          if (disposed || !current() || capture !== recording || !event.data.size) return;
          recording.bytes += event.data.size;
          if (recording.bytes > sizeLimit) {
            recording.chunks.length = 0;
            void finish();
            return;
          }
          recording.chunks.push(event.data);
          if (recording.bytes >= sizeLimit - 1024 * 1024) { recording.capped = true; void finish(); }
        };
        recorder.onerror = () => { recording.failed = true; void finish(); };
        recorder.onstop = () => complete(recording);
        recorder.start(1000);
        recording.deadline = window.setTimeout(() => { recording.capped = true; void finish(); }, durationLimit);
        render('recording', 'Recording your camera and mic on this device. Other participants are not included.');
      } catch {
        if (capture) { capture.failed = true; complete(capture); }
        render('failed', 'Device recording could not start. Your broadcast is unaffected.');
      }
    },
    end(reveal = false) {
      const endedRoom = roomOpen;
      roomOpen = false;
      revealAfterEnd ||= reveal;
      if (capture) return finish();
      render(state, endedRoom && state === 'ready' && !downloaded ? 'Video ready. Play it or save it before leaving. Nothing was uploaded.' : info.textContent || hint);
      if (reveal && state === 'ready' && panel.matches('dialog[open]')) save.focus();
      return Promise.resolve();
    },
    mayCloseStudio() {
      return !unsaved() || window.confirm('Your temporary video is not confirmed saved. Closing the studio keeps it only while you stay on this page. Close anyway?');
    },
    dispose() {
      disposed = true;
      const recording = capture;
      if (recording) {
        try { if (recording.recorder.state !== 'inactive') recording.recorder.stop(); } catch { /* cleanup is best-effort */ }
        complete(recording);
      }
      release();
    }
  };
}
