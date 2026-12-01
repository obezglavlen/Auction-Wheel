import type { Action, SpinMode } from '../state';

interface HistoryProps {
  history: string[];
  winner: string | null;
  spinMode: SpinMode;
  finalWinner?: string | null;
  dispatch: (action: Action) => void;
}

export default function History({
  history,
  winner,
  spinMode,
  finalWinner,
  dispatch,
}: HistoryProps) {
  const items = [...history].reverse();
  const latest = winner ?? items[0] ?? null;

  return (
    <div className="history">
      {spinMode === 'elimination' && finalWinner && (
        <div className="final-winner">
          <span>Финальный победитель</span>
          <strong>{finalWinner}</strong>
        </div>
      )}

      {items.length === 0 ? (
        <p className="empty">Спинов ещё не было. Запустите колесо.</p>
      ) : (
        <ol className="history-list">
          {items.map((name, index) => (
            <li
              key={`${name}-${index}`}
              className={`history-item${
                spinMode === 'single' && index === 0 && name === latest ? ' winner' : ''
              }`}
            >
              <span className="history-index">{items.length - index}</span>
              <span className="history-name">{name}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="button-row">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => dispatch({ type: 'RESET_ROUND' })}
        >
          Сбросить раунд
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => dispatch({ type: 'CLEAR_HISTORY' })}
        >
          Очистить историю
        </button>
      </div>
    </div>
  );
}
