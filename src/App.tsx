import { useEffect, useReducer } from 'react';
import './styles.css';
import Wheel from './components/Wheel';
import Panel from './components/Panel';
import { canSpin } from './logic';
import { loadState, reducer, saveState } from './state';

export default function App() {
  const clean = new URLSearchParams(window.location.search).get('clean') === '1';
  const [state, dispatch] = useReducer(reducer, undefined, loadState);
  const activeCount = state.participants.filter((p) => !state.eliminated.includes(p.id)).length;
  // With the last one standing, the next press crowns them instead of spinning.
  const crownPending =
    state.spinMode === 'elimination' && activeCount === 1 && !state.spinning && !state.finalRevealed;
  const spinReady =
    !state.spinning &&
    (canSpin(state.participants, state.eliminated, state.weightMode, state.spinMode) || crownPending);

  const pressSpin = () => {
    if (!spinReady) return;
    dispatch(crownPending ? { type: 'REVEAL_WINNER' } : { type: 'SPIN_START' });
  };

  useEffect(() => {
    saveState(state);
  }, [state]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (!spinReady) return;
      e.preventDefault();
      pressSpin();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [spinReady, crownPending]);

  const wheel = (
    <Wheel
      participants={state.participants}
      weightMode={state.weightMode}
      spinMode={state.spinMode}
      eliminated={state.eliminated}
      spinning={state.spinning}
      spinDuration={state.spinDuration}
      winner={state.winner}
      winnerId={state.winnerId}
      finalRevealed={state.finalRevealed}
      soundVolume={state.soundVolume}
      soundMuted={state.soundMuted}
      soundPreset={state.soundPreset}
      onSpin={pressSpin}
      onSpinEnd={(name, id) => dispatch({ type: 'SPIN_END', winner: name, winnerId: id })}
    />
  );

  if (clean) {
    return (
      <div className="app clean">
        <main className="stage">
          <div className="wheel-area">{wheel}</div>
        </main>
      </div>
    );
  }

  const roundOver =
    state.spinMode === 'elimination' && activeCount === 1 && state.finalRevealed;
  const spinLabel = roundOver
    ? 'Сбросить раунд'
    : crownPending
      ? 'Объявить победителя'
      : state.spinning
        ? 'Крутится…'
        : state.winner
          ? 'Крутить ещё'
          : 'Крутить';
  const onStageAction = roundOver
    ? () => dispatch({ type: 'RESET_ROUND' })
    : pressSpin;
  const stageDisabled = roundOver ? false : !spinReady;
  const hint =
    state.participants.length === 0
      ? 'Добавьте участников, чтобы запустить колесо'
      : roundOver
        ? 'Новый раунд очистит историю'
        : !spinReady && !state.spinning
          ? activeCount < 2
            ? 'Для спина нужно минимум 2 участника'
            : 'Проверьте суммы участников'
          : 'Клик по колесу или пробел';

  return (
    <div className="app">
      <main className="stage">
        <div className="wheel-area">{wheel}</div>
        <div className="stage-actions">
          <button
            type="button"
            className="btn btn-primary btn-spin"
            onClick={onStageAction}
            disabled={stageDisabled}
          >
            {spinLabel}
          </button>
          <span className="stage-hint">{hint}</span>
        </div>
      </main>
      <Panel state={state} dispatch={dispatch} />
    </div>
  );
}
