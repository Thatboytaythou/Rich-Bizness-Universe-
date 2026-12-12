// Keep only the host's outgoing tracks. This module does not own or stop those tracks.
const limit = 64 * 1024 * 1024;
const formats = ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];

export function bindDeviceCopy(panel: HTMLElement, current: () => boolean) {
  const choice = panel.querySelector<HTMLInputElement>('#liveRecordingEnabled')!;
  const info = panel.querySelector<HTMLElement>('#copyStatus')!;
  const stop = panel.querySelector<HTMLButtonElement>('#stopCopy')!;
  const save = panel.querySelector<HTMLAnchorElement>('#saveCopy')!;
  const clear = panel.querySelector<HTMLButtonElement>('#clearCopy')!;
  const upload = panel.querySelector<HTMLAnchorElement>('#uploadCopy')!;
  const format = typeof MediaRecorder === 'function' && typeof MediaRecorder.isTypeSupported === 'function'
    ? formats.find(type => MediaRecorder.isTypeSupported(type)) : undefined;
  const hint = format ? 'Optional. Only your camera and mic. Recording stops at 64 MB. Download before leaving.'
    : 'Local recording is unavailable in this browser. You can still go live.';
  let recorder: MediaRecorder | null = null;
  let url = '';
  let disposed = false;
  let roomOpen = false;
  const setChoice = () => { choice.disabled = !format || roomOpen || !!recorder || !!url; };
  const release = () => {
    if (url) URL.revokeObjectURL(url);
    url = '';
    save.removeAttribute('href');
    save.hidden = clear.hidden = upload.hidden = true;
    setChoice();
  };
  info.textContent = hint;
  setChoice();
  clear.onclick = () => {
    if (!url || !confirm('Remove the temporary copy? Download it first if you want to keep it.')) return;
    release();
    info.textContent = hint;
  };
  const finish = () => {
    if (recorder?.state === 'recording' || recorder?.state === 'paused') {
      recorder.stop();
      stop.hidden = true;
      info.textContent = 'Finishing your device copy…';
    }
  };
  stop.onclick = finish;
  function start(video: MediaStreamTrack, audio: MediaStreamTrack) {
    roomOpen = true;
    setChoice();
    if (!current() || disposed || !choice.checked || !format || recorder || url) return;
    choice.checked = false;
    const parts: Blob[] = [];
    let bytes = 0, capped = false, failed = false;
    try {
      const session = new MediaRecorder(new MediaStream([video, audio]), {
        mimeType: format, videoBitsPerSecond: 1800000, audioBitsPerSecond: 96000
      });
      recorder = session;
      session.ondataavailable = event => {
        if (disposed || !current() || !event.data.size) return;
        parts.push(event.data);
        bytes += event.data.size;
        if (bytes >= limit) { capped = true; finish(); }
      };
      session.onerror = () => { failed = true; finish(); };
      session.onstop = () => {
        if (disposed || !current() || session !== recorder) return;
        recorder = null;
        stop.hidden = true;
        if (!bytes || failed) {
          info.textContent = 'Device recording failed. No video was uploaded.';
          setChoice();
          return;
        }
        const mime = (session.mimeType || format).split(';')[0]!;
        const blob = new Blob(parts, {type: mime});
        parts.length = 0;
        url = URL.createObjectURL(blob);
        save.href = url;
        save.download = 'Rich-Bizness-' + new Date().toISOString().replace(/[:.]/g, '-') + (mime === 'video/mp4' ? '.mp4' : '.webm');
        save.hidden = clear.hidden = false;
        upload.hidden = roomOpen;
        info.textContent = (capped ? 'Size limit reached. ' : '') +
          'Device copy ready (' + (bytes / 1048576).toFixed(1) + ' MB). Download before leaving. Upload is optional.';
        setChoice();
      };
      session.start(1000);
      info.textContent = 'Recording your camera and mic on this device. No automatic upload.';
      stop.hidden = false;
    } catch {
      recorder = null;
      info.textContent = 'Recording could not start. Your live broadcast is unaffected.';
      setChoice();
    }
  }
  return {
    start,
    end() {
      roomOpen = false;
      finish();
      upload.hidden = !url;
      setChoice();
    },
    dispose() {
      disposed = true;
      finish();
      recorder = null;
      release();
    }
  };
}
