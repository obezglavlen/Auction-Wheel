import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Action, Participant, SpinMode, WeightMode } from '../state';
import { computeSectors } from '../logic';

interface ParticipantsProps {
  participants: Participant[];
  eliminated: string[];
  weightMode: WeightMode;
  spinMode: SpinMode;
  spinning: boolean;
  dispatch: (action: Action) => void;
}

const amountFormat = new Intl.NumberFormat('ru-RU');
const percentFormat = new Intl.NumberFormat('ru-RU', {
  style: 'percent',
  maximumFractionDigits: 1,
});

export default function Participants({
  participants,
  eliminated,
  weightMode,
  spinMode,
  spinning,
  dispatch,
}: ParticipantsProps) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [pulse, setPulse] = useState<{ id: string; seq: number; delta: number } | null>(null);

  // A repeated name merges into an existing row; flash that row so the stream sees the top-up.
  const prevRef = useRef(participants);
  useEffect(() => {
    const before = prevRef.current;
    prevRef.current = participants;
    if (before === participants) return;
    if (before.length === participants.length) {
      const merged = participants.find((p) => {
        const old = before.find((o) => o.id === p.id);
        return old && p.amount > old.amount;
      });
      if (merged) {
        const old = before.find((o) => o.id === merged.id);
        setPulse((prev) => ({ id: merged.id, delta: merged.amount - (old?.amount ?? 0), seq: (prev?.seq ?? 0) + 1 }));
        return;
      }
    }
    setPulse(null);
  }, [participants]);

  const rows = useMemo(() => {
    const active = participants.filter((p) => !eliminated.includes(p.id));
    const chanceById = new Map(
      computeSectors(active, weightMode, [], spinMode).map(
        (sector) => [sector.participant.id, sector.percentage] as const
      )
    );
    return [...participants]
      .sort((a, b) => b.amount - a.amount)
      .map((participant) => ({
        participant,
        chance: chanceById.get(participant.id) ?? 0,
      }));
  }, [participants, eliminated, weightMode, spinMode]);

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const parsedAmount = Number(amount);
    if (!trimmedName || !Number.isFinite(parsedAmount) || parsedAmount < 0) return;
    dispatch({ type: 'ADD_PARTICIPANT', name: trimmedName, amount: parsedAmount });
    setName('');
    setAmount('');
  };

  return (
    <div className="participants">
      {rows.length === 0 ? (
        <p className="empty">Пока никого. Добавьте первого участника ниже.</p>
      ) : (
        <ul className="participant-list">
          {rows.map(({ participant, chance }) => {
            const isEliminated = eliminated.includes(participant.id);
            const merged = pulse?.id === participant.id ? pulse : null;
            return (
              <li
                key={merged ? `${participant.id}-${merged.seq}` : participant.id}
                className={`participant${isEliminated ? ' eliminated' : ''}${
                  merged ? ' just-merged' : ''
                }`}
              >
                <span className="swatch" style={{ background: participant.color }} />
                <span className="participant-name">{participant.name}</span>
                <span className="participant-amount">
                  {amountFormat.format(participant.amount)}
                  {merged && (
                    <span className="participant-delta" aria-hidden="true">
                      +{amountFormat.format(merged.delta)}
                    </span>
                  )}
                </span>
                <span className="participant-chance">
                  {isEliminated ? '—' : percentFormat.format(chance)}
                </span>
                <button
                  type="button"
                  className="participant-delete"
                  aria-label={`Удалить ${participant.name}`}
                  disabled={spinning}
                  onClick={() => dispatch({ type: 'REMOVE_PARTICIPANT', id: participant.id })}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {spinMode === 'elimination' && weightMode === 'donation' && rows.length > 0 && (
        <p className="hint">
          % — шанс выбыть в следующем спине. Чем больше донат, тем меньше шанс выбыть.
        </p>
      )}

      <form className="add-form" onSubmit={handleAdd}>
        <span className="form-title">Добавить участника</span>
        <div className="add-form-row">
          <input
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Имя"
            aria-label="Имя участника"
          />
          <input
            className="input amount-input"
            type="number"
            min={0}
            step={1}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="Сумма"
            aria-label="Сумма"
          />
          <button
            className="btn btn-primary"
            type="submit"
            disabled={spinning || !name.trim()}
          >
            Добавить
          </button>
        </div>
      </form>
    </div>
  );
}
