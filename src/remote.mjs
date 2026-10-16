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
export async function observeStable(read, {
  accept = () => true, timeoutMs = 45000, initialDelayMs = 100, maxDelayMs = 1000,
  now = Date.now, sleep = delay, message = 'Remote state has not finished loading'
} = {}) {
  const deadline = now() + timeoutMs;
  let previous, pause = initialDelayMs;
  do {
    const value = await read();
    if (accept(value)) {
      const signature = JSON.stringify(value);
      if (signature === previous) return value;
      previous = signature;
    } else previous = undefined;
    const remaining = deadline - now();
    if (remaining <= 0) break;
    await sleep(Math.min(pause, remaining));
    pause = Math.min(maxDelayMs, pause * 2);
  } while (now() <= deadline);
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
