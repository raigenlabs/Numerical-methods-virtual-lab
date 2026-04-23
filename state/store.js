/**
 * state/store.js
 * IterationStore — reactive in-memory state container (observer / pub-sub pattern)
 * Spec: Section 3.2 of System Design document
 *
 * Schema:
 *   method        {string}  — active algorithm identifier
 *   config        {object}  — validated user configuration snapshot
 *   iterations    {Array}   — array of IterationStep objects
 *   converged     {boolean} — termination flag
 *   finalValue    {number|null} — accepted solution or result
 *   totalIterations {number}
 *   errorHistory  {number[]} — absolute error per step (aligned to iterations)
 *
 * IterationStep:
 *   step          {number}  — integer index (1-based)
 *   variables     {Object}  — key-value pairs of all intermediate values
 *   absoluteError {number}
 *   relativeError {number}
 *   notes         {string}  — diagnostics / pivot swap messages
 */

const IterationStore = (() => {
  /** @type {Object} */
  let _state = _emptyState();

  /** @type {Array<Function>} */
  const _subscribers = [];

  function _emptyState() {
    return {
      method: null,
      config: null,
      iterations: [],
      converged: false,
      finalValue: null,
      totalIterations: 0,
      errorHistory: [],
    };
  }

  /**
   * Register a callback that fires whenever state changes.
   * @param {Function} cb  — called with the updated state object
   * @returns {Function}   — unsubscribe function
   */
  function subscribe(cb) {
    _subscribers.push(cb);
    return () => {
      const idx = _subscribers.indexOf(cb);
      if (idx !== -1) _subscribers.splice(idx, 1);
    };
  }

  /** Notify all registered subscribers */
  function _notify() {
    const snapshot = getState();
    _subscribers.forEach(cb => {
      try { cb(snapshot); } catch (e) { console.error('IterationStore subscriber error:', e); }
    });
  }

  /**
   * Write a complete Result object into the store.
   * Replaces all existing state.
   * @param {Object} result — { method, config, iterations, converged, finalValue, errorHistory }
   */
  function setResult(result) {
    _state = {
      method: result.method || null,
      config: result.config || null,
      iterations: result.iterations || [],
      converged: result.converged || false,
      finalValue: result.finalValue !== undefined ? result.finalValue : null,
      totalIterations: (result.iterations || []).length,
      errorHistory: result.errorHistory || [],
    };
    _notify();
  }

  /**
   * Append a single IterationStep (used in Step mode).
   * @param {Object} step — IterationStep object
   */
  function appendStep(step) {
    _state.iterations.push(step);
    _state.totalIterations = _state.iterations.length;
    if (step.absoluteError !== undefined && step.absoluteError !== null) {
      _state.errorHistory.push(step.absoluteError);
    }
    _notify();
  }

  /**
   * Update convergence status without changing iteration data.
   * @param {boolean} converged
   * @param {number|null} finalValue
   */
  function setConvergence(converged, finalValue) {
    _state.converged = converged;
    _state.finalValue = finalValue;
    _notify();
  }

  /** Reset store to empty state */
  function reset(method) {
    _state = _emptyState();
    if (method) _state.method = method;
    _notify();
  }

  /**
   * Return a shallow copy of the current state.
   * @returns {Object}
   */
  function getState() {
    return { ..._state };
  }

  return { subscribe, setResult, appendStep, setConvergence, reset, getState };
})();
