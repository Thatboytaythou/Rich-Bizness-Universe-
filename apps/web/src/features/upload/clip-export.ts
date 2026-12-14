import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat } from 'mediabunny';

export async function readClipDuration(file: File, signal: AbortSignal): Promise<number> {
  signal.throwIfAborted();
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const dispose = () => input.dispose();
  signal.addEventListener('abort', dispose, { once: true });
  try { return await input.computeDuration(); }
  finally { signal.removeEventListener('abort', dispose); dispose(); }
}

export async function exportClip(file: File, start: number, end: number, signal: AbortSignal, progress: (value: number) => void): Promise<File> {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  try {
    signal.throwIfAborted();
    const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
    if (!video) throw new Error('This file has no readable video track.');
    const [width, height] = await Promise.all([video.getDisplayWidth(), video.getDisplayHeight()]);
    const scale = Math.min(1, 1920 / Math.max(width, height), 1080 / Math.min(width, height));
    const even = (n: number) => Math.max(2, Math.floor(n * scale / 2) * 2);
    for (const mp4 of [true, false]) {
      signal.throwIfAborted();
      const target = new BufferTarget();
      const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target });
      const conversion = await Conversion.init({
        input, output, tracks: 'primary', tags: {}, copy: false, trim: { start, end },
        video: { width: even(width), height: even(height), fit: 'contain', frameRate: 30, quality: QUALITY_HIGH, codec: mp4 ? 'avc' : 'vp8', allowTransformationMetadata: false },
        audio: { codec: mp4 ? 'aac' : 'opus' },
      });
      signal.throwIfAborted();
      if (!conversion.isValid || !conversion.utilizedTracks.includes(video) || (audio && !conversion.utilizedTracks.includes(audio))) continue;
      const cancel = () => { void conversion.cancel().catch(() => undefined); };
      signal.addEventListener('abort', cancel, { once: true });
      try {
        conversion.onProgress = progress;
        await conversion.execute();
        signal.throwIfAborted();
        if (!target.buffer?.byteLength) throw new Error('Could not make a playable cut.');
        return new File([target.buffer], file.name.replace(/\.[^.]+$/, '') + '-trimmed.' + (mp4 ? 'mp4' : 'webm'), { type: mp4 ? 'video/mp4' : 'video/webm' });
      } finally { signal.removeEventListener('abort', cancel); }
    }
    throw new Error('This device can’t export this video format with its original sound.');
  } finally { input.dispose(); }
}
