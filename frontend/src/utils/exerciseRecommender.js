// Muscle groups that pair well together within one workout.
export const PAIRING = {
  Chest: ['Shoulders', 'Triceps'],
  Shoulders: ['Chest', 'Triceps'],
  Triceps: ['Chest', 'Shoulders'],
  Back: ['Biceps'],
  Biceps: ['Back'],
  Legs: ['Core'],
  'Full Body': ['Core'],
  Core: ['Legs', 'Full Body'],
};

const COMPOUND_GROUPS = ['Chest', 'Back', 'Legs', 'Full Body'];
const LEG_GROUP = 'Legs';

const MAX_SETS = 5;
const MAX_REPS = 12;
const RESET_REPS = 8;
const MIN_REPS = 5;
const STRUGGLE_RATIO = 0.8;

/** Exercises that can land on the wheel: not already in the workout, legs only when asked. */
export const getCandidates = (allExercises, selectedRows, includeLegs) => {
  const taken = new Set(selectedRows.map((row) => String(row.exerciseId)).filter(Boolean));
  return allExercises.filter(
    (ex) => !taken.has(String(ex.id)) && (includeLegs || ex.muscleGroup !== LEG_GROUP)
  );
};

/** Muscle groups of the exercises already in the workout (with repeats). */
export const getSelectedGroups = (allExercises, selectedRows) => {
  const byId = new Map(allExercises.map((ex) => [String(ex.id), ex]));
  return selectedRows
    .map((row) => byId.get(String(row.exerciseId))?.muscleGroup)
    .filter(Boolean);
};

/** Slice weight: bigger when it pairs with the workout, smaller when its group is already used. */
export const getWeight = (exercise, selectedGroups) => {
  let weight = 1;
  const group = exercise.muscleGroup;
  const pairs = PAIRING[group] || [];
  if (selectedGroups.some((g) => pairs.includes(g))) weight *= 2;
  const sameGroupCount = selectedGroups.filter((g) => g === group).length;
  weight *= 0.5 ** sameGroupCount;
  return weight;
};

/** Picks an index from items with a `weight`, proportionally. */
export const weightedPick = (items) => {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < items.length; i += 1) {
    roll -= items[i].weight;
    if (roll < 0) return i;
  }
  return items.length - 1;
};

const defaultFor = (exercise) => {
  const compound = COMPOUND_GROUPS.includes(exercise.muscleGroup);
  return compound ? { sets: 4, reps: 8 } : { sets: 3, reps: 12 };
};

/**
 * Suggests sets and reps from the user's last sessions of this exercise.
 * `history` is the array returned by the API for this exercise, newest first.
 */
export const recommendSetsReps = (exercise, history) => {
  const last = history?.[0];
  if (!last || last.sets.length === 0) {
    const { sets, reps } = defaultFor(exercise);
    return { sets, reps, reason: `First time: starting at ${sets}×${reps}.` };
  }

  const sets = last.sets.length;
  const reps = Math.max(...last.sets.map((s) => s.targetReps));
  const target = last.sets.reduce((sum, s) => sum + s.targetReps, 0);
  const done = last.sets.reduce((sum, s) => sum + (s.actualReps ?? s.targetReps), 0);
  const hitAll = last.sets.every((s) => (s.actualReps ?? s.targetReps) >= s.targetReps);
  const previous = `${sets}×${reps}`;

  if (hitAll) {
    if (reps + 1 > MAX_REPS && sets < MAX_SETS) {
      return {
        sets: sets + 1,
        reps: RESET_REPS,
        reason: `You completed ${previous} last time: add a set, try ${sets + 1}×${RESET_REPS}.`,
      };
    }
    const nextReps = Math.min(reps + 1, MAX_REPS + 3);
    return {
      sets,
      reps: nextReps,
      reason: `You completed ${previous} last time: try ${sets}×${nextReps}.`,
    };
  }

  if (target > 0 && done / target < STRUGGLE_RATIO) {
    const easier = Math.max(reps - 2, MIN_REPS);
    return {
      sets,
      reps: easier,
      reason: `Last time ${previous} was tough (${done}/${target} reps): try ${sets}×${easier}.`,
    };
  }

  return {
    sets,
    reps,
    reason: `Almost there last time (${done}/${target} reps): repeat ${previous}.`,
  };
};
