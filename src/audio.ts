export const SOUND_PRESETS = ['casino', '8bit', 'soft', 'silence'] as const;
export type SoundPreset = (typeof SOUND_PRESETS)[number];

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

export function playTick(ctx: AudioContext, volume: number): void {
  tone(ctx, volume, 1200, 0.03, 'square');
}

export function playFanfare(ctx: AudioContext, volume: number): void {
  // C5 E5 G5 C6 E6, each with a slightly detuned overlapping voice for a fuller tail.
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
  notes.forEach((frequency, i) => {
    const start = i * 0.1;
    tone(ctx, volume, frequency, 0.6, 'triangle', start);
    tone(ctx, volume * 0.3, frequency * 1.005, 0.5, 'sine', start + 0.01);
  });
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
