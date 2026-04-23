/**
 * methods/bisection.js
 * Bisection Method Root-Finding Engine
 *
 * Spec: Section 4.3 of System Design document
 *
 * Mathematical Foundation:
 *   IVT guarantees root in [a,b] when f(a)·f(b) < 0.
 *   Error bound after n steps: (b - a) / 2^n
 *
 *   Algorithm:
 *     c = (a + b) / 2
 *     if sign(f(c)) == sign(f(a)) → a = c
 *     else                         → b = c
 *
 * Pure function: solve(config) => Result
 */

const Bisection = (() => {

  /**
   * @param {Object} config
   *   config.f        {Function} — f(x)
   *   config.a        {number}   — left bracket
   *   config.b        {number}   — right bracket
   *   config.tol      {number}   — convergence tolerance
   *   config.maxIter  {number}
   * @returns {Object} Result
   */
  function solve(config) {
    const { f, tol, maxIter } = config;
    let a = config.a;
    let b = config.b;

    const iterations  = [];
    const errorHistory = [];

    // Validate bracket condition
    let fa, fb;
    try {
      fa = f(a);
      fb = f(b);
    } catch (e) {
      return {
        method: 'bisection', config, iterations: [], converged: false,
        finalValue: null, errorHistory: [],
        error: `Function evaluation failed: ${e.message}`
      };
    }

    if (Math.sign(fa) === Math.sign(fb)) {
      return {
        method: 'bisection', config, iterations: [], converged: false,
        finalValue: null, errorHistory: [],
        error: `Bracket condition violated: f(a) and f(b) must have opposite signs. f(${a})=${fa.toPrecision(5)}, f(${b})=${fb.toPrecision(5)}`
      };
    }

    let converged = false;

    for (let i = 1; i <= maxIter; i++) {
      const c        = (a + b) / 2;
      let fc;
      try {
        fc = f(c);
      } catch (e) {
        iterations.push({
          step: i,
          variables: { a, b, c, 'f(a)': fa, 'f(b)': fb, 'f(c)': NaN, 'Error Bound': NaN },
          absoluteError: NaN, relativeError: NaN,
          notes: `Evaluation error at c: ${e.message}`
        });
        break;
      }

      const absError = (b - a) / 2; // guaranteed error bound
      const relError = absError / (Math.abs(c) + 1e-15);

      iterations.push({
        step: i,
        variables: {
          'a':           a,
          'b':           b,
          'c = (a+b)/2': c,
          'f(a)':        fa,
          'f(b)':        fb,
          'f(c)':        fc,
          'Error Bound': absError
        },
        absoluteError: absError,
        relativeError: relError,
        notes: ''
      });

      errorHistory.push(absError);

      // Termination check
      if (Math.abs(fc) < tol || absError < tol) {
        converged = true;
        a = b = c; // record final value
        break;
      }

      // Update bracket
      if (Math.sign(fc) === Math.sign(fa)) {
        a  = c;
        fa = fc;
      } else {
        b  = c;
        fb = fc;
      }
    }

    return {
      method: 'bisection',
      config,
      iterations,
      converged,
      finalValue: (a + b) / 2,
      errorHistory
    };
  }

  return { solve };
})();
