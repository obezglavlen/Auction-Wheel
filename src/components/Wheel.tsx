import { useCallback, useEffect, useRef, useState } from 'react';
import type { Participant, SpinMode, WeightMode } from '../state';
import { computeSectors, targetAngle, weightedSample } from '../logic';
import type { Sector } from '../logic';
import { createAudioContext, playFanfare, playTick } from '../audio';

interface WheelProps {
  participants: Participant[];
  weightMode: WeightMode;
  spinMode: SpinMode;
  eliminated: string[];
  spinning: boolean;
  spinDuration: number;
  soundVolume: number;
  soundMuted: boolean;
  soundPreset: string;
  winner: string | null;
  winnerId: string | null;
  finalRevealed: boolean;
  onSpin: () => void;
  onSpinEnd: (winnerName: string, winnerId: string) => void;
}

interface Frame {
  sectors: Sector[];
  rotation: number;
  winnerId: string | null;
  gold: boolean;
  pulse: number;
  title: string;
}

const GOLD = '#d7b26a';
const DARK = '#0b0f0c';
const FONT = "'Instrument Sans', system-ui, sans-serif";
const TITLE_FONT = "'Bricolage Grotesque', Impact, sans-serif";

const srOnly = {
  position: 'absolute',
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
  border: 0,
} as const;

function deg2rad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function truncate(name: string, max: number): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

function crossedBoundary(prev: number, current: number, boundaries: number[]): boolean {
  for (const boundary of boundaries) {
    if (Math.floor((current + boundary) / 360) > Math.floor((prev + boundary) / 360)) {
      return true;
    }
  }
  return false;
}

function wedge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, radius, deg2rad(startDeg - 90), deg2rad(endDeg - 90));
  ctx.closePath();
}

function drawWheel(ctx: CanvasRenderingContext2D, size: number, frame: Frame): void {
  const { sectors, rotation, winnerId, gold, pulse, title } = frame;
  const cx = size / 2;
  const cy = size / 2;
  const ringOuter = size * 0.44;
  const ringWidth = Math.min(Math.max(6, size * 0.02), ringOuter * 0.5);
  const radius = Math.max(1, ringOuter - ringWidth);

  ctx.clearRect(0, 0, size, size);

  ctx.beginPath();
  ctx.arc(cx, cy, ringOuter, 0, Math.PI * 2);
  ctx.fillStyle = DARK;
  ctx.fill();

  if (sectors.length === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#121a15';
    ctx.fill();
    ctx.fillStyle = '#9aa696';
    ctx.font = `600 ${Math.max(11, Math.min(16, size * 0.055))}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Добавьте участников', cx, cy);
  } else {
    for (const sector of sectors) {
      wedge(ctx, cx, cy, radius, sector.startAngle + rotation, sector.endAngle + rotation);
      ctx.fillStyle = sector.participant.color;
      ctx.fill();
    }

    if (winnerId) {
      const sector = sectors.find((s) => s.participant.id === winnerId);
      if (sector) {
        wedge(ctx, cx, cy, radius, sector.startAngle + rotation, sector.endAngle + rotation);
        ctx.globalAlpha = gold ? 0.55 : pulse * 0.5;
        ctx.fillStyle = gold ? GOLD : '#f3ecdd';
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    ctx.strokeStyle = DARK;
    ctx.lineWidth = 1.5;
    for (const sector of sectors.length > 1 ? sectors : []) {
      const angle = deg2rad(sector.startAngle + rotation - 90);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      ctx.stroke();
    }

    for (const sector of sectors) {
      // The crowned single sector is already named in the center panel.
      if (gold && sectors.length === 1) break;
      const span = sector.endAngle - sector.startAngle;
      const mid = (sector.startAngle + sector.endAngle) / 2 + rotation;
      const angle = deg2rad(mid - 90);
      const x = cx + Math.cos(angle) * radius * 0.65;
      const y = cy + Math.sin(angle) * radius * 0.65;

      const midNormalized = ((mid % 360) + 360) % 360;
      const labelSize = Math.max(9, Math.min(13, size * 0.048));
      // Tangent space at the label radius: how many characters actually fit this sector.
      const arc = (2 * Math.PI * radius * 0.65 * span) / 360;
      const maxChars = Math.min(14, Math.max(2, Math.floor(arc / (labelSize * 0.62))));
      // Too narrow for even a 2-character label or a percentage.
      if (arc < 20) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(deg2rad(mid));
      if (midNormalized > 90 && midNormalized < 270) ctx.rotate(Math.PI);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 1;
      if (span < 8) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.font = `600 ${Math.max(8, labelSize - 2)}px ${FONT}`;
        ctx.fillText(`${Math.round(sector.percentage * 100)}%`, 0, 0);
      } else {
        ctx.fillStyle = '#f3ecdd';
        ctx.font = `600 ${labelSize}px ${FONT}`;
        ctx.fillText(truncate(sector.participant.name, maxChars), 0, 0);
      }
      ctx.restore();
    }
  }

  ctx.save();
  ctx.shadowColor = 'rgba(215, 178, 106, 0.7)';
  ctx.shadowBlur = Math.max(10, size * 0.028);
  ctx.beginPath();
  ctx.arc(cx, cy, ringOuter - ringWidth / 2, 0, Math.PI * 2);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = ringWidth;
  ctx.stroke();
  ctx.restore();

  if (sectors.length > 1) {
    ctx.strokeStyle = DARK;
    ctx.lineWidth = Math.max(1.5, ringWidth * 0.3);
    for (const sector of sectors) {
      const angle = deg2rad(sector.startAngle + rotation - 90);
      ctx.beginPath();
      ctx.moveTo(
        cx + Math.cos(angle) * (ringOuter - ringWidth),
        cy + Math.sin(angle) * (ringOuter - ringWidth)
      );
      ctx.lineTo(cx + Math.cos(angle) * (ringOuter + 1), cy + Math.sin(angle) * (ringOuter + 1));
      ctx.stroke();
    }
  }

  const centerRadius = Math.min(36, size * 0.12);
  if (winnerId && gold) {
    const panelRadius = Math.min(size * 0.27, 118);
    const winner = sectors.find((s) => s.participant.id === winnerId);
    ctx.beginPath();
    ctx.arc(cx, cy, panelRadius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(11, 15, 12, 0.9)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = GOLD;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = GOLD;
    // "ELIMINATED" is much wider than "WINNER" — shrink until it fits the panel.
    let titleSize = Math.min(48, size * 0.1);
    const titleFont = (px: number) => `700 ${px}px ${TITLE_FONT}`;
    ctx.font = titleFont(titleSize);
    while (titleSize > 14 && ctx.measureText(title).width > panelRadius * 1.7) {
      titleSize -= 2;
      ctx.font = titleFont(titleSize);
    }
    ctx.fillText(title, cx, cy - panelRadius * 0.22);
    ctx.fillStyle = '#f3ecdd';
    ctx.font = `600 ${Math.max(14, Math.min(20, size * 0.045))}px ${FONT}`;
    ctx.fillText(truncate(winner?.participant.name ?? '', 18), cx, cy + panelRadius * 0.26);
  } else if (!winnerId && sectors.length > 0) {
    const gradient = ctx.createRadialGradient(
      cx - centerRadius * 0.3,
      cy - centerRadius * 0.35,
      centerRadius * 0.1,
      cx,
      cy,
      centerRadius
    );
    gradient.addColorStop(0, '#f4e2b4');
    gradient.addColorStop(0.55, GOLD);
    gradient.addColorStop(1, '#8f6f2e');
    ctx.beginPath();
    ctx.arc(cx, cy, centerRadius, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = DARK;
    ctx.stroke();

    ctx.fillStyle = DARK;
    ctx.font = `800 ${Math.max(10, centerRadius * 0.36)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPIN', cx, cy);
  }

  const tipY = cy - ringOuter + ringWidth * 0.2;
  const baseY = tipY - Math.max(12, size * 0.03);
  const halfWidth = Math.max(8, size * 0.022);
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(cx, tipY);
  ctx.lineTo(cx - halfWidth, baseY);
  ctx.lineTo(cx + halfWidth, baseY);
  ctx.closePath();
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = DARK;
  ctx.stroke();
  ctx.restore();
}

export default function Wheel({
  participants,
  weightMode,
  spinMode,
  eliminated,
  spinning,
  spinDuration,
  soundVolume,
  soundMuted,
  soundPreset,
  winner,
  winnerId,
  finalRevealed,
  onSpin,
  onSpinEnd,
}: WheelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(0);
  const sizeRef = useRef(0);

  const rotationRef = useRef(0);
  const sectorsRef = useRef<Sector[]>([]);
  const winnerIdRef = useRef<string | null>(null);
  const goldRef = useRef(false);
  const pulseRef = useRef(0);
  const revealedRef = useRef<{ name: string; id: string } | null>(null);
  const capturedSectorsRef = useRef<Sector[] | null>(null);
  const spinRaf = useRef(0);
  const revealRaf = useRef(0);

  const activeParticipants = participants.filter((p) => !eliminated.includes(p.id));
  const finalParticipant =
    spinMode === 'elimination' && !spinning && activeParticipants.length === 1
      ? activeParticipants[0]
      : null;
  // The last one standing is crowned only when the streamer clicks again.
  const showFinal = finalRevealed && finalParticipant;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || sizeRef.current <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawWheel(ctx, sizeRef.current, {
      sectors: sectorsRef.current,
      rotation: rotationRef.current,
      winnerId: winnerIdRef.current,
      gold: goldRef.current,
      pulse: pulseRef.current,
      title: showFinal && finalParticipant
        ? 'ПОБЕДИТЕЛЬ'
        : spinMode === 'elimination'
          ? 'ВЫБЫЛ'
          : 'ПОБЕДИТЕЛЬ',
    });
  }, [spinMode, showFinal, finalParticipant]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      const next = Math.floor(Math.min(rect.width, rect.height));
      if (next > 0 && next !== sizeRef.current) {
        sizeRef.current = next;
        setSize(next);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    draw();
  }, [size, draw]);

  // Webfonts may land after the first paint; redraw so canvas text uses them.
  useEffect(() => {
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled && sizeRef.current > 0) draw();
    });
    return () => {
      cancelled = true;
    };
  }, [draw]);

  useEffect(() => {
    if (spinning) return;

    if (finalParticipant && showFinal) {
      // Last one standing: collapse the wheel to one sector and crown them.
      cancelAnimationFrame(revealRaf.current);
      const sectors = computeSectors([finalParticipant], weightMode, [], spinMode);
      sectorsRef.current = sectors;
      winnerIdRef.current = finalParticipant.id;
      goldRef.current = true;
      pulseRef.current = 0;
      revealedRef.current = { name: finalParticipant.name, id: finalParticipant.id };
      capturedSectorsRef.current = sectors;
    } else if (winner && revealedRef.current && capturedSectorsRef.current) {
      sectorsRef.current = capturedSectorsRef.current;
      winnerIdRef.current = revealedRef.current.id;
    } else if (winner) {
      cancelAnimationFrame(revealRaf.current);
      const sectors = computeSectors(participants, weightMode, eliminated, spinMode);
      const sector = sectors.find((s) => s.participant.id === winnerId);
      sectorsRef.current = sectors;
      winnerIdRef.current = sector?.participant.id ?? null;
      goldRef.current = Boolean(sector);
      pulseRef.current = 0;
      revealedRef.current = sector ? { name: winner, id: sector.participant.id } : null;
      capturedSectorsRef.current = sectors;
    } else {
      cancelAnimationFrame(revealRaf.current);
      sectorsRef.current = computeSectors(participants, weightMode, eliminated, spinMode);
      winnerIdRef.current = null;
      goldRef.current = false;
      pulseRef.current = 0;
      revealedRef.current = null;
      capturedSectorsRef.current = null;
    }

    draw();
  }, [spinning, participants, weightMode, spinMode, eliminated, winner, winnerId, size, draw, finalParticipant, showFinal]);

  useEffect(() => {
    if (!spinning) return;

    cancelAnimationFrame(revealRaf.current);
    const sectors = computeSectors(participants, weightMode, eliminated, spinMode);
    sectorsRef.current = sectors;
    winnerIdRef.current = null;
    goldRef.current = false;
    pulseRef.current = 0;
    revealedRef.current = null;
    capturedSectorsRef.current = null;

    if (sectors.length === 0) {
      draw();
      return;
    }

    const winnerParticipant = weightedSample(participants, weightMode, eliminated, spinMode);
    const target = targetAngle(sectors, winnerParticipant);
    const startRotation = ((rotationRef.current % 360) + 360) % 360;
    const turns = 3 + Math.floor(Math.random() * 3);
    const delta = ((target - startRotation) % 360 + 360) % 360;
    const total = turns * 360 + delta;
    const duration = Math.max(0.2, spinDuration) * 1000;
    const boundaries = sectors.map((s) => s.startAngle);
    const audio = createAudioContext();
    const volume = soundMuted || soundPreset === 'silence' ? 0 : soundVolume;
    const startedAt = performance.now();
    let previous = startRotation;

    const startReveal = () => {
      capturedSectorsRef.current = sectors;
      revealedRef.current = { name: winnerParticipant.name, id: winnerParticipant.id };
      sectorsRef.current = sectors;
      winnerIdRef.current = winnerParticipant.id;
      goldRef.current = false;
      const revealStart = performance.now();
      const revealDuration = 960;

      const revealFrame = (now: number) => {
        const t = Math.min(1, (now - revealStart) / revealDuration);
        pulseRef.current = t >= 1 ? 0 : Math.abs(Math.sin(t * Math.PI * 3));
        goldRef.current = t >= 1;
        draw();
        if (t < 1) revealRaf.current = requestAnimationFrame(revealFrame);
      };
      revealRaf.current = requestAnimationFrame(revealFrame);
    };

    const frame = (now: number) => {
      const t = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const rotation = startRotation + total * eased;

      if (audio && volume > 0 && crossedBoundary(previous, rotation, boundaries)) {
        playTick(audio, volume);
      }
      previous = rotation;
      rotationRef.current = rotation;
      draw();

      if (t < 1) {
        spinRaf.current = requestAnimationFrame(frame);
      } else {
        rotationRef.current = startRotation + total;
        draw();
        if (volume > 0) playFanfare(audio, volume);
        onSpinEnd(winnerParticipant.name, winnerParticipant.id);
        startReveal();
      }
    };

    spinRaf.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(spinRaf.current);
    // Spin config is captured when the spin starts; mid-spin prop changes must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spinning]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(spinRaf.current);
      cancelAnimationFrame(revealRaf.current);
    };
  }, []);

  const activeCount = activeParticipants.length;
  const outcome =
    finalParticipant && showFinal
      ? `Победитель: ${finalParticipant.name}`
      : winner
        ? spinMode === 'elimination'
          ? `Выбыл: ${winner}`
          : `Победитель: ${winner}`
        : null;
  const label = outcome
    ? outcome
    : spinning
      ? 'Колесо вращается'
      : activeCount === 0
        ? 'Колесо Фортуны. Добавьте участников'
        : spinMode === 'elimination' && activeCount === 1
          ? 'Остался 1 участник. Нажмите, чтобы объявить победителя'
          : `Колесо Фортуны: ${activeCount} участников`;

  return (
    <div
      ref={containerRef}
      onClick={onSpin}
      onKeyDown={(event) => {
        if (event.key === 'Enter') onSpin();
      }}
      tabIndex={0}
      role="button"
      aria-label={label}
      style={{
        width: '100%',
        height: '100%',
        minWidth: 0,
        minHeight: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <canvas
        ref={canvasRef}
        role="presentation"
        style={{ display: 'block', width: size, height: size }}
      />
      <div aria-live="polite" style={srOnly}>
        {outcome ?? ''}
      </div>
    </div>
  );
}
