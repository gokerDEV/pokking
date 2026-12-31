/**
 * Browser-native Canvas + WebAudio MediaRecorder WebM Exporter.
 */

export interface WebMRecordingHandle {
  stop: () => Promise<Blob>;
}

export function pickSupportedWebMMime(): string {
  if (typeof MediaRecorder === "undefined") return "video/webm";
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "video/webm";
}

export function startCanvasWebMRecording(
  canvas: HTMLCanvasElement,
  options?: { fps?: number; audioStream?: MediaStream | null; videoBitsPerSecond?: number },
): WebMRecordingHandle {
  const fps = options?.fps ?? 30;
  const videoStream = canvas.captureStream(fps);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  if (options?.audioStream) {
    tracks.push(...options.audioStream.getAudioTracks());
  }
  const combined = new MediaStream(tracks);
  const mimeType = pickSupportedWebMMime();
  const chunks: Blob[] = [];

  const recorder = new MediaRecorder(combined, {
    mimeType,
    videoBitsPerSecond: options?.videoBitsPerSecond ?? 4_500_000,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  recorder.start(100);

  return {
    stop: () =>
      new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error("MediaRecorder error"));
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType }));
        };
        if (recorder.state !== "inactive") {
          recorder.stop();
        } else {
          resolve(new Blob(chunks, { type: mimeType }));
        }
      }),
  };
}
