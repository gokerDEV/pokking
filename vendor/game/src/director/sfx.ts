/**
 * Zero-dependency Web Audio procedural cartoon SFX synthesizer.
 * Supports optional routing into a MediaStreamAudioDestinationNode for WebM export!
 */

import type { WorldEvent } from "../types";

export class CartoonSfx {
  private ctx: AudioContext | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;
  private keepAliveNode: ConstantSourceNode | null = null;
  private activeVoice: HTMLAudioElement | null = null;
  private activeBufferSource: AudioBufferSourceNode | null = null;
  muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  getRecordingStream(): MediaStream | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (!this.mediaDest) {
      this.mediaDest = ctx.createMediaStreamDestination();
      // Keep-alive silent signal ensures continuous AAC/Opus audio frames during MP4/WebM recording
      try {
        const silent = ctx.createConstantSource();
        silent.offset.value = 0;
        const zeroGain = ctx.createGain();
        zeroGain.gain.value = 0;
        silent.connect(zeroGain);
        zeroGain.connect(this.mediaDest);
        silent.start();
        this.keepAliveNode = silent;
        void this.keepAliveNode;
      } catch {
        // Ignore if ConstantSourceNode is unavailable
      }
    }
    return this.mediaDest.stream;
  }

  /** Decodes raw MP3/WAV/OGG bytes into a sample-accurate Web Audio AudioBuffer. */
  async decodeAudioBuffer(data: ArrayBuffer): Promise<AudioBuffer | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    try {
      // Slice creates a fresh copy because decodeAudioData detaches its input buffer
      return await ctx.decodeAudioData(data.slice(0));
    } catch {
      return null;
    }
  }

  /**
   * Plays a pre-decoded voice AudioBuffer with zero latency, routing to both
   * speakers (unless muted) and the active MP4/WebM MediaStream recording track!
   */
  playAudioBuffer(buffer: AudioBuffer, onEnded?: () => void): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopVoice();
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    if (!this.muted) {
      src.connect(ctx.destination);
    }
    if (this.mediaDest) {
      src.connect(this.mediaDest);
    }
    this.activeBufferSource = src;
    src.onended = () => {
      if (this.activeBufferSource === src) {
        this.activeBufferSource = null;
      }
      onEnded?.();
    };
    src.start(0);
  }

  playEvent(event: WorldEvent): void {
    if (event.type === "talk" && event.audioUrl) {
      this.playVoice(
        event.audioUrl,
        event.onAudioLoadedDurationSec,
        event.onAudioEnded,
      );
      return;
    }
    this.play(event.type);
  }

  stopVoice(): void {
    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.onended = null;
        this.activeBufferSource.stop();
        this.activeBufferSource.disconnect();
      } catch {
        // ignore
      }
      this.activeBufferSource = null;
    }
    if (this.activeVoice) {
      try {
        this.activeVoice.pause();
        this.activeVoice.currentTime = 0;
      } catch {
        // ignore
      }
      this.activeVoice = null;
    }
  }

  /**
   * Plays a voice audio file synced to a speech bubble & routes it into
   * the Web Audio recording stream so WebM exports include spoken dialogue!
   */
  playVoice(
    url: string,
    onDurationSec?: (sec: number) => void,
    onEnded?: () => void,
  ): void {
    if (typeof window === "undefined" || typeof Audio === "undefined") return;
    this.stopVoice();
    try {
      const audio = new Audio(url);
      this.activeVoice = audio;
      audio.crossOrigin = "anonymous";
      audio.muted = this.muted;
      audio.addEventListener("loadedmetadata", () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          onDurationSec?.(audio.duration);
        }
      });
      audio.addEventListener("ended", () => {
        if (this.activeVoice === audio) this.activeVoice = null;
        onEnded?.();
      });
      audio.addEventListener("error", () => {
        // Gracefully fall back to synth blip if audio file is missing
        this.play("talk");
      });

      const ctx = this.ensureContext();
      if (ctx) {
        try {
          const srcNode = ctx.createMediaElementSource(audio);
          srcNode.connect(ctx.destination);
          if (this.mediaDest) srcNode.connect(this.mediaDest);
        } catch {
          // Element plays directly through browser audio output
        }
      }
      void audio.play().catch(() => this.play("talk"));
    } catch {
      this.play("talk");
    }
  }

  play(type: WorldEvent["type"]): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (this.mediaDest) gain.connect(this.mediaDest);

    switch (type) {
      case "poke":
        osc.type = "triangle";
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.08);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.095);
        break;
      case "poke_hit":
        osc.type = "square";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.11);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.125);
        break;
      case "jump":
        osc.type = "sine";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(560, now + 0.14);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
        break;
      case "stomp":
        osc.type = "triangle";
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.1);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.start(now);
        osc.stop(now + 0.12);
        break;
      case "hurt":
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(85, now + 0.18);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.21);
        break;
      case "talk":
        osc.type = "triangle";
        osc.frequency.setValueAtTime(360 + Math.random() * 140, now);
        osc.frequency.exponentialRampToValueAtTime(460, now + 0.05);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.065);
        break;
      case "shoot":
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.09);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.11);
        break;
      case "chapter_fail":
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(90, now + 0.32);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.36);
        break;
      case "pickup":
        osc.type = "triangle";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(660, now + 0.06);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.19);
        break;
      case "heal":
        osc.type = "sine";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(660, now + 0.14);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
        break;
      case "relic_pickup":
      case "crown_pickup":
        osc.type = "triangle";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.08);
        osc.frequency.setValueAtTime(783.99, now + 0.16);
        osc.frequency.setValueAtTime(1046.5, now + 0.24);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        osc.start(now);
        osc.stop(now + 0.44);
        break;
      case "extra_attempt":
        osc.type = "sine";
        osc.frequency.setValueAtTime(523.25, now);
        osc.frequency.setValueAtTime(659.25, now + 0.07);
        osc.frequency.setValueAtTime(783.99, now + 0.14);
        osc.frequency.setValueAtTime(1046.5, now + 0.21);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.35);
        break;
      case "enemy_down":
      case "chapter_clear":
        osc.type = "triangle";
        osc.frequency.setValueAtTime(392, now);
        osc.frequency.setValueAtTime(523.25, now + 0.09);
        osc.frequency.setValueAtTime(659.25, now + 0.18);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.36);
        break;
    }
  }
}
