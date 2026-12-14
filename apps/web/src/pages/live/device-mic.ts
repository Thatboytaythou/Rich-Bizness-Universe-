/** Match the private iPhone check for solo opt-in recordings. Keep echo control
 * for co-hosts and leave ordinary broadcasts on their existing settings. */
export function hostMicOptions(recording: boolean, cohosts: boolean) {
  const soloRecording = recording && !cohosts;
  return { echoCancellation: !soloRecording, noiseSuppression: !soloRecording, autoGainControl: true };
}

export function enterDeviceCaptureAudioSession(enabled: boolean): () => void {
  if (!enabled) return () => {};
  try {
    const session = (navigator as Navigator & {audioSession?: {type: string}}).audioSession;
    if (!session) return () => {};
    const previous = session.type;
    session.type = 'play-and-record';
    return () => {
      try {
        if (session.type === 'play-and-record') session.type = previous;
      } catch { /* This browser does not expose session control. */ }
    };
  } catch {
    return () => {};
  }
}
