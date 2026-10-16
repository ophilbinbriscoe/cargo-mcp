// Only observational readiness failures are retryable. A generic timeout from
// a mutation is not evidence that it is safe to submit again.
export function remotePending(message, phase = 'awaiting_remote') {
  const error = new Error(message);
  error.code = 'REMOTE_PENDING';
  error.phase = phase;
  return error;
}
export function operationFailure(error) {
  return {
    status: error.code === 'REMOTE_PENDING' ? 'pending' : 'blocked',
    message: error.message.slice(0, 300),
    ...(error.code === 'REMOTE_PENDING' ? {retryable: true, phase: error.phase} : {})
  };
}
export function creationFailure(error, record, phaseField = 'status', identityField = 'id') {
  const phase = record?.[phaseField];
  if (record && !record[identityField] && ['submitted', 'pending', 'creating', 'uploading', 'submitting'].includes(phase)) {
    return {status: 'blocked', retryable: false, phase: 'needs_review', message: ('Creation may have been submitted without a captured identity; no automatic retry. ' + error.message).slice(0, 300)};
  }
  const result = operationFailure(error);
  if (result.retryable) result.phase = record?.[identityField] ? 'awaiting_confirmation' : 'preparing';
  return result;
}
export const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
// A slow/hung observation cannot overrun the deadline merely because its promise
// has not settled. AbortSignal is advisory; callers must never put writes in reads.
export async function boundedObservation(read, {timeoutMs, message = 'Remote observation deadline reached'} = {}) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw remotePending(message);
  const controller = new AbortController();
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(() => read({signal: controller.signal, timeoutMs})),
      new Promise((_, reject) => { timer = setTimeout(() => {controller.abort(); reject(remotePending(message));}, timeoutMs); })
    ]);
  } finally { clearTimeout(timer); }
}
// When wrapping a mutation, the caller must check this budget immediately before
// submission and journal ambiguity. A raced promise alone cannot cancel a write.
export function remoteBudget(timeoutMs = 180000) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('Invalid remote operation deadline');
  const end = performance.now() + timeoutMs;
  let expired = false;
  const remaining = () => expired ? 0 : Math.max(0, end - performance.now());
  const check = () => { if (!remaining()) throw remotePending('Remote operation hard deadline reached'); };
  return {remaining, check, run: fn => boundedObservation(args => {
    args.signal.addEventListener('abort', () => { expired = true; }, {once: true});
    check(); return fn(args);
  }, {timeoutMs: remaining(), message: 'Remote operation hard deadline reached'})};
}
const transientObservation = error => error.code === 'REMOTE_PENDING' || error.name === 'TimeoutError' || /net::ERR_(?:TIMED_OUT|CONNECTION_RESET|CONNECTION_CLOSED|NETWORK_CHANGED)/.test(error.message);
export async function observeStable(read, {
  accept = () => true, timeoutMs = 45000, initialDelayMs = 100, maxDelayMs = 1000,
  now = () => performance.now(), sleep = delay, message = 'Remote state has not finished loading'
} = {}) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || !Number.isFinite(initialDelayMs) || !Number.isFinite(maxDelayMs) || initialDelayMs <= 0 || maxDelayMs <= 0) throw new Error('Invalid observation timing');
  const deadline = now() + timeoutMs;
  let previous, pause = Math.min(initialDelayMs, maxDelayMs);
  while (now() < deadline) {
    try {
      const value = await boundedObservation(read, {timeoutMs: deadline - now(), message});
      if (now() >= deadline) break;
      if (accept(value)) {
        const signature = JSON.stringify(value);
        if (signature === previous) return value;
        previous = signature;
      } else previous = undefined;
    } catch (error) {
      if (!transientObservation(error)) throw error;
      previous = undefined;
    }
    const remaining = deadline - now();
    if (remaining <= 0) break;
    await boundedObservation(() => sleep(Math.min(pause, remaining)), {timeoutMs: remaining, message});
    pause = Math.min(maxDelayMs, pause * 2);
  }
  throw remotePending(message);
}
export async function observeReadiness(run, message) {
  try { return await run(); }
  catch (error) {
    if (error.name === 'TimeoutError' || /net::ERR_(?:TIMED_OUT|CONNECTION_RESET|CONNECTION_CLOSED|NETWORK_CHANGED)/.test(error.message)) {
      throw remotePending(message);
    }
    throw error;
  }
}
