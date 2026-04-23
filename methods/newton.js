/**
 * methods/newton.js
 * Newton-Raphson Root-Finding Engine
 *
 * Spec: Section 4.2 of System Design document
 *
 * Mathematical Foundation:
 *   x_{n+1} = x_n - f(x_n) / f'(x_n)
 *
 * Derivative: Central-difference approximation
 *   f'(x) ≈ [f(x+h) - f(x-h)] / 2h,  h = 1e-7   (O(h²) accuracy)
 *
 * Termination: |x_new - x| < tol  OR  iterations == maxIter
 *
 * Pure function: solve(config) => Result
 * No side effects, no global state access.
 */

const NewtonRaphson = (() => {

  const H = 1e-7; // step size for central-difference derivative

  /**
   * Central-difference numerical derivative
   * @param {Function} f
   * @param {number} x
   * @returns {number}
   */
  function centralDiff(f, x) {
    return (f(x + H) - f(x - H)) / (2 * H);
  }

  /**
   * Main solver — pure function
   * @param {Object} config
   *   config.f         {Function}  — f(x) parsed from user input
   *   config.x0        {number}    — initial guess
   *   config.tol       {number}    — convergence tolerance
   *   config.maxIter   {number}    — maximum iterations
   * @returns {Object} Result
   *   result.method      'newton'
   *   result.config      config snapshot
   *   result.iterations  IterationStep[]
   *   result.converged   boolean
   *   result.finalValue  number
   *   result.errorHistory number[]
   */
  function solve(config) {
    const { f, x0, tol, maxIter } = config;

    const iterations = [];
    const errorHistory = [];

    let x = x0;
    let converged = false;

    for (let i = 1; i <= maxIter; i++) {
      let fx, fpx;

      try {
        fx  = f(x);
        fpx = centralDiff(f, x);
      } catch (e) {
        iterations.push({
          step: i, variables: { xn: x, 'f(xn)': NaN, "f'(xn)": NaN, x_new: NaN },
          absoluteError: NaN, relativeError: NaN,
          notes: `Evaluation error: ${e.message}`
        });
        break;
      }

      // Guard: zero derivative (inflection / flat region)
      if (Math.abs(fpx) < 1e-12) {
        iterations.push({
          step: i,
          variables: { xn: x, 'f(xn)': fx, "f'(xn)": fpx, x_new: NaN },
          absoluteError: NaN, relativeError: NaN,
          notes: '⚠ Zero derivative encountered — method halted'
        });
        break;
      }

      const x_new      = x - fx / fpx;
      const absError   = Math.abs(x_new - x);
      const relError   = absError / (Math.abs(x_new) + 1e-15);

      iterations.push({
        step: i,
        variables: {
          'xₙ':   x,
          'f(xₙ)': fx,
          "f'(xₙ)": fpx,
          'xₙ₊₁': x_new,
          '|Abs Error|': absError,
          'Rel Error %': relError * 100
        },
        absoluteError: absError,
        relativeError: relError,
        notes: ''
      });

      errorHistory.push(absError);
      x = x_new;

      if (absError < tol) {
        converged = true;
        break;
      }
    }

    return {
      method: 'newton',
      config,
      iterations,
      converged,
      finalValue: x,
      errorHistory
    };
  }

  return { solve };
})();
