import { describe, it, expect } from 'vitest';
import { weightedSample, computeSectors, targetAngle, canSpin, getActiveParticipants } from './logic';
import type { Participant } from './state';

function participant(id: string, amount: number): Participant {
  return { id, name: id, amount, color: '#ffffff' };
}

describe('weightedSample', () => {
  it('returns a participant', () => {
    const participants = [participant('a', 1), participant('b', 1)];
    const winner = weightedSample(participants, 'equal');
    expect(participants).toContain(winner);
  });

  it('never picks a zero-weight participant in donation mode', () => {
    const a = participant('a', 10);
    const b = participant('b', 0);
    for (let i = 0; i < 50; i++) {
      expect(weightedSample([a, b], 'donation')).toBe(a);
    }
  });

  it('falls back to uniform when every weight is zero', () => {
    const participants = [participant('a', 0), participant('b', 0)];
    expect(participants).toContain(weightedSample(participants, 'donation'));
  });

  it('never returns an eliminated participant', () => {
    const a = participant('a', 1);
    const b = participant('b', 100);
    for (let i = 0; i < 100; i++) {
      expect(weightedSample([a, b], 'donation', ['b'])).toBe(a);
    }
  });

  it('is roughly uniform with equal weights', () => {
    const participants = [participant('a', 1), participant('b', 1), participant('c', 1), participant('d', 1)];
    const runs = 10000;
    const counts = new Map<string, number>();
    for (let i = 0; i < runs; i++) {
      const winner = weightedSample(participants, 'equal');
      counts.set(winner.id, (counts.get(winner.id) ?? 0) + 1);
    }
    const expected = 1 / participants.length;
    for (const p of participants) {
      expect((counts.get(p.id) ?? 0) / runs).toBeCloseTo(expected, 1);
      expect(Math.abs((counts.get(p.id) ?? 0) / runs - expected)).toBeLessThan(0.05);
    }
  });
});

describe('computeSectors', () => {
  it('sum of percentages equals 1', () => {
    const sectors = computeSectors([participant('a', 1), participant('b', 3)], 'donation');
    const sum = sectors.reduce((acc, sector) => acc + sector.percentage, 0);
    expect(sum).toBeCloseTo(1, 10);
  });

  it('spans the full circle and matches weights', () => {
    const sectors = computeSectors([participant('a', 1), participant('b', 3)], 'donation');
    expect(sectors[0].startAngle).toBe(0);
    expect(sectors[sectors.length - 1].endAngle).toBe(360);
    expect(sectors[1].percentage).toBeCloseTo(0.75, 10);
  });

  it('splits equally in equal mode', () => {
    const sectors = computeSectors([participant('a', 1), participant('b', 100)], 'equal');
    expect(sectors[0].percentage).toBeCloseTo(0.5, 10);
    expect(sectors[1].percentage).toBeCloseTo(0.5, 10);
  });

  it('omits eliminated participants', () => {
    const sectors = computeSectors(
      [participant('a', 1), participant('b', 1), participant('c', 1)],
      'equal',
      ['b']
    );
    expect(sectors.map((s) => s.participant.id)).toEqual(['a', 'c']);
    expect(sectors.reduce((acc, sector) => acc + sector.percentage, 0)).toBeCloseTo(1, 10);
    expect(sectors[sectors.length - 1].endAngle).toBe(360);
  });

  it('distinguishes participants with the same name in elimination', () => {
    const a: Participant = { id: 'a', name: 'Alice', amount: 100, color: '#ff0' };
    const b: Participant = { id: 'b', name: 'Alice', amount: 200, color: '#0ff' };
    const participants = [a, b];

    const active = getActiveParticipants(participants, ['a']);
    expect(active).toHaveLength(1);
    expect(active[0].id).toBe('b');

    const sectors = computeSectors(participants, 'donation', ['a']);
    expect(sectors).toHaveLength(1);
    expect(sectors[0].participant.id).toBe('b');
  });
});

describe('elimination weighting', () => {
  it('gives a smaller donation a bigger chance to be eliminated', () => {
    const sectors = computeSectors(
      [participant('whale', 6000), participant('small', 100)],
      'donation',
      [],
      'elimination'
    );
    expect(sectors[0].participant.id).toBe('whale');
    expect(sectors[1].percentage).toBeGreaterThan(sectors[0].percentage);
    expect(sectors[0].percentage).toBeLessThan(0.1);
  });

  it('bigger donation is eliminated less often', () => {
    const roof = { id: 'a', name: 'a', amount: 100, color: '#fff' };
    const whale = { id: 'b', name: 'b', amount: 900, color: '#000' };
    let roofPicked = 0;
    for (let i = 0; i < 2000; i++) {
      if (weightedSample([roof, whale], 'donation', [], 'elimination').id === 'a') roofPicked++;
    }
    expect(roofPicked / 2000).toBeGreaterThan(0.8);
  });

  it('largest donation survives an elimination run most often', () => {
    const pool = [participant('small', 10), participant('mid', 100), participant('big', 500)];
    const survived = { small: 0, mid: 0, big: 0 };
    for (let run = 0; run < 1000; run++) {
      let active = pool;
      const eliminated: string[] = [];
      while (active.length > 1) {
        const out = weightedSample(active, 'donation', eliminated, 'elimination');
        eliminated.push(out.id);
        active = active.filter((p) => p.id !== out.id);
      }
      survived[active[0].name as keyof typeof survived]++;
    }
    expect(survived.big).toBeGreaterThan(survived.mid);
    expect(survived.mid).toBeGreaterThan(survived.small);
    expect(survived.big).toBeGreaterThan(600);
  });
});

describe('targetAngle', () => {
  it('keeps the result inside the winning sector', () => {
    const sectors = computeSectors([participant('a', 1), participant('b', 1)], 'equal');
    for (const sector of sectors) {
      const angle = targetAngle(sectors, sector.participant);
      const local = (360 - angle) % 360;
      expect(local).toBeGreaterThanOrEqual(sector.startAngle);
      expect(local).toBeLessThanOrEqual(sector.endAngle);
    }
  });

  it('returns an angle within the winning sector range for every run', () => {
    const sectors = computeSectors(
      [participant('a', 1), participant('b', 1), participant('c', 1)],
      'equal'
    );
    const winner = sectors[1].participant;
    for (let i = 0; i < 200; i++) {
      const angle = targetAngle(sectors, winner);
      const local = (360 - angle) % 360;
      expect(local).toBeGreaterThanOrEqual(sectors[1].startAngle);
      expect(local).toBeLessThanOrEqual(sectors[1].endAngle);
      expect(angle).toBeGreaterThanOrEqual(0);
      expect(angle).toBeLessThan(360);
    }
  });
});

describe('canSpin', () => {
  it('returns false with no participants', () => {
    expect(canSpin([], [], 'donation')).toBe(false);
  });

  it('returns false with a single participant', () => {
    expect(canSpin([participant('a', 1)], [], 'donation')).toBe(false);
  });

  it('returns false when every participant is eliminated', () => {
    expect(
      canSpin([participant('a', 1), participant('b', 1)], ['a', 'b'], 'donation')
    ).toBe(false);
  });

  it('returns false when all donation weights are zero', () => {
    expect(
      canSpin([participant('a', 0), participant('b', 0)], [], 'donation')
    ).toBe(false);
  });

  it('returns true with enough active weight', () => {
    expect(
      canSpin([participant('a', 1), participant('b', 1)], [], 'donation')
    ).toBe(true);
    expect(canSpin([participant('a', 0), participant('b', 0)], [], 'equal')).toBe(true);
  });
});
