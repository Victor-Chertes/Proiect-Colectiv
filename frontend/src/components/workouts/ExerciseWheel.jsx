import { useEffect, useMemo, useRef, useState } from 'react';
import { FerrisWheel, Volume2, VolumeX, X } from 'lucide-react';
import { sessionService } from '../../services/sessionService';
import {
  getCandidates,
  getSelectedGroups,
  getWeight,
  weightedPick,
  recommendSetsReps,
} from '../../utils/exerciseRecommender';
import { unlockAudio, playTick, playWin, isMuted, setMuted } from '../../utils/wheelSounds';

const SPIN_MS = 4500;
const FULL_TURNS = 5;
const CENTER_PAUSE_MS = 250; // rest where it stopped before gliding to the centre
const CENTER_MS = 600;
const COUNT_UP_MS = 500;
const POINTER_KICK_DEG = -18;
const RADIUS = 100;
const SLICE_COLORS = ['#2563eb', '#2e2e2e'];
const ODD_LAST_COLOR = '#1d4ed8';
const CONFETTI_COLORS = ['#3b82f6', '#2563eb', '#ffffff', '#9ca3af', '#dbeafe'];
const CONFETTI_COUNT = 28;
const CONFETTI_MS = 1100; // removed after this, even if the animation never ran

const polar = (deg, r) => {
  const rad = (deg * Math.PI) / 180;
  return [r * Math.sin(rad), -r * Math.cos(rad)];
};

// Angles are clockwise from the top, where the pointer sits.
const slicePath = (start, end) => {
  if (end - start >= 359.999) {
    return `M 0 ${-RADIUS} A ${RADIUS} ${RADIUS} 0 1 1 -0.01 ${-RADIUS} Z`;
  }
  const [x1, y1] = polar(start, RADIUS);
  const [x2, y2] = polar(end, RADIUS);
  const largeArc = end - start > 180 ? 1 : 0;
  return `M 0 0 L ${x1} ${y1} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${x2} ${y2} Z`;
};

const shortLabel = (name) => (name.length > 14 ? `${name.slice(0, 13)}…` : name);

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const easeOutQuint = (t) => 1 - (1 - t) ** 5;
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Index of the slice under the pointer for a given wheel rotation. */
const sliceIndexAt = (slices, rotation) => {
  const angle = (((360 - rotation) % 360) + 360) % 360;
  const index = slices.findIndex((s) => angle >= s.start && angle < s.end);
  return index === -1 ? slices.length - 1 : index;
};

const makeConfetti = () =>
  Array.from({ length: CONFETTI_COUNT }, (_, i) => {
    const angle = (i / CONFETTI_COUNT) * 2 * Math.PI + Math.random() * 0.3;
    const distance = 70 + Math.random() * 70;
    return {
      id: i,
      dx: `${Math.round(Math.cos(angle) * distance)}px`,
      dy: `${Math.round(Math.sin(angle) * distance)}px`,
      rot: `${Math.round((Math.random() - 0.5) * 720)}deg`,
      width: 5 + Math.round(Math.random() * 3),
      height: 8 + Math.round(Math.random() * 6),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      delay: `${Math.round(Math.random() * 100)}ms`,
    };
  });

const ExerciseWheel = ({ isOpen, onClose, exercises, selectedExercises, onAdd }) => {
  const [includeLegs, setIncludeLegs] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [counting, setCounting] = useState(false);
  const [display, setDisplay] = useState({ sets: 0, reps: 0 });
  const [confetti, setConfetti] = useState([]);
  const [muted, setMutedState] = useState(isMuted);
  const [history, setHistory] = useState({});
  const [historyLoading, setHistoryLoading] = useState(false);

  const rotationRef = useRef(0);
  const wheelRef = useRef(null);
  const pointerRef = useRef(null);
  const spinFrameRef = useRef(null);
  const countFrameRef = useRef(null);
  const confettiTimerRef = useRef(null);

  // Reset every time the modal opens, and load past performance once.
  useEffect(() => {
    if (!isOpen) return undefined;
    unlockAudio();
    setIncludeLegs(false);
    setResult(null);
    setSpinning(false);
    setConfetti([]);

    const ids = exercises.map((ex) => ex.id);
    if (ids.length === 0) return undefined;

    let cancelled = false;
    setHistoryLoading(true);
    sessionService
      .getExerciseHistory(ids)
      .then((res) => !cancelled && setHistory(res.data.history || {}))
      .catch(() => !cancelled && setHistory({}))
      .finally(() => !cancelled && setHistoryLoading(false));

    return () => {
      cancelled = true;
    };
  }, [isOpen, exercises]);

  // Stop any running animation when the component goes away.
  useEffect(
    () => () => {
      cancelAnimationFrame(spinFrameRef.current);
      cancelAnimationFrame(countFrameRef.current);
      clearTimeout(confettiTimerRef.current);
    },
    []
  );

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && !spinning && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, spinning, onClose]);

  const slices = useMemo(() => {
    const groups = getSelectedGroups(exercises, selectedExercises);
    const weighted = getCandidates(exercises, selectedExercises, includeLegs).map((ex) => ({
      exercise: ex,
      weight: getWeight(ex, groups),
    }));
    const total = weighted.reduce((sum, s) => sum + s.weight, 0);
    let angle = 0;
    return weighted.map((s) => {
      const start = angle;
      angle += (s.weight / total) * 360;
      return { ...s, start, end: angle, mid: (start + angle) / 2 };
    });
  }, [exercises, selectedExercises, includeLegs]);

  if (!isOpen) return null;

  const setWheelRotation = (deg) => {
    rotationRef.current = deg;
    if (wheelRef.current) wheelRef.current.style.transform = `rotate(${deg}deg)`;
  };

  // Flick the pointer back, then let a short transition spring it home.
  const kickPointer = () => {
    const el = pointerRef.current;
    if (!el) return;
    el.style.transition = 'none';
    el.style.transform = `rotate(${POINTER_KICK_DEG}deg)`;
    requestAnimationFrame(() => {
      el.style.transition = 'transform 120ms ease-out';
      el.style.transform = 'rotate(0deg)';
    });
  };

  const countUp = (target, reduced) => {
    cancelAnimationFrame(countFrameRef.current);
    if (reduced) {
      setDisplay(target);
      setCounting(false);
      return;
    }
    setCounting(true);
    const startedAt = performance.now();
    const step = (now) => {
      const t = Math.min((now - startedAt) / COUNT_UP_MS, 1);
      const k = easeOutCubic(t);
      setDisplay({ sets: Math.round(target.sets * k), reps: Math.round(target.reps * k) });
      if (t < 1) {
        countFrameRef.current = requestAnimationFrame(step);
      } else {
        setCounting(false);
      }
    };
    countFrameRef.current = requestAnimationFrame(step);
  };

  const reveal = (winner, reduced) => {
    const rec = recommendSetsReps(winner.exercise, history[winner.exercise.id]);
    setResult({ exercise: winner.exercise, ...rec });
    setDisplay({ sets: 0, reps: 0 });
    setSpinning(false);
    clearTimeout(confettiTimerRef.current);
    if (!reduced) {
      setConfetti(makeConfetti());
      confettiTimerRef.current = setTimeout(() => setConfetti([]), CONFETTI_MS);
    }
    playWin();
    countUp({ sets: rec.sets, reps: rec.reps }, reduced);
  };

  // After stopping off-centre, pause briefly, then ease the wheel onto the slice centre.
  // The pointer sits at (360 - rotation), so adding `offset` moves it back to the middle.
  const centerOnSlice = (landed, offset, done) => {
    if (Math.abs(offset) < 0.5) {
      done();
      return;
    }
    const pauseUntil = performance.now() + CENTER_PAUSE_MS;
    const step = (now) => {
      if (now < pauseUntil) {
        spinFrameRef.current = requestAnimationFrame(step);
        return;
      }
      const t = Math.min((now - pauseUntil) / CENTER_MS, 1);
      setWheelRotation(landed + offset * easeInOutCubic(t));
      if (t < 1) {
        spinFrameRef.current = requestAnimationFrame(step);
      } else {
        done();
      }
    };
    spinFrameRef.current = requestAnimationFrame(step);
  };

  const spin = () => {
    if (spinning || slices.length < 2) return;
    unlockAudio();
    cancelAnimationFrame(countFrameRef.current);

    const winner = slices[weightedPick(slices)];

    // Stop somewhere inside the winning slice, then glide to its centre afterwards.
    const jitter = (Math.random() - 0.5) * (winner.end - winner.start) * 0.6;
    const target = winner.mid + jitter;
    const from = rotationRef.current;
    const current = ((from % 360) + 360) % 360;
    const delta = (((360 - target - current) % 360) + 360) % 360;
    const reduced = prefersReducedMotion();

    setResult(null);
    setCounting(false);
    setConfetti([]);
    setSpinning(true);

    if (reduced) {
      setWheelRotation(from + delta + jitter);
      reveal(winner, true);
      return;
    }

    const travel = FULL_TURNS * 360 + delta;
    const startedAt = performance.now();
    let lastIndex = sliceIndexAt(slices, from);
    let lastRotation = from;
    let lastTime = startedAt;

    const frame = (now) => {
      const t = Math.min((now - startedAt) / SPIN_MS, 1);
      // One smooth, forward-only slowdown that ends exactly on the target.
      const rotation = from + travel * easeOutQuint(t);
      setWheelRotation(rotation);

      const index = sliceIndexAt(slices, rotation);
      if (index !== lastIndex) {
        const degPerMs = Math.abs(rotation - lastRotation) / Math.max(now - lastTime, 1);
        playTick(Math.min(degPerMs / 1.5, 1));
        kickPointer();
        lastIndex = index;
      }
      lastRotation = rotation;
      lastTime = now;

      if (t < 1) {
        spinFrameRef.current = requestAnimationFrame(frame);
      } else {
        setWheelRotation(from + travel);
        centerOnSlice(from + travel, jitter, () => reveal(winner, false));
      }
    };
    spinFrameRef.current = requestAnimationFrame(frame);
  };

  const handleAdd = () => {
    onAdd({
      exerciseId: String(result.exercise.id),
      sets: Number(result.sets) || 1,
      reps: Number(result.reps) || 1,
    });
    onClose();
  };

  const toggleLegs = (e) => {
    setIncludeLegs(e.target.checked);
    setResult(null);
    setConfetti([]);
  };

  const toggleMute = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };

  const winnerId = result?.exercise.id;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 px-4"
      onClick={() => !spinning && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="exercise-wheel-title"
        className="bg-dark-800 border border-dark-600 rounded-2xl p-6 w-full max-w-sm max-h-[95vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 id="exercise-wheel-title" className="text-lg font-semibold text-white flex items-center gap-2">
            <FerrisWheel className="w-5 h-5 text-brand-500" aria-hidden="true" />
            Exercise Wheel
          </h3>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute wheel sounds' : 'Mute wheel sounds'}
              aria-pressed={muted}
              className="text-gray-400 hover:text-white transition-colors"
            >
              {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={spinning}
              aria-label="Close"
              className="text-gray-400 hover:text-white transition-colors disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-300 mb-4 select-none">
          <input
            type="checkbox"
            checked={includeLegs}
            onChange={toggleLegs}
            disabled={spinning}
            className="w-4 h-4 accent-brand-600"
          />
          Never skip leg day
        </label>

        {slices.length < 2 ? (
          <p className="text-gray-400 text-sm text-center py-10">
            {includeLegs
              ? 'Not enough exercises left to spin. Your workout already has almost all of them.'
              : 'Not enough exercises left to spin. Try ticking "Never skip leg day".'}
          </p>
        ) : (
          <>
            <div className="relative mx-auto w-64 h-64">
              {/* Pointer: outer div positions it, inner div is kicked by each tick. */}
              <div className="absolute left-1/2 -top-1 -translate-x-1/2 z-10" aria-hidden="true">
                <div
                  ref={pointerRef}
                  className="w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-white drop-shadow"
                  style={{ transformOrigin: '50% 0%' }}
                />
              </div>

              {/* Confetti burst from the pointer */}
              {confetti.length > 0 && (
                <div className="absolute left-1/2 top-2 z-20 pointer-events-none" aria-hidden="true">
                  {confetti.map((c) => (
                    <span
                      key={`${winnerId}-${c.id}`}
                      className="absolute left-0 top-0 rounded-sm shadow-sm animate-confetti"
                      style={{
                        width: c.width,
                        height: c.height,
                        backgroundColor: c.color,
                        animationDelay: c.delay,
                        '--dx': c.dx,
                        '--dy': c.dy,
                        '--rot': c.rot,
                      }}
                    />
                  ))}
                </div>
              )}

              <svg
                ref={wheelRef}
                viewBox="-102 -102 204 204"
                className="w-full h-full"
                style={{ transform: `rotate(${rotationRef.current}deg)` }}
                role="img"
                aria-label="Exercise wheel"
              >
                {slices.map((s, i) => {
                  const isLastOdd = slices.length % 2 === 1 && i === slices.length - 1;
                  const fill = isLastOdd ? ODD_LAST_COLOR : SLICE_COLORS[i % 2];
                  const isWinner = winnerId === s.exercise.id;
                  const dimmed = winnerId != null && !isWinner;
                  const sweep = s.end - s.start;
                  const fontSize = Math.max(4, Math.min(8, sweep / 3));
                  return (
                    <g
                      key={s.exercise.id}
                      className={`transition-opacity duration-300 ${dimmed ? 'opacity-40' : 'opacity-100'}`}
                    >
                      <path
                        d={slicePath(s.start, s.end)}
                        fill={fill}
                        stroke={isWinner ? '#ffffff' : '#0f0f0f'}
                        strokeWidth={isWinner ? 2 : 0.75}
                        className={isWinner ? 'motion-safe:animate-slice-pulse' : undefined}
                      />
                      {sweep >= 7 && (
                        <text
                          transform={`rotate(${s.mid - 90})`}
                          x={RADIUS - 6}
                          y={0}
                          textAnchor="end"
                          dominantBaseline="middle"
                          fill="#ffffff"
                          fontSize={fontSize}
                          fontWeight="600"
                        >
                          {shortLabel(s.exercise.name)}
                        </text>
                      )}
                    </g>
                  );
                })}
                <circle r={12} fill="#1a1a1a" stroke="#3a3a3a" strokeWidth={2} />
              </svg>
            </div>

            <p className="text-gray-500 text-xs text-center mt-3">
              Bigger slices pair better with the exercises already in your workout.
            </p>

            {result && (
              <div
                key={winnerId}
                className="card mt-4 space-y-3 motion-safe:animate-pop-in motion-reduce:animate-fade-in"
                aria-live="polite"
              >
                <div className="motion-safe:animate-fade-up [animation-delay:80ms]">
                  <p className="text-white text-xl font-bold leading-tight">{result.exercise.name}</p>
                </div>
                <div className="motion-safe:animate-fade-up [animation-delay:160ms]">
                  <span className="inline-block text-xs font-medium text-brand-100 bg-brand-600/30 border border-brand-600/50 rounded-full px-2.5 py-0.5">
                    {result.exercise.muscleGroup}
                  </span>
                </div>
                <p className="text-gray-300 text-sm motion-safe:animate-fade-up [animation-delay:240ms]">
                  {result.reason}
                </p>
                <div className="grid grid-cols-2 gap-3 motion-safe:animate-fade-up [animation-delay:320ms]">
                  <div>
                    <label className="text-gray-500 text-xs mb-1 block">Sets</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={counting ? display.sets : result.sets}
                      readOnly={counting}
                      onChange={(e) => setResult((r) => ({ ...r, sets: e.target.value }))}
                      className="input-field text-center"
                    />
                  </div>
                  <div>
                    <label className="text-gray-500 text-xs mb-1 block">Reps per set</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={counting ? display.reps : result.reps}
                      readOnly={counting}
                      onChange={(e) => setResult((r) => ({ ...r, reps: e.target.value }))}
                      className="input-field text-center"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-3 mt-4">
              {result ? (
                <>
                  <button
                    type="button"
                    onPointerDown={() => unlockAudio()}
                    onClick={spin}
                    className="btn-secondary flex-1 px-3 whitespace-nowrap"
                  >
                    Spin again
                  </button>
                  <button
                    type="button"
                    onClick={handleAdd}
                    disabled={counting}
                    className="btn-primary flex-1 px-3 whitespace-nowrap"
                  >
                    Add to workout
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onPointerDown={() => unlockAudio()}
                  onClick={spin}
                  disabled={spinning || historyLoading}
                  className="btn-primary flex items-center justify-center gap-2"
                >
                  {spinning || historyLoading ? (
                    <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    'Spin'
                  )}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default ExerciseWheel;
