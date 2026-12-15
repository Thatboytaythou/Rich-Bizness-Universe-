import type { CaptionCue, ClipRange } from "./clip-editor";
import { drawCaption } from "./clip-caption-paint";
import { ALL_FORMATS, AudioBufferSink, AudioBufferSource, CanvasSink, CanvasSource, canEncodeAudio, canEncodeVideo, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat } from 'mediabunny';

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

// Export gaps as one contiguous timeline. Decode only retained ranges, keeping
// the source orientation and copying audio to sample-accurate destination offsets.
export async function exportJoinedClip(file: File, ranges: readonly ClipRange[], signal: AbortSignal, progress: (value: number) => void, captions: readonly CaptionCue[] = [], flip = false): Promise<File> {
  const total = ranges.reduce((n, part) => n + part.end - part.start, 0);
  if (ranges.length < (captions.length || flip ? 1 : 2) || ranges.length > 16 || !Number.isFinite(total) || total < 0.5 || total > 60.001 ||
      ranges.some(({ start, end }, i) => !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || (start < (ranges[i - 1]?.end ?? 0)))) {
    throw new Error('Choose valid segments totaling 60 seconds or less.');
  }
  signal.throwIfAborted();
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const dispose = () => input.dispose();
  signal.addEventListener('abort', dispose, { once: true });
  try {
    const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
    if (!video || !await video.canDecode()) throw new Error('This device can’t read that video track.');
    if (audio && !await audio.canDecode()) throw new Error('This device can’t read the original sound.');
    const [w, h, firstFrame] = await Promise.all([video.getDisplayWidth(), video.getDisplayHeight(), video.getFirstTimestamp()]);
    const scale = Math.min(1, 1920 / Math.max(w, h), 1080 / Math.min(w, h));
    const even = (n: number) => Math.max(2, Math.floor(n * scale / 2) * 2);
    const width = even(w), height = even(h), fps = 30;
    const sink = new CanvasSink(video, { width, height, fit: 'contain', poolSize: 2 });
    const sampleRate = audio ? await audio.getSampleRate() : 0, channels = audio ? await audio.getNumberOfChannels() : 0;
    const audioSink = audio ? new AudioBufferSink(audio) : null;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('This device can’t render the joined video.');

    for (const mp4 of [true, false]) {
      signal.throwIfAborted();
      const vCodec = mp4 ? 'avc' : 'vp8', aCodec = mp4 ? 'aac' : 'opus';
      if (!await canEncodeVideo(vCodec, { width, height, frameRate: fps, quality: QUALITY_HIGH }) ||
          (audio && !await canEncodeAudio(aCodec, { sampleRate, numberOfChannels: channels, quality: QUALITY_HIGH }))) continue;
      const target = new BufferTarget();
      const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target });
      const frames = new CanvasSource(canvas, { codec: vCodec, quality: QUALITY_HIGH });
      const sound = audioSink ? new AudioBufferSource({ codec: aCodec, quality: QUALITY_HIGH }) : null;
      output.addVideoTrack(frames);
      if (sound) output.addAudioTrack(sound);
      const work = new AbortController();
      const cancel = () => { work.abort(); void output.cancel().catch(() => undefined); };
      signal.addEventListener('abort', cancel, { once: true });
      try {
        signal.throwIfAborted();
        await output.start();
        const runVideo = async () => {
          let offset = 0;
          for (const { start, end } of ranges) {
            const length = end - start;
            const indexes = Math.ceil(length * fps - 1e-6);
            const timestamps = Array.from({ length: indexes }, (_, i) => Math.max(firstFrame, start + i / fps));
            let i = 0;
            for await (const decoded of sink.canvasesAtTimestamps(timestamps)) {
              work.signal.throwIfAborted();
              if (!decoded) throw new Error('A kept segment has no readable frames.');
              if (flip) {
                ctx.save();
                ctx.translate(width, 0);
                ctx.scale(-1, 1);
                ctx.drawImage(decoded.canvas, 0, 0);
                ctx.restore();
              } else ctx.drawImage(decoded.canvas, 0, 0);
              const timestamp = offset + i / fps;
              const cue = captions.find(cue => timestamp >= cue.start && timestamp < cue.end);
              if (cue) drawCaption(ctx, width, height, cue.text, cue.look);
              await frames.add(offset + i / fps, Math.min(1 / fps, length - i / fps));
              progress(Math.min(0.99, (offset + ++i / fps) / total));
            }
            offset += length;
          }
          frames.close();
        };
        const runAudio = async () => {
          if (!audioSink || !sound) return;
          let offset = 0;
          for (const { start, end } of ranges) {
            const length = end - start;
            const count = Math.round((offset + length) * sampleRate) - Math.round(offset * sampleRate);
            const data = new AudioBuffer({ length: count, sampleRate, numberOfChannels: channels });
            let writtenThrough = 0;
            // Include the packet that overlaps the left cut edge. Zeroes remain
            // only where the original track genuinely had no samples.
            const leading = await audioSink.getBuffer(start);
            const copy = ({ buffer, timestamp }: NonNullable<typeof leading>) => {
              work.signal.throwIfAborted();
              if (buffer.sampleRate !== sampleRate || buffer.numberOfChannels !== channels) throw new Error('Original audio changes format within this clip.');
              const at = Math.round((timestamp - start) * sampleRate);
              const dest = Math.max(writtenThrough, at, 0);
              const take = Math.min(count, at + buffer.length) - dest;
              if (take <= 0) return;
              for (let ch = 0; ch < channels; ch++) data.copyToChannel(buffer.getChannelData(ch).subarray(dest - at, dest - at + take), ch, dest);
              writtenThrough = dest + take;
            };
            if (leading) copy(leading);
            for await (const item of audioSink.buffers(start, end)) copy(item);
            // Send bounded chunks rather than one large allocation to the encoder.
            for (let i = 0; i < count; i += sampleRate) {
              work.signal.throwIfAborted();
              const size = Math.min(sampleRate, count - i);
              const block = new AudioBuffer({ length: size, sampleRate, numberOfChannels: channels });
              for (let ch = 0; ch < channels; ch++) block.copyToChannel(data.getChannelData(ch).subarray(i, i + size), ch);
              await sound.add(block);
            }
            offset += length;
          }
          sound.close();
        };
        const tasks = [runVideo(), runAudio()].map(task => task.catch(error => { cancel(); throw error; }));
        const results = await Promise.allSettled(tasks);
        if (results.some(result => result.status === 'rejected')) throw new Error('Couldn’t join the video with its original sound.');
        signal.throwIfAborted();
        await output.finalize();
        signal.throwIfAborted();
        if (!target.buffer?.byteLength) throw new Error('Couldn’t make a playable edit.');
        progress(1);
        const extension = mp4 ? 'mp4' : 'webm';
        return new File([target.buffer], file.name.replace(/\.[^.]+$/, '') + (captions.length ? '-captioned.' : '-edited.') + extension, { type: 'video/' + extension });
      } catch {
        await output.cancel().catch(() => undefined);
        signal.throwIfAborted();
      } finally { signal.removeEventListener('abort', cancel); }
    }
    throw new Error('This device can’t join this video format with its original sound.');
  } finally { signal.removeEventListener('abort', dispose); input.dispose(); }
}
