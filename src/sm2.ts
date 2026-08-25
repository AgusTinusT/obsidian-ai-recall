export interface SM2State {
  interval: number;
  repetition: number;
  easeFactor: number;
  dueDate: string;
}

export const DEFAULT_SM2_STATE: SM2State = {
  interval: 0,
  repetition: 0,
  easeFactor: 2.5,
  dueDate: "",
};

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calculateSM2(score: number, currentState?: Partial<SM2State>): SM2State {
  const state: SM2State = {
    interval: currentState?.interval ?? DEFAULT_SM2_STATE.interval,
    repetition: currentState?.repetition ?? DEFAULT_SM2_STATE.repetition,
    easeFactor: currentState?.easeFactor ?? DEFAULT_SM2_STATE.easeFactor,
    dueDate: currentState?.dueDate ?? formatDate(new Date()),
  };

  // 1. Update easeFactor
  // easeFactor = Math.max(1.3, easeFactor + (0.1 - (5 - score) * (0.08 + (5 - score) * 0.02)))
  state.easeFactor = Math.max(
    1.3,
    state.easeFactor + (0.1 - (5 - score) * (0.08 + (5 - score) * 0.02))
  );

  // 2. Determine repetition and interval
  if (score < 3) {
    state.repetition = 0;
    state.interval = 1;
  } else {
    if (state.repetition === 0) {
      state.interval = 1;
    } else if (state.repetition === 1) {
      state.interval = 3;
    } else {
      state.interval = Math.round(state.interval * state.easeFactor);
    }
    state.repetition += 1;
  }

  // 3. Calculate nextDueDate
  const today = new Date();
  today.setDate(today.getDate() + state.interval);
  state.dueDate = formatDate(today);

  return state;
}
