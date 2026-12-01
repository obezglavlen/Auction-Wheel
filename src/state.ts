export interface Participant {
  id: string;
  name: string;
  amount: number;
  color: string;
}

export type SpinMode = 'single' | 'elimination';
export type WeightMode = 'donation' | 'equal';

export interface AppState {
  participants: Participant[];
  spinMode: SpinMode;
  weightMode: WeightMode;
  spinDuration: number; // seconds
  soundPreset: string;
  soundVolume: number;
  soundMuted: boolean;
  history: string[]; // winner names in order
  spinning: boolean;
  winner: string | null;
  winnerId: string | null; // participant ID of the winner
  eliminated: string[]; // participant IDs removed from the wheel (elimination mode)
  finalRevealed: boolean; // last one standing was crowned by an extra click
}

export const SECTOR_COLORS = [
  '#b33a3a',
  '#30618f',
  '#2e7b58',
  '#bf8a36',
  '#74508c',
  '#a84f72',
  '#2b7d80',
  '#a95a2c',
];

// Saves from the previous palette are remapped on load so old data matches the new wheel.
const LEGACY_SECTOR_COLORS: Record<string, string> = {
  '#dc2626': '#b33a3a',
  '#2563eb': '#30618f',
  '#059669': '#2e7b58',
  '#d97706': '#bf8a36',
  '#7c3aed': '#74508c',
  '#db2777': '#a84f72',
  '#0891b2': '#2b7d80',
  '#ea580c': '#a95a2c',
};

export const defaultState: AppState = {
  participants: [],
  spinMode: 'single',
  weightMode: 'donation',
  spinDuration: 6,
  soundPreset: 'casino',
  soundVolume: 0.5,
  soundMuted: false,
  history: [],
  spinning: false,
  winner: null,
  winnerId: null,
  eliminated: [],
  finalRevealed: false,
};

export type Action =
  | { type: 'ADD_PARTICIPANT'; name: string; amount: number }
  | { type: 'REMOVE_PARTICIPANT'; id: string }
  | { type: 'UPDATE_PARTICIPANT'; id: string; name: string; amount: number }
  | { type: 'SET_SPIN_MODE'; spinMode: SpinMode }
  | { type: 'SET_WEIGHT_MODE'; weightMode: WeightMode }
  | { type: 'SET_SPIN_DURATION'; spinDuration: number }
  | { type: 'SET_SOUND_PRESET'; soundPreset: string }
  | { type: 'SET_SOUND_VOLUME'; soundVolume: number }
  | { type: 'SET_SOUND_MUTED'; soundMuted: boolean }
  | { type: 'SPIN_START' }
  | { type: 'SPIN_END'; winner: string; winnerId: string }
  | { type: 'REVEAL_WINNER' }
  | { type: 'RESET_ROUND' }
  | { type: 'IMPORT_STATE'; state: AppState }
  | { type: 'CLEAR_HISTORY' };

// crypto.randomUUID needs a secure context, so it is missing when the page is served
// over plain http from a LAN IP (OBS on another machine) — fall back instead of crashing.
function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'ADD_PARTICIPANT': {
      // Same name means the same donor donating again — merge instead of duplicating.
      const existing = state.participants.find(
        (p) => p.name.trim().toLowerCase() === action.name.trim().toLowerCase()
      );
      if (existing) {
        return {
          ...state,
          participants: state.participants.map((p) =>
            p.id === existing.id ? { ...p, amount: p.amount + action.amount } : p
          ),
        };
      }
      return {
        ...state,
        participants: [
          ...state.participants,
          {
            id: newId(),
            name: action.name.trim(),
            amount: action.amount,
            color: SECTOR_COLORS[state.participants.length % SECTOR_COLORS.length],
          },
        ],
      };
    }
    case 'REMOVE_PARTICIPANT':
      return {
        ...state,
        participants: state.participants.filter((p) => p.id !== action.id),
        eliminated: state.eliminated.filter((id) => id !== action.id),
      };
    case 'UPDATE_PARTICIPANT':
      return {
        ...state,
        participants: state.participants.map((p) =>
          p.id === action.id ? { ...p, name: action.name, amount: action.amount } : p
        ),
      };
    case 'SET_SPIN_MODE':
      return { ...state, spinMode: action.spinMode };
    case 'SET_WEIGHT_MODE':
      return { ...state, weightMode: action.weightMode };
    case 'SET_SPIN_DURATION':
      return { ...state, spinDuration: action.spinDuration };
    case 'SET_SOUND_PRESET':
      return { ...state, soundPreset: action.soundPreset };
    case 'SET_SOUND_VOLUME':
      return { ...state, soundVolume: action.soundVolume };
    case 'SET_SOUND_MUTED':
      return { ...state, soundMuted: action.soundMuted };
    case 'SPIN_START':
      return { ...state, spinning: true, winner: null, winnerId: null, finalRevealed: false };
    case 'REVEAL_WINNER':
      return { ...state, finalRevealed: true };
    case 'SPIN_END':
      return {
        ...state,
        spinning: false,
        winner: action.winner,
        winnerId: action.winnerId,
        history: [...state.history, action.winner],
        eliminated:
          state.spinMode === 'elimination' ? [...state.eliminated, action.winnerId] : state.eliminated,
      };
    case 'RESET_ROUND':
      return { ...state, winner: null, winnerId: null, eliminated: [], history: [], finalRevealed: false };
    case 'IMPORT_STATE':
      return action.state;
    case 'CLEAR_HISTORY':
      return { ...state, history: [] };
    default:
      return state;
  }
}

const STORAGE_KEY = 'wheel-of-fortune';

export function isParticipant(value: unknown): value is Participant {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    typeof p.amount === 'number' &&
    typeof p.color === 'string'
  );
}

function readStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;

    const data = JSON.parse(raw) as Partial<AppState> | null;
    if (!data || typeof data !== 'object') return defaultState;
    if (!Array.isArray(data.participants)) return defaultState;

    const validParticipants = data.participants
      .filter(isParticipant)
      .map((p) => ({ ...p, color: LEGACY_SECTOR_COLORS[p.color.toLowerCase()] ?? p.color }));

    return {
      participants: validParticipants,
      spinMode: data.spinMode === 'elimination' ? 'elimination' : 'single',
      weightMode: data.weightMode === 'equal' ? 'equal' : 'donation',
      spinDuration:
        typeof data.spinDuration === 'number' ? data.spinDuration : defaultState.spinDuration,
      soundPreset:
        typeof data.soundPreset === 'string' ? data.soundPreset : defaultState.soundPreset,
      soundVolume:
        typeof data.soundVolume === 'number' ? data.soundVolume : defaultState.soundVolume,
      soundMuted:
        typeof data.soundMuted === 'boolean' ? data.soundMuted : defaultState.soundMuted,
      history: readStringArray(data.history),
      spinning: false,
      winner: typeof data.winner === 'string' ? data.winner : null,
      winnerId: typeof data.winnerId === 'string' ? data.winnerId : null,
      eliminated: readStringArray(data.eliminated).filter((id) =>
        validParticipants.some((p) => p.id === id)
      ), // participant IDs
      finalRevealed: data.finalRevealed === true,
    };
  } catch {
    return defaultState;
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable (private mode / quota) — in-memory state still works.
  }
}
