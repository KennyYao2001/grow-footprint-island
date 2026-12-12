// Zero-asset Web Audio API synthesizer for playful EYEZMAZE GROW Island SFX + dynamic 16-bar chiptune-toybox BGM

// MIDI note number -> frequency in Hz
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 16-bar cheerful G-Major progression (120 BPM, 16th-note grid = 256 steps, ~32s loop)
// Inspired by 2007 EYEZMAZE GROW Island: bright Japanese toybox chiptune-pop that evolves with island level!
interface BarHarmony {
  bassRoot: number; // MIDI
  bassFifth: number; // MIDI
  chord: number[]; // MIDI voicing for bouncy marimba stabs
  sparkle: number[]; // High glockenspiel notes unlocked at high island levels
}

const BARS: BarHarmony[] = [
  // Section A (Bars 1-8): Curious & Sunny Island Discovery
  { bassRoot: 43, bassFifth: 50, chord: [55, 59, 62], sparkle: [79, 83, 86, 83] }, // G
  { bassRoot: 42, bassFifth: 50, chord: [54, 57, 62], sparkle: [78, 81, 86, 81] }, // D/F#
  { bassRoot: 40, bassFifth: 47, chord: [55, 59, 62], sparkle: [76, 79, 83, 79] }, // Em7
  { bassRoot: 47, bassFifth: 54, chord: [54, 59, 62], sparkle: [74, 78, 83, 78] }, // Bm7
  { bassRoot: 48, bassFifth: 55, chord: [55, 60, 64], sparkle: [76, 79, 84, 79] }, // Cmaj7
  { bassRoot: 47, bassFifth: 55, chord: [55, 59, 62], sparkle: [74, 79, 83, 79] }, // G/B
  { bassRoot: 45, bassFifth: 52, chord: [55, 57, 60], sparkle: [76, 79, 81, 79] }, // Am7
  { bassRoot: 50, bassFifth: 45, chord: [54, 57, 60], sparkle: [78, 81, 84, 86] }, // D7

  // Section B (Bars 9-16): Uplifting Building Adventure & Warm Resolution
  { bassRoot: 48, bassFifth: 55, chord: [55, 60, 64], sparkle: [79, 84, 88, 84] }, // Cmaj7
  { bassRoot: 50, bassFifth: 57, chord: [57, 62, 66], sparkle: [81, 86, 90, 86] }, // D6
  { bassRoot: 47, bassFifth: 54, chord: [54, 59, 62], sparkle: [78, 83, 86, 83] }, // Bm7
  { bassRoot: 40, bassFifth: 47, chord: [55, 59, 64], sparkle: [76, 79, 83, 88] }, // Em7
  { bassRoot: 45, bassFifth: 52, chord: [55, 57, 60], sparkle: [76, 81, 84, 81] }, // Am7
  { bassRoot: 50, bassFifth: 45, chord: [54, 57, 62], sparkle: [78, 81, 86, 81] }, // D7
  { bassRoot: 43, bassFifth: 50, chord: [55, 59, 62], sparkle: [79, 83, 86, 91] }, // G
  { bassRoot: 50, bassFifth: 43, chord: [55, 59, 62], sparkle: [79, 81, 83, 86] }, // G -> D pickup
];

interface MelodyEvent {
  step: number; // 0..255 (16 steps per bar)
  midi: number;
  len: number; // in 16th steps
  accent?: number; // 0.7..1.2
}

// Catchy, playful 16-bar melody crafted in the nostalgic EYEZMAZE GROW Island Flash toy-game spirit
const MELODY: MelodyEvent[] = [
  // Bar 1 (G): bouncy opening hook
  { step: 0, midi: 74, len: 2, accent: 1.05 }, // D5
  { step: 2, midi: 79, len: 2, accent: 1.1 },  // G5
  { step: 4, midi: 78, len: 2, accent: 0.95 }, // F#5
  { step: 6, midi: 79, len: 2, accent: 1.05 }, // G5
  { step: 8, midi: 83, len: 3, accent: 1.12 }, // B5
  { step: 11, midi: 81, len: 1, accent: 0.9 }, // A5
  { step: 12, midi: 79, len: 2, accent: 1.0 }, // G5
  { step: 14, midi: 74, len: 2, accent: 0.9 }, // D5

  // Bar 2 (D/F#): cheerful answer
  { step: 16, midi: 76, len: 2, accent: 1.05 }, // E5
  { step: 18, midi: 78, len: 2, accent: 1.0 },  // F#5
  { step: 20, midi: 81, len: 4, accent: 1.1 },  // A5
  { step: 24, midi: 78, len: 2, accent: 0.95 }, // F#5
  { step: 26, midi: 74, len: 2, accent: 0.9 },  // D5
  { step: 28, midi: 76, len: 2, accent: 0.95 }, // E5
  { step: 30, midi: 78, len: 2, accent: 1.0 },  // F#5

  // Bar 3 (Em7): curious hop
  { step: 32, midi: 79, len: 2, accent: 1.05 }, // G5
  { step: 34, midi: 76, len: 2, accent: 0.95 }, // E5
  { step: 36, midi: 79, len: 2, accent: 1.0 },  // G5
  { step: 38, midi: 83, len: 2, accent: 1.1 },  // B5
  { step: 40, midi: 81, len: 3, accent: 1.05 }, // A5
  { step: 43, midi: 79, len: 1, accent: 0.9 },  // G5
  { step: 44, midi: 76, len: 3, accent: 0.95 }, // E5

  // Bar 4 (Bm7): playful syncopated bounce
  { step: 48, midi: 74, len: 2, accent: 1.0 },  // D5
  { step: 50, midi: 78, len: 2, accent: 1.0 },  // F#5
  { step: 52, midi: 79, len: 2, accent: 1.05 }, // G5
  { step: 54, midi: 78, len: 2, accent: 0.95 }, // F#5
  { step: 56, midi: 74, len: 4, accent: 1.0 },  // D5
  { step: 62, midi: 71, len: 2, accent: 0.9 },  // B4 pickup

  // Bar 5 (Cmaj7): warm sunny lift
  { step: 64, midi: 72, len: 2, accent: 1.05 }, // C5
  { step: 66, midi: 76, len: 2, accent: 1.0 },  // E5
  { step: 68, midi: 79, len: 3, accent: 1.12 }, // G5
  { step: 71, midi: 76, len: 1, accent: 0.9 },  // E5
  { step: 72, midi: 79, len: 2, accent: 1.05 }, // G5
  { step: 74, midi: 84, len: 3, accent: 1.15 }, // C6
  { step: 78, midi: 83, len: 2, accent: 1.0 },  // B5

  // Bar 6 (G/B): tumbling toy steps
  { step: 80, midi: 79, len: 2, accent: 1.05 }, // G5
  { step: 82, midi: 74, len: 2, accent: 0.95 }, // D5
  { step: 84, midi: 79, len: 2, accent: 1.0 },  // G5
  { step: 86, midi: 83, len: 2, accent: 1.1 },  // B5
  { step: 88, midi: 79, len: 4, accent: 1.0 },  // G5
  { step: 92, midi: 76, len: 2, accent: 0.95 }, // E5
  { step: 94, midi: 74, len: 2, accent: 0.95 }, // D5

  // Bar 7 (Am7): mischievous waltz-hop
  { step: 96, midi: 72, len: 2, accent: 1.0 },  // C5
  { step: 98, midi: 74, len: 2, accent: 1.0 },  // D5
  { step: 100, midi: 76, len: 2, accent: 1.05 }, // E5
  { step: 102, midi: 79, len: 2, accent: 1.1 },  // G5
  { step: 104, midi: 76, len: 2, accent: 1.0 },  // E5
  { step: 106, midi: 72, len: 2, accent: 0.95 }, // C5
  { step: 108, midi: 76, len: 4, accent: 1.0 },  // E5

  // Bar 8 (D7): bright cadence into Section B
  { step: 112, midi: 74, len: 2, accent: 1.05 }, // D5
  { step: 114, midi: 78, len: 2, accent: 1.05 }, // F#5
  { step: 116, midi: 81, len: 3, accent: 1.12 }, // A5
  { step: 120, midi: 79, len: 2, accent: 1.0 },  // G5
  { step: 122, midi: 78, len: 2, accent: 0.95 }, // F#5
  { step: 124, midi: 74, len: 2, accent: 0.95 }, // D5
  { step: 126, midi: 76, len: 2, accent: 1.0 },  // E5

  // Bar 9 (Cmaj7): Section B — soaring discovery theme!
  { step: 128, midi: 79, len: 3, accent: 1.12 }, // G5
  { step: 131, midi: 81, len: 1, accent: 0.95 }, // A5
  { step: 132, midi: 84, len: 2, accent: 1.15 }, // C6
  { step: 134, midi: 83, len: 2, accent: 1.05 }, // B5
  { step: 136, midi: 79, len: 2, accent: 1.0 },  // G5
  { step: 138, midi: 76, len: 2, accent: 0.95 }, // E5
  { step: 140, midi: 79, len: 4, accent: 1.05 }, // G5

  // Bar 10 (D6): sparkling climb
  { step: 144, midi: 81, len: 2, accent: 1.1 },  // A5
  { step: 146, midi: 78, len: 2, accent: 1.0 },  // F#5
  { step: 148, midi: 81, len: 2, accent: 1.08 }, // A5
  { step: 150, midi: 86, len: 2, accent: 1.15 }, // D6
  { step: 152, midi: 84, len: 2, accent: 1.08 }, // C6
  { step: 154, midi: 83, len: 2, accent: 1.05 }, // B5
  { step: 156, midi: 81, len: 3, accent: 1.0 },  // A5

  // Bar 11 (Bm7): gentle cascade
  { step: 160, midi: 83, len: 2, accent: 1.1 },  // B5
  { step: 162, midi: 81, len: 2, accent: 1.0 },  // A5
  { step: 164, midi: 78, len: 2, accent: 1.0 },  // F#5
  { step: 166, midi: 74, len: 2, accent: 0.95 }, // D5
  { step: 168, midi: 78, len: 2, accent: 1.0 },  // F#5
  { step: 170, midi: 83, len: 4, accent: 1.1 },  // B5

  // Bar 12 (Em7): playful echo
  { step: 176, midi: 79, len: 2, accent: 1.05 }, // G5
  { step: 178, midi: 76, len: 2, accent: 0.95 }, // E5
  { step: 180, midi: 83, len: 2, accent: 1.1 },  // B5
  { step: 182, midi: 81, len: 2, accent: 1.05 }, // A5
  { step: 184, midi: 79, len: 4, accent: 1.05 }, // G5
  { step: 188, midi: 76, len: 2, accent: 0.95 }, // E5
  { step: 190, midi: 79, len: 2, accent: 1.0 },  // G5

  // Bar 13 (Am7): building momentum
  { step: 192, midi: 81, len: 2, accent: 1.08 }, // A5
  { step: 194, midi: 79, len: 2, accent: 1.0 },  // G5
  { step: 196, midi: 76, len: 2, accent: 0.98 }, // E5
  { step: 198, midi: 72, len: 2, accent: 0.95 }, // C5
  { step: 200, midi: 76, len: 2, accent: 1.0 },  // E5
  { step: 202, midi: 79, len: 2, accent: 1.05 }, // G5
  { step: 204, midi: 81, len: 4, accent: 1.1 },  // A5

  // Bar 14 (D7): classic GROW pre-finale bounce
  { step: 208, midi: 81, len: 2, accent: 1.05 }, // A5
  { step: 210, midi: 78, len: 2, accent: 1.0 },  // F#5
  { step: 212, midi: 74, len: 2, accent: 0.98 }, // D5
  { step: 214, midi: 78, len: 2, accent: 1.02 }, // F#5
  { step: 216, midi: 81, len: 2, accent: 1.08 }, // A5
  { step: 218, midi: 84, len: 2, accent: 1.12 }, // C6
  { step: 220, midi: 83, len: 2, accent: 1.08 }, // B5
  { step: 222, midi: 81, len: 2, accent: 1.05 }, // A5

  // Bar 15 (G): happy home resolution!
  { step: 224, midi: 79, len: 4, accent: 1.15 }, // G5
  { step: 228, midi: 74, len: 2, accent: 0.95 }, // D5
  { step: 230, midi: 79, len: 2, accent: 1.05 }, // G5
  { step: 232, midi: 83, len: 4, accent: 1.12 }, // B5
  { step: 236, midi: 79, len: 4, accent: 1.0 },  // G5

  // Bar 16 (G -> turnaround): cute rhythmic loop-back flourish
  { step: 240, midi: 86, len: 2, accent: 1.12 }, // D6
  { step: 242, midi: 83, len: 2, accent: 1.02 }, // B5
  { step: 244, midi: 79, len: 2, accent: 1.0 },  // G5
  { step: 246, midi: 74, len: 2, accent: 0.95 }, // D5
  { step: 248, midi: 76, len: 2, accent: 0.95 }, // E5
  { step: 250, midi: 78, len: 2, accent: 1.0 },  // F#5
  { step: 252, midi: 79, len: 2, accent: 1.05 }, // G5
  { step: 254, midi: 76, len: 2, accent: 0.95 }, // E5 pickup into D5
];

const MELODY_BY_STEP = new Map<number, MelodyEvent>();
for (const ev of MELODY) {
  MELODY_BY_STEP.set(ev.step, ev);
}

class GrowSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public enabled = true;
  private bgmWanted = true;
  private bgmPlaying = false;
  private tabHidden = false;
  private islandLevel = 0;

  // Lookahead scheduler state
  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;

  private readonly STEP_SEC = 60 / 120 / 4; // 120 BPM, 16th note = 0.125s

  private getCtx(forceCreate = false): AudioContext | null {
    if (!forceCreate && !this.enabled) return null;
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    return this.ctx;
  }

  private ensureMasterGain(ctx: AudioContext): GainNode {
    if (this.masterGain) return this.masterGain;
    const mg = ctx.createGain();
    mg.gain.setValueAtTime(this.enabled ? 1.0 : 0.0001, ctx.currentTime);
    mg.connect(ctx.destination);
    this.masterGain = mg;
    return mg;
  }

  private ensureBgmBus(ctx: AudioContext): GainNode {
    if (this.bgmBus) return this.bgmBus;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);

    // Warm lowpass filter so chiptune voices sound velvety like a Japanese toy diorama
    const warmth = ctx.createBiquadFilter();
    warmth.type = "lowpass";
    warmth.frequency.setValueAtTime(4800, ctx.currentTime);
    warmth.Q.setValueAtTime(0.6, ctx.currentTime);

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-16, ctx.currentTime);
    comp.ratio.setValueAtTime(3, ctx.currentTime);

    bus.connect(warmth);
    warmth.connect(comp);
    comp.connect(this.ensureMasterGain(ctx));
    this.bgmBus = bus;

    // Pre-build short noise buffer for crisp toy shaker percussion
    const bufLen = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;

    return bus;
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
    if (!ctx || !this.enabled) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    const master = this.ensureMasterGain(ctx);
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
    gain.connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // =========================================================================
  // INTERACTIVE GROW ISLAND BGM ENGINE
  // =========================================================================

  /** Dynamic BGM arrangement grows richer as the island levels up (just like original GROW Island!) */
  setBgmLevel(totalLevel: number) {
    this.islandLevel = Math.max(0, totalLevel);
  }

  setMasterEnabled(on: boolean) {
    this.enabled = on;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(on ? 1.0 : 0.0001, now, 0.015);
    }
    if (!on) {
      this.pauseBgmInternal();
    } else if (this.bgmWanted && !this.tabHidden) {
      this.startBgm();
    }
  }

  setTabHidden(hidden: boolean) {
    this.tabHidden = hidden;
    if (hidden) {
      this.pauseBgmInternal();
    } else if (this.enabled && this.bgmWanted) {
      this.startBgm();
    }
  }

  /** Toggle BGM on/off (returns new playing state) */
  toggleBgm(): boolean {
    if (this.bgmPlaying) {
      this.bgmWanted = false;
      this.pauseBgmInternal();
      return false;
    }
    this.bgmWanted = true;
    if (!this.enabled) {
      this.enabled = true;
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(1.0, now, 0.015);
      }
    }
    this.startBgm();
    return this.isBgmRunning();
  }

  isBgmRunning(): boolean {
    return this.bgmPlaying && this.enabled && this.bgmWanted;
  }

  isBgmWanted(): boolean {
    return this.bgmWanted;
  }

  /** Call inside any user interaction to smoothly unlock & start BGM if user wants music on */
  startBgm() {
    if (!this.enabled || !this.bgmWanted || this.tabHidden) return;
    const ctx = this.getCtx(true);
    if (!ctx) return;

    const beginPlayback = () => {
      if (!this.enabled || !this.bgmWanted || this.tabHidden) return;
      const master = this.ensureMasterGain(ctx);
      const bus = this.ensureBgmBus(ctx);
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(1.0, now, 0.02);

      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
      bus.gain.linearRampToValueAtTime(0.55, now + 0.35);

      if (this.bgmPlaying) return;
      this.bgmPlaying = true;
      this.nextStepTime = now + 0.06;
      this.schedulerId = window.setInterval(() => this.schedulerTick(), 40);
    };

    if (ctx.state === "suspended") {
      // Mark playing synchronously so UI state updates immediately, then start scheduling once resumed
      this.bgmPlaying = true;
      ctx
        .resume()
        .then(() => {
          // Reset playing flag cleanly so beginPlayback initializes timer with fresh ctx.currentTime
          this.bgmPlaying = false;
          beginPlayback();
        })
        .catch(() => {
          this.bgmPlaying = false;
        });
    } else {
      beginPlayback();
    }
  }

  stopBgm() {
    this.bgmWanted = false;
    this.pauseBgmInternal();
  }

  private pauseBgmInternal() {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.bgmPlaying = false;
    if (this.ctx && this.bgmBus) {
      const now = this.ctx.currentTime;
      this.bgmBus.gain.cancelScheduledValues(now);
      this.bgmBus.gain.setTargetAtTime(0.0001, now, 0.02);
    }
  }

  private schedulerTick() {
    if (!this.ctx || !this.bgmPlaying || !this.bgmBus || !this.enabled) return;
    if (this.ctx.state === "suspended") return;

    // Anti-burst guard: if AudioContext paused/stalled, snap nextStepTime forward so we NEVER fire a burst of backlog notes!
    if (this.nextStepTime < this.ctx.currentTime - 0.12) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }

    const lookAhead = 0.14;
    let guard = 0;
    while (this.nextStepTime < this.ctx.currentTime + lookAhead && guard < 4) {
      this.scheduleStep(this.currentStep, this.nextStepTime);
      this.nextStepTime += this.STEP_SEC;
      this.currentStep = (this.currentStep + 1) % 256;
      guard++;
    }
  }

  private scheduleStep(step: number, time: number) {
    const ctx = this.ctx;
    const bus = this.bgmBus;
    if (!ctx || !bus) return;

    const barIdx = Math.floor(step / 16) % BARS.length;
    const stepInBar = step % 16;
    const bar = BARS[barIdx];
    const stage = this.islandLevel >= 10 ? 2 : this.islandLevel >= 3 ? 1 : 0;

    // 1. Lead Voice — warm retro EYEZMAZE toy-flute / filtered square synth
    const mel = MELODY_BY_STEP.get(step);
    if (mel) {
      const dur = Math.max(0.11, mel.len * this.STEP_SEC * 0.88);
      this.triggerLead(ctx, bus, midiToFreq(mel.midi), time, dur, (mel.accent ?? 1) * 0.085);
    }

    // 2. Bouncy Toy Marimba Chord Stabs (sunny syncopated Flash-game groove)
    if (stepInBar === 2 || stepInBar === 6 || stepInBar === 10 || stepInBar === 14) {
      const vol = stepInBar === 6 || stepInBar === 14 ? 0.036 : 0.028;
      for (const note of bar.chord) {
        this.triggerMarimba(ctx, bus, midiToFreq(note), time, 0.14, vol);
      }
    }

    // 3. Round Walking Toy Bass
    if (stepInBar === 0) {
      this.triggerBass(ctx, bus, midiToFreq(bar.bassRoot), time, 0.22, 0.11);
    } else if (stepInBar === 6) {
      this.triggerBass(ctx, bus, midiToFreq(bar.bassFifth), time, 0.15, 0.085);
    } else if (stepInBar === 8) {
      this.triggerBass(ctx, bus, midiToFreq(bar.bassRoot + 12), time, 0.18, 0.085);
    } else if (stepInBar === 12) {
      this.triggerBass(ctx, bus, midiToFreq(bar.bassFifth), time, 0.16, 0.08);
    }

    // 4. Toy Percussion (light woodblock + shaker; kick joins from stage 1+)
    if (stage >= 1 && (stepInBar === 0 || stepInBar === 8)) {
      this.triggerKick(ctx, bus, time, 0.13);
    }
    if (stepInBar === 4 || stepInBar === 12) {
      this.triggerWoodblock(ctx, bus, time, stepInBar === 4 ? 860 : 1040, stage >= 1 ? 0.042 : 0.026);
    }
    if (stepInBar % 2 === 0) {
      const isOffbeat = stepInBar % 4 === 2;
      this.triggerShaker(ctx, bus, time, isOffbeat ? 0.018 : 0.009);
    }

    // 5. High Glockenspiel Sparkle Layer (joins on richly built islands, LV.10+)
    if (stage >= 2 && stepInBar % 4 === 0) {
      const spNote = bar.sparkle[(stepInBar / 4) % bar.sparkle.length];
      this.triggerBell(ctx, bus, midiToFreq(spNote), time, 0.26, 0.024);
    }
  }

  private triggerLead(
    ctx: AudioContext,
    bus: GainNode,
    freq: number,
    time: number,
    dur: number,
    vol: number
  ) {
    // Filtered square core + soft triangle overtone = authentic rounded 16-bit GROW Island charm
    const sq = ctx.createOscillator();
    sq.type = "square";
    sq.frequency.setValueAtTime(freq, time);

    const tri = ctx.createOscillator();
    tri.type = "triangle";
    tri.frequency.setValueAtTime(freq * 2, time);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(2200, time);
    lp.frequency.exponentialRampToValueAtTime(1150, time + dur);

    const gSq = ctx.createGain();
    gSq.gain.setValueAtTime(0.0001, time);
    gSq.gain.linearRampToValueAtTime(vol, time + 0.014);
    gSq.gain.exponentialRampToValueAtTime(vol * 0.55, time + dur * 0.65);
    gSq.gain.exponentialRampToValueAtTime(0.0005, time + dur);

    const gTri = ctx.createGain();
    gTri.gain.setValueAtTime(0.0001, time);
    gTri.gain.linearRampToValueAtTime(vol * 0.24, time + 0.01);
    gTri.gain.exponentialRampToValueAtTime(0.0005, time + dur * 0.75);

    sq.connect(lp);
    lp.connect(gSq);
    gSq.connect(bus);

    tri.connect(gTri);
    gTri.connect(bus);

    sq.start(time);
    tri.start(time);
    sq.stop(time + dur + 0.03);
    tri.stop(time + dur + 0.03);
  }

  private triggerMarimba(
    ctx: AudioContext,
    bus: GainNode,
    freq: number,
    time: number,
    dur: number,
    vol: number
  ) {
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, time + dur);

    osc.connect(g);
    g.connect(bus);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private triggerBass(
    ctx: AudioContext,
    bus: GainNode,
    freq: number,
    time: number,
    dur: number,
    vol: number
  ) {
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc.connect(g);
    g.connect(bus);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private triggerKick(ctx: AudioContext, bus: GainNode, time: number, vol: number) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(132, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.085);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, time + 0.11);

    osc.connect(g);
    g.connect(bus);
    osc.start(time);
    osc.stop(time + 0.12);
  }

  private triggerWoodblock(
    ctx: AudioContext,
    bus: GainNode,
    time: number,
    freq: number,
    vol: number
  ) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.72, time + 0.045);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0006, time + 0.055);

    osc.connect(g);
    g.connect(bus);
    osc.start(time);
    osc.stop(time + 0.065);
  }

  private triggerShaker(ctx: AudioContext, bus: GainNode, time: number, vol: number) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(5200, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0005, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0004, time + 0.045);

    src.connect(hp);
    hp.connect(g);
    g.connect(bus);
    src.start(time);
    src.stop(time + 0.055);
  }

  private triggerBell(
    ctx: AudioContext,
    bus: GainNode,
    freq: number,
    time: number,
    dur: number,
    vol: number
  ) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0004, time + dur);

    osc.connect(g);
    g.connect(bus);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  // =========================================================================
  // CLASSIC EYEZMAZE UI SOUND EFFECTS
  // =========================================================================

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

  /** Playful two-tone toy steam whistle when clicking train / balloon / airship / boat */
  playWhistle() {
    this.playTone(587.33, 0.16, "triangle", 0.075, 0, 622.25); // D5 -> D#5
    this.playTone(880.0, 0.24, "sine", 0.06, 0.12, 932.33); // A5 -> A#5
    this.playTone(1174.66, 0.18, "triangle", 0.035, 0.14); // D6 airy harmonic
  }

  /** Sparkling celesta raindrops when clicking a sky cloud */
  playCloudRain() {
    const drops = [1046.5, 987.77, 880.0, 783.99, 659.25, 783.99];
    drops.forEach((f, i) => {
      this.playTone(f, 0.14, "sine", 0.045, i * 0.055);
    });
  }

  /** Tiny cheerful marimba hop when Onky trots to a clicked grass spot */
  playFootstepBoop() {
    this.playTone(440, 0.08, "triangle", 0.065, 0, 587.33);
    this.playTone(659.25, 0.07, "sine", 0.04, 0.05);
  }
}

export const growSound = new GrowSoundEngine();
