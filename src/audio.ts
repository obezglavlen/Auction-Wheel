export const SOUND_PRESETS = [
  'casino',
  '8bit',
  'soft',
  'bell',
  'marimba',
  'synthwave',
  'silence',
] as const;
export type SoundPreset = (typeof SOUND_PRESETS)[number];

interface ToneSpec {
  frequency: number;
  duration: number;
  type: OscillatorType;
  delay?: number;
  gain?: number;
}

interface SoundSpec {
  tick: ToneSpec[];
  fanfare: ToneSpec[];
}

function melody(
  frequencies: number[],
  step: number,
  note: Omit<ToneSpec, 'frequency' | 'delay'>
): ToneSpec[] {
  return frequencies.map((frequency, i) => ({ ...note, frequency, delay: i * step }));
}

const PRESET_SOUNDS: Record<Exclude<SoundPreset, 'silence'>, SoundSpec> = {
  casino: {
    tick: [{ frequency: 1200, duration: 0.03, type: 'square' }],
    fanfare: [523.25, 659.25, 783.99, 1046.5, 1318.51].flatMap((frequency, i) => [
      { frequency, duration: 0.6, type: 'triangle', delay: i * 0.1 },
      { frequency: frequency * 1.005, duration: 0.5, type: 'sine', delay: i * 0.1 + 0.01, gain: 0.3 },
    ]),
  },
  '8bit': {
    tick: [{ frequency: 880, duration: 0.045, type: 'square' }],
    fanfare: melody(
      [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5],
      0.09,
      { duration: 0.14, type: 'square' }
    ),
  },
  soft: {
    tick: [{ frequency: 660, duration: 0.05, type: 'sine' }],
    fanfare: melody([392, 493.88, 587.33, 783.99], 0.16, {
      duration: 1.1,
      type: 'sine',
      gain: 0.8,
    }),
  },
  bell: {
    tick: [
      { frequency: 1760, duration: 0.12, type: 'sine' },
      { frequency: 2640, duration: 0.08, type: 'sine', gain: 0.3 },
    ],
    fanfare: [659.25, 880, 1108.73, 1318.51].flatMap((frequency, i) => [
      { frequency, duration: 1.3, type: 'sine', delay: i * 0.14 },
      { frequency: frequency * 2.76, duration: 0.7, type: 'sine', delay: i * 0.14, gain: 0.25 },
    ]),
  },
  marimba: {
    tick: [{ frequency: 440, duration: 0.06, type: 'triangle' }],
    fanfare: [523.25, 659.25, 783.99, 1046.5, 1318.51].flatMap((frequency, i) => [
      { frequency, duration: 0.5, type: 'triangle', delay: i * 0.12 },
      { frequency: frequency * 2, duration: 0.2, type: 'sine', delay: i * 0.12, gain: 0.25 },
    ]),
  },
  synthwave: {
    tick: [{ frequency: 220, duration: 0.06, type: 'sawtooth' }],
    fanfare: [261.63, 329.63, 392, 523.25, 659.25].flatMap((frequency, i) => [
      { frequency, duration: 0.9, type: 'sawtooth', delay: i * 0.12, gain: 0.5 },
      { frequency: frequency * 1.005, duration: 0.9, type: 'sawtooth', delay: i * 0.12, gain: 0.25 },
    ]),
  },
};

export function soundSpecFor(preset: string): SoundSpec | null {
  if (preset === 'silence') return null;
  return PRESET_SOUNDS[preset as keyof typeof PRESET_SOUNDS] ?? PRESET_SOUNDS.casino;
}

const active = new Set<OscillatorNode>();

let audioContext: AudioContext | null = null;

export function createAudioContext(): AudioContext {
  if (!audioContext) {
    audioContext = new AudioContext();
  }
  if (audioContext.state === 'suspended') {
    void audioContext.resume();
  }
  return audioContext;
}

function tone(
  ctx: AudioContext,
  volume: number,
  frequency: number,
  duration: number,
  type: OscillatorType,
  delay = 0
): void {
  if (volume <= 0) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const start = ctx.currentTime + delay;

  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration);

  active.add(osc);
  osc.onended = () => active.delete(osc);
}

function play(ctx: AudioContext, volume: number, tones: ToneSpec[]): void {
  for (const spec of tones) {
    tone(ctx, volume * (spec.gain ?? 1), spec.frequency, spec.duration, spec.type, spec.delay);
  }
}

export function playTick(ctx: AudioContext, volume: number, preset = 'casino'): void {
  const spec = soundSpecFor(preset);
  if (spec) play(ctx, volume, spec.tick);
}

export function playFanfare(ctx: AudioContext, volume: number, preset = 'casino'): void {
  const spec = soundSpecFor(preset);
  if (spec) play(ctx, volume, spec.fanfare);
}

export function stopAll(_ctx: AudioContext): void {
  for (const osc of active) {
    try {
      osc.stop();
    } catch {
      // Oscillator already stopped.
    }
  }
  active.clear();
}
