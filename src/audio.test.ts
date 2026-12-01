import { describe, it, expect } from 'vitest';
import { SOUND_PRESETS, soundSpecFor } from './audio';

describe('sound presets', () => {
  it('gives every audible preset a distinct tick and fanfare', () => {
    const audible = SOUND_PRESETS.filter((preset) => preset !== 'silence');
    expect(audible.length).toBeGreaterThanOrEqual(6);

    const signatures = new Set<string>();
    for (const preset of audible) {
      const spec = soundSpecFor(preset);
      expect(spec, preset).not.toBeNull();
      expect(spec!.tick.length).toBeGreaterThan(0);
      expect(spec!.fanfare.length).toBeGreaterThan(0);
      signatures.add(JSON.stringify(spec));
    }
    expect(signatures.size).toBe(audible.length);
  });

  it('returns silence for "silence" and falls back to casino for unknown presets', () => {
    expect(soundSpecFor('silence')).toBeNull();
    expect(soundSpecFor('nope')).toEqual(soundSpecFor('casino'));
  });
});
