import { useRef, type ChangeEvent } from 'react';
import { defaultState, isParticipant } from '../state';
import type { Action, AppState, Participant, SpinMode, WeightMode } from '../state';
import { createAudioContext, playFanfare } from '../audio';

interface SettingsProps {
  participants: Participant[];
  spinMode: SpinMode;
  weightMode: WeightMode;
  spinDuration: number;
  soundPreset: string;
  soundVolume: number;
  soundMuted: boolean;
  spinning: boolean;
  dispatch: (action: Action) => void;
}

const SOUND_LABELS: Record<string, string> = {
  casino: 'Казино',
  '8bit': '8-бит',
  soft: 'Мягкий',
  bell: 'Колокольчик',
  marimba: 'Маримба',
  synthwave: 'Синтвейв',
  silence: 'Тишина',
};

export default function Settings({
  participants,
  spinMode,
  weightMode,
  spinDuration,
  soundPreset,
  soundVolume,
  soundMuted,
  spinning,
  dispatch,
}: SettingsProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const volumePercent = Math.round(soundVolume * 100);
  const soundOff = soundMuted || soundVolume <= 0 || soundPreset === 'silence';

  const previewSound = () => {
    if (soundOff) return;
    playFanfare(createAudioContext(), soundVolume, soundPreset);
  };

  const handleExport = () => {
    const data = {
      participants,
      spinMode,
      weightMode,
      spinDuration,
      soundPreset,
      soundVolume,
      soundMuted,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'wheel-of-fortune.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (typeof parsed !== 'object' || parsed === null) throw new Error('invalid');
      const data = parsed as Partial<AppState>;
      dispatch({
        type: 'IMPORT_STATE',
        state: {
          ...defaultState,
          participants: Array.isArray(data.participants)
            ? data.participants.filter(isParticipant)
            : [],
          spinMode: data.spinMode === 'elimination' ? 'elimination' : 'single',
          weightMode: data.weightMode === 'equal' ? 'equal' : 'donation',
          spinDuration:
            typeof data.spinDuration === 'number'
              ? data.spinDuration
              : defaultState.spinDuration,
          soundPreset:
            typeof data.soundPreset === 'string' && data.soundPreset in SOUND_LABELS
              ? data.soundPreset
              : defaultState.soundPreset,
          soundVolume:
            typeof data.soundVolume === 'number' ? data.soundVolume : defaultState.soundVolume,
          soundMuted:
            typeof data.soundMuted === 'boolean' ? data.soundMuted : defaultState.soundMuted,
        },
      });
    } catch {
      window.alert('Не удалось прочитать JSON');
    }
  };

  return (
    <div className="settings">
      <section className="settings-group">
        <h3 className="group-title">Режим спина</h3>
        <label className="radio-option">
          <input
            type="radio"
            name="spin-mode"
            checked={spinMode === 'single'}
            disabled={spinning}
            onChange={() => dispatch({ type: 'SET_SPIN_MODE', spinMode: 'single' })}
          />
          <span className="radio-body">
            <span>Один победитель</span>
            <small>Спин выбирает одного победителя.</small>
          </span>
        </label>
        <label className="radio-option">
          <input
            type="radio"
            name="spin-mode"
            checked={spinMode === 'elimination'}
            disabled={spinning}
            onChange={() => dispatch({ type: 'SET_SPIN_MODE', spinMode: 'elimination' })}
          />
          <span className="radio-body">
            <span>На выбывание</span>
            <small>Каждый спин убирает участника с колеса.</small>
          </span>
        </label>
      </section>

      <section className="settings-group">
        <h3 className="group-title">Вес сектора</h3>
        <label className="radio-option">
          <input
            type="radio"
            name="weight-mode"
            checked={weightMode === 'donation'}
            disabled={spinning}
            onChange={() => dispatch({ type: 'SET_WEIGHT_MODE', weightMode: 'donation' })}
          />
          <span className="radio-body">
            <span>Вес = донат</span>
            <small>
              {spinMode === 'elimination'
                ? 'Чем больше сумма, тем меньше шанс выбыть.'
                : 'Чем больше сумма, тем больше сектор.'}
            </small>
          </span>
        </label>
        <label className="radio-option">
          <input
            type="radio"
            name="weight-mode"
            checked={weightMode === 'equal'}
            disabled={spinning}
            onChange={() => dispatch({ type: 'SET_WEIGHT_MODE', weightMode: 'equal' })}
          />
          <span className="radio-body">
            <span>Вес = равный</span>
            <small>У всех участников одинаковый шанс.</small>
          </span>
        </label>
      </section>

      <section className="settings-group">
        <div className="field-head">
          <span className="group-title">Длительность спина</span>
          <span className="value-badge">{spinDuration} с</span>
        </div>
        <input
          type="range"
          min={2}
          max={15}
          step={1}
          value={spinDuration}
          disabled={spinning}
          aria-label="Длительность спина"
          onChange={(event) =>
            dispatch({ type: 'SET_SPIN_DURATION', spinDuration: Number(event.target.value) })
          }
        />
      </section>

      <section className="settings-group">
        <div className="field">
          <span className="group-title">Звук</span>
          <div className="sound-row">
            <select
              aria-label="Звук"
              value={soundPreset}
              disabled={spinning}
              onChange={(event) =>
                dispatch({ type: 'SET_SOUND_PRESET', soundPreset: event.target.value })
              }
            >
              {Object.entries(SOUND_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-secondary btn-preview"
              disabled={spinning || soundOff}
              onClick={previewSound}
            >
              Прослушать
            </button>
          </div>
        </div>

        <div className="field-head">
          <span className="group-title">Громкость</span>
          <span className="value-badge">{volumePercent}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={volumePercent}
          disabled={spinning}
          aria-label="Громкость"
          onChange={(event) =>
            dispatch({ type: 'SET_SOUND_VOLUME', soundVolume: Number(event.target.value) / 100 })
          }
        />

        <label className="checkbox-option">
          <input
            type="checkbox"
            checked={soundMuted}
            disabled={spinning}
            onChange={(event) =>
              dispatch({ type: 'SET_SOUND_MUTED', soundMuted: event.target.checked })
            }
          />
          Без звука
        </label>
      </section>

      <section className="settings-group">
        <h3 className="group-title">Данные</h3>
        <div className="button-row">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={spinning}
            onClick={handleExport}
          >
            Экспорт JSON
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={spinning}
            onClick={() => fileInput.current?.click()}
          >
            Импорт JSON
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={handleImport}
          />
        </div>
      </section>
    </div>
  );
}
