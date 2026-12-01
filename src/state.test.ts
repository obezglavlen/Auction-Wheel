import { describe, it, expect, afterEach, vi } from 'vitest';
import { reducer, defaultState, SECTOR_COLORS, loadState } from './state';
import type { Participant } from './state';

function participant(id: string, name: string): Participant {
  return { id, name, amount: 1, color: '#ffffff' };
}

describe('reducer', () => {
  it('adds a participant with the next palette colour', () => {
    const state = reducer(
      { ...defaultState, participants: [participant('1', 'a')] },
      { type: 'ADD_PARTICIPANT', name: 'b', amount: 5 }
    );
    expect(state.participants).toHaveLength(2);
    expect(state.participants[1]).toMatchObject({ name: 'b', amount: 5, color: SECTOR_COLORS[1] });
    expect(state.participants[1].id).toBeTruthy();
  });

  it('adds to the existing amount when the name repeats (case-insensitive)', () => {
    const base = {
      ...defaultState,
      participants: [participant('1', 'Alice')],
    };
    const merged = reducer(base, { type: 'ADD_PARTICIPANT', name: 'alice', amount: 5 });
    expect(merged.participants).toHaveLength(1);
    expect(merged.participants[0]).toMatchObject({ id: '1', name: 'Alice', amount: 6, color: '#ffffff' });

    const trimmed = reducer(base, { type: 'ADD_PARTICIPANT', name: '  ALICE ', amount: 9 });
    expect(trimmed.participants).toHaveLength(1);
    expect(trimmed.participants[0].amount).toBe(10);
  });

  it('adds participants without crypto.randomUUID (insecure context)', () => {
    vi.stubGlobal('crypto', {});
    const first = reducer(defaultState, { type: 'ADD_PARTICIPANT', name: 'a', amount: 1 });
    const second = reducer(first, { type: 'ADD_PARTICIPANT', name: 'b', amount: 1 });
    expect(second.participants).toHaveLength(2);
    expect(second.participants[0].id).toBeTruthy();
    expect(second.participants[0].id).not.toBe(second.participants[1].id);
    vi.unstubAllGlobals();
  });

  it('removes and updates participants by id', () => {
    const base = {
      ...defaultState,
      participants: [participant('1', 'a'), participant('2', 'b')],
    };
    const updated = reducer(base, {
      type: 'UPDATE_PARTICIPANT',
      id: '1',
      name: 'renamed',
      amount: 7,
    });
    expect(updated.participants[0]).toMatchObject({ name: 'renamed', amount: 7 });
    const removed = reducer(updated, { type: 'REMOVE_PARTICIPANT', id: '2' });
    expect(removed.participants.map((p) => p.id)).toEqual(['1']);
  });

  it('records the winner and eliminates them only in elimination mode', () => {
    const single = reducer({ ...defaultState, spinMode: 'single' }, { type: 'SPIN_END', winner: 'a', winnerId: '1' });
    expect(single).toMatchObject({ spinning: false, winner: 'a', winnerId: '1', history: ['a'], eliminated: [] });

    const elimination = reducer(
      { ...defaultState, spinMode: 'elimination' },
      { type: 'SPIN_END', winner: 'a', winnerId: '1' }
    );
    expect(elimination.eliminated).toEqual(['1']);
  });

  it('crowns the last one standing only on request', () => {
    const base = { ...defaultState, spinMode: 'elimination' as const, eliminated: ['1', '2'] };
    expect(base.finalRevealed).toBe(false);
    expect(reducer(base, { type: 'REVEAL_WINNER' }).finalRevealed).toBe(true);
    expect(
      reducer({ ...base, finalRevealed: true }, { type: 'RESET_ROUND' }).finalRevealed
    ).toBe(false);
    expect(
      reducer({ ...base, finalRevealed: true }, { type: 'SPIN_START' }).finalRevealed
    ).toBe(false);
  });

  it('resets the round and clears history', () => {
    const dirty = {
      ...defaultState,
      winner: 'a',
      eliminated: ['a'],
      history: ['a'],
    };
    expect(reducer(dirty, { type: 'RESET_ROUND' })).toMatchObject({
      winner: null,
      eliminated: [],
      history: [],
    });
    expect(reducer(dirty, { type: 'CLEAR_HISTORY' }).history).toEqual([]);
  });

  it('replaces the whole state on import', () => {
    const imported = { ...defaultState, spinDuration: 9, participants: [participant('1', 'a')] };
    expect(reducer(defaultState, { type: 'IMPORT_STATE', state: imported })).toEqual(imported);
  });
});

describe('loadState', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubStored(value: string) {
    vi.stubGlobal('localStorage', {
      getItem: () => value,
      setItem: () => {},
      removeItem: () => {},
    });
  }

  it('returns the default state when storage is empty or unavailable', () => {
    expect(loadState()).toEqual(defaultState);
  });

  it('falls back to defaultState when participants are malformed', () => {
    stubStored(JSON.stringify({ participants: [{ name: 'no-id' }] }));
    expect(loadState()).toEqual(defaultState);
  });

  it('falls back to defaultState when not an object', () => {
    stubStored('garbage');
    expect(loadState()).toEqual(defaultState);
  });

  it('drops eliminated ids that are not loaded participants', () => {
    stubStored(JSON.stringify({ participants: [participant('1', 'a')], eliminated: ['1', 'ghost'] }));
    expect(loadState().eliminated).toEqual(['1']);
  });

  it('maps legacy sector colours to the current palette', () => {
    stubStored(
      JSON.stringify({ participants: [{ ...participant('1', 'a'), color: '#dc2626' }] })
    );
    expect(loadState().participants[0].color).toBe(SECTOR_COLORS[0]);
  });
});
