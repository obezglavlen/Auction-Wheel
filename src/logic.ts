import type { Participant, SpinMode, WeightMode } from './state';

export interface Sector {
  participant: Participant;
  startAngle: number; // degrees
  endAngle: number; // degrees
  percentage: number; // 0..1
}

// Donation weight is the chance to be picked: a prize in `single`, an exit in `elimination`.
// In elimination the pick means "this one leaves", so the weight is inverted: a bigger
// donation means a smaller chance to leave and therefore a better chance to be last.
function weightOf(
  participant: Participant,
  weightMode: WeightMode,
  spinMode: SpinMode = 'single'
): number {
  if (weightMode === 'equal') return 1;
  const amount = Math.max(0, participant.amount);
  return spinMode === 'elimination' ? 1 / (amount + 1) : amount;
}

export function getActiveParticipants(
  participants: Participant[],
  eliminated: string[]
): Participant[] {
  return participants.filter((p) => !eliminated.includes(p.id));
}

export function weightedSample(
  participants: Participant[],
  weightMode: WeightMode,
  eliminated: string[] = [],
  spinMode: SpinMode = 'single'
): Participant {
  const active = getActiveParticipants(participants, eliminated);
  if (active.length === 0) {
    throw new Error('weightedSample: no active participants');
  }

  const weights = active.map((p) => weightOf(p, weightMode, spinMode));
  const total = weights.reduce((sum, w) => sum + w, 0);

  if (!(total > 0)) {
    return active[Math.floor(Math.random() * active.length)];
  }

  let roll = Math.random() * total;
  for (let i = 0; i < active.length; i++) {
    roll -= weights[i];
    if (roll < 0) return active[i];
  }
  return active[active.length - 1];
}

export function computeSectors(
  participants: Participant[],
  weightMode: WeightMode,
  eliminated: string[] = [],
  spinMode: SpinMode = 'single'
): Sector[] {
  const active = getActiveParticipants(participants, eliminated);
  const count = active.length;
  if (count === 0) return [];

  const weights = active.map((p) => weightOf(p, weightMode, spinMode));
  const total = weights.reduce((sum, w) => sum + w, 0);
  const denom = total > 0 ? total : count;

  let angle = 0;
  return active.map((participant, i) => {
    const weight = total > 0 ? weights[i] : 1;
    const percentage = weight / denom;
    const startAngle = angle;
    // Pin the last edge to 360 so rounding never leaves a gap.
    const endAngle = i === count - 1 ? 360 : startAngle + percentage * 360;
    angle = endAngle;
    return { participant, startAngle, endAngle, percentage };
  });
}

export function targetAngle(sectors: Sector[], winner: Participant): number {
  const sector = sectors.find((s) => s.participant.id === winner.id);
  if (!sector) {
    throw new Error('targetAngle: winner is not among the sectors');
  }
  // Land 15%..85% into the sector so the pointer never sits dead centre.
  const local = sector.startAngle + (sector.endAngle - sector.startAngle) * (0.15 + Math.random() * 0.7);
  return (360 - local) % 360;
}

export function canSpin(
  participants: Participant[],
  eliminated: string[],
  weightMode: WeightMode,
  spinMode: SpinMode = 'single'
): boolean {
  const active = getActiveParticipants(participants, eliminated);
  if (active.length < 2) return false;
  if (weightMode === 'equal') return true;
  return active.reduce((sum, p) => sum + weightOf(p, weightMode, spinMode), 0) > 0;
}
