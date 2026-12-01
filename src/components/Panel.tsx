import { useState } from 'react';
import type { Action, AppState } from '../state';
import Participants from './Participants';
import Settings from './Settings';
import History from './History';

type Tab = 'participants' | 'settings' | 'history';

const TABS: { id: Tab; label: string }[] = [
  { id: 'participants', label: 'Участники' },
  { id: 'settings', label: 'Настройки' },
  { id: 'history', label: 'История' },
];

interface PanelProps {
  state: AppState;
  dispatch: (action: Action) => void;
}

export default function Panel({ state, dispatch }: PanelProps) {
  const [tab, setTab] = useState<Tab>('participants');
  const eliminated = state.eliminated;
  const active = state.participants.filter((p) => !eliminated.includes(p.id));
  const finalWinner =
    state.spinMode === 'elimination' && active.length === 1 ? active[0].name : null;

  return (
    <aside className="panel">
      <header className="panel-header">
        <div>
          <h1 className="brand-title">Колесо Фортуны</h1>
          <p className="brand-meta">
            На колесе: {active.length}
            {eliminated.length > 0 ? `, выбыло: ${eliminated.length}` : ''}
          </p>
        </div>
        <span className="mode-chip">
          {state.spinMode === 'elimination' ? 'На выбывание' : 'Один победитель'}
        </span>
      </header>

      <nav className="tabs">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            className={`tab${tab === id ? ' active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="tab-content" key={tab}>
        {tab === 'participants' && (
          <Participants
            participants={state.participants}
            eliminated={eliminated}
            weightMode={state.weightMode}
            spinMode={state.spinMode}
            spinning={state.spinning}
            dispatch={dispatch}
          />
        )}

        {tab === 'settings' && (
          <Settings
            participants={state.participants}
            spinMode={state.spinMode}
            weightMode={state.weightMode}
            spinDuration={state.spinDuration}
            soundPreset={state.soundPreset}
            soundVolume={state.soundVolume}
            soundMuted={state.soundMuted}
            spinning={state.spinning}
            dispatch={dispatch}
          />
        )}

        {tab === 'history' && (
          <History
            history={state.history}
            winner={state.winner}
            spinMode={state.spinMode}
            finalWinner={finalWinner}
            dispatch={dispatch}
          />
        )}
      </div>
    </aside>
  );
}
