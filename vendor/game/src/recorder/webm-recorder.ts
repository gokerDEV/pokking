/**
 * Browser-native Canvas + WebAudio MediaRecorder Video Exporter.
 * Prefers universal H.264 + AAC MP4 when supported by the browser (Chrome 126+, Edge, Safari)
 * and falls back cleanly to WebM (VP9/VP8 + Opus) on browsers without native MP4 MediaRecorder.
 */

export interface VideoFormatInfo {
  mimeType: string;
  extension: "mp4" | "webm";
  label: "MP4" | "WebM";
}

export interface VideoRecordingHandle {
  stop: () => Promise<Blob>;
  mimeType: string;
  extension: "mp4" | "webm";
  label: "MP4" | "WebM";
}

export type WebMRecordingHandle = VideoRecordingHandle;

const MP4_CANDIDATES = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1.4D401E,mp4a.40.2",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4",
] as const;

const WEBM_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
] as const;

export function pickSupportedVideoFormat(preferMp4 = true): VideoFormatInfo {
  if (typeof MediaRecorder === "undefined") {
    return preferMp4
      ? { mimeType: "video/mp4", extension: "mp4", label: "MP4" }
      : { mimeType: "video/webm", extension: "webm", label: "WebM" };
  }
  const order = preferMp4
    ? [...MP4_CANDIDATES, ...WEBM_CANDIDATES]
    : [...WEBM_CANDIDATES, ...MP4_CANDIDATES];
  for (const mimeType of order) {
    if (MediaRecorder.isTypeSupported(mimeType)) {
      const isMp4 = mimeType.startsWith("video/mp4");
      return {
        mimeType,
        extension: isMp4 ? "mp4" : "webm",
        label: isMp4 ? "MP4" : "WebM",
      };
    }
  }
  return { mimeType: "video/webm", extension: "webm", label: "WebM" };
}

export function pickSupportedWebMMime(): string {
  return pickSupportedVideoFormat(false).mimeType;
}

export function startCanvasVideoRecording(
  canvas: HTMLCanvasElement,
  options?: {
    fps?: number;
    audioStream?: MediaStream | null;
    videoBitsPerSecond?: number;
    audioBitsPerSecond?: number;
    preferMp4?: boolean;
  },
): VideoRecordingHandle {
  const fps = options?.fps ?? 30;
  const preferMp4 = options?.preferMp4 ?? true;
  const format = pickSupportedVideoFormat(preferMp4);
  const videoStream = canvas.captureStream(fps);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  if (options?.audioStream) {
    tracks.push(...options.audioStream.getAudioTracks());
  }
  const combined = new MediaStream(tracks);
  const chunks: Blob[] = [];

  const recorderOpts: MediaRecorderOptions = {
    videoBitsPerSecond: options?.videoBitsPerSecond ?? 5_000_000,
    audioBitsPerSecond: options?.audioBitsPerSecond ?? 128_000,
  };
  if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(format.mimeType)) {
    recorderOpts.mimeType = format.mimeType;
  }

  const recorder = new MediaRecorder(combined, recorderOpts);
  const actualMime = recorder.mimeType || format.mimeType;
  const actualIsMp4 = actualMime.startsWith("video/mp4");

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  recorder.start(100);

  return {
    mimeType: actualMime,
    extension: actualIsMp4 ? "mp4" : "webm",
    label: actualIsMp4 ? "MP4" : "WebM",
    stop: () =>
      new Promise<Blob>((resolve, reject) => {
        const cleanup = () => {
          for (const t of videoStream.getVideoTracks()) {
            try {
              t.stop();
            } catch {
              // ignore
            }
          }
        };
        recorder.onerror = () => {
          cleanup();
          reject(new Error("MediaRecorder error"));
        };
        recorder.onstop = () => {
          cleanup();
          resolve(new Blob(chunks, { type: actualMime }));
        };
        if (recorder.state !== "inactive") {
          recorder.stop();
        } else {
          cleanup();
          resolve(new Blob(chunks, { type: actualMime }));
        }
      }),
  };
}

export function startCanvasWebMRecording(
  canvas: HTMLCanvasElement,
  options?: { fps?: number; audioStream?: MediaStream | null; videoBitsPerSecond?: number },
): WebMRecordingHandle {
  return startCanvasVideoRecording(canvas, { ...options, preferMp4: false });
}
