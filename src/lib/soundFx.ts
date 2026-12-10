// Zero-asset Web Audio API synthesizer for playful EYEZMAZE GROW-style sound effects

class GrowSoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = "sine",
    volume = 0.08,
    delay = 0,
    slideTo?: number
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Cute marimba pop when placing a panel */
  playPop() {
    this.playTone(360, 0.12, "triangle", 0.1, 0, 560);
    this.playTone(720, 0.09, "sine", 0.05, 0.04);
  }

  /** Ascending GROW chime when a biome levels up */
  playLevelUp() {
    this.playTone(523.25, 0.13, "triangle", 0.08, 0); // C5
    this.playTone(659.25, 0.13, "triangle", 0.08, 0.08); // E5
    this.playTone(783.99, 0.22, "sine", 0.09, 0.16); // G5
  }

  /** Sparkling fanfare chord on MAX / Complete */
  playMaxFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.36, "triangle", 0.075, i * 0.07);
    });
  }

  /** Crisp tiny camera click when clicking a landmark */
  playShutter() {
    this.playTone(1200, 0.035, "square", 0.025, 0, 420);
    this.playTone(880, 0.05, "sine", 0.04, 0.045, 1180);
  }
}

export const growSound = new GrowSoundEngine();
