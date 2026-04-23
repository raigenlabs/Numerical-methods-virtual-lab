/**
 * methods/integration.js
 * Numerical Integration Engine
 *
 * Spec: Section 4.5 of System Design document
 *
 * Implements three quadrature rules:
 *   1. Trapezoidal Rule  — O(h²) accurate
 *      h/2 * [f(x0) + 2·Σf(xi) + f(xn)]
 *
 *   2. Simpson's 1/3 Rule — O(h⁴), n must be even
 *      h/3 * [f(x0) + 4·f(x1) + 2·f(x2) + 4·f(x3) + ... + f(xn)]
 *
 *   3. Simpson's 3/8 Rule — O(h⁴), n must be multiple of 3
 *      3h/8 * [f(x0) + 3·f(x1) + 3·f(x2) + 2·f(x3) + ... + f(xn)]
 *
 * Pure function: solve(config) => Result
 */

const NumericalIntegration = (() => {

  /**
   * @param {Object} config
   *   config.f   {Function}  — integrand f(x)
   *   config.a   {number}    — lower bound
   *   config.b   {number}    — upper bound
   *   config.n   {number}    — number of subintervals
   * @returns {Object} Result
   */
  function solve(config) {
    const { f, a, b, n } = config;

    const h = (b - a) / n;

    // Evaluate all n+1 function values once
    const xs = [];
    const fs = [];
    for (let i = 0; i <= n; i++) {
      const xi = a + i * h;
      xs.push(xi);
      try {
        fs.push(f(xi));
      } catch (e) {
        return {
          method: 'integration', config, iterations: [],
          converged: false, finalValue: null, errorHistory: [],
          error: `Function evaluation failed at x=${xi}: ${e.message}`
        };
      }
    }

    // Subinterval breakdown table (for display)
    const subRows = [];
    for (let i = 0; i < n; i++) {
      subRows.push({ i: i + 1, xi: xs[i], xi1: xs[i + 1], fxi: fs[i], fxi1: fs[i + 1] });
    }

    // ── 1. Trapezoidal Rule ───────────────────────────────────────
    let trapSum = fs[0] + fs[n];
    for (let i = 1; i < n; i++) trapSum += 2 * fs[i];
    const trapResult = (h / 2) * trapSum;

    // ── 2. Simpson's 1/3 Rule (requires even n) ───────────────────
    let simp13Result = null;
    let simp13Note   = '';
    if (n % 2 === 0) {
      let s13Sum = fs[0] + fs[n];
      for (let i = 1; i < n; i++) {
        s13Sum += (i % 2 === 1 ? 4 : 2) * fs[i];
      }
      simp13Result = (h / 3) * s13Sum;
    } else {
      simp13Note = `n=${n} is odd — Simpson's 1/3 requires even n`;
    }

    // ── 3. Simpson's 3/8 Rule (requires n divisible by 3) ─────────
    let simp38Result = null;
    let simp38Note   = '';
    if (n % 3 === 0) {
      let s38Sum = fs[0] + fs[n];
      for (let i = 1; i < n; i++) {
        s38Sum += (i % 3 === 0 ? 2 : 3) * fs[i];
      }
      simp38Result = (3 * h / 8) * s38Sum;
    } else {
      simp38Note = `n=${n} is not a multiple of 3 — Simpson's 3/8 requires n divisible by 3`;
    }

    // Build iteration steps (one step per method for display)
    const iterations = [
      {
        step: 1,
        variables: {
          'Method': 'Trapezoidal Rule',
          'h': h,
          'n': n,
          'Result': trapResult,
          'Error Order': 'O(h²)'
        },
        absoluteError: null, relativeError: null, notes: '',
        rule: 'trapezoidal', result: trapResult
      }
    ];

    if (simp13Result !== null) {
      iterations.push({
        step: 2,
        variables: {
          'Method': "Simpson's 1/3 Rule",
          'h': h,
          'n': n,
          'Result': simp13Result,
          'Error Order': 'O(h⁴)'
        },
        absoluteError: null, relativeError: null, notes: '',
        rule: 'simpson13', result: simp13Result
      });
    }

    if (simp38Result !== null) {
      iterations.push({
        step: simp13Result !== null ? 3 : 2,
        variables: {
          'Method': "Simpson's 3/8 Rule",
          'h': h,
          'n': n,
          'Result': simp38Result,
          'Error Order': 'O(h⁴)'
        },
        absoluteError: null, relativeError: null, notes: '',
        rule: 'simpson38', result: simp38Result
      });
    }

    return {
      method: 'integration',
      config,
      iterations,
      converged: true,
      finalValue: trapResult, // primary result
      errorHistory: [],
      // Extended integration-specific fields
      trapResult,
      simp13Result,
      simp13Note,
      simp38Result,
      simp38Note,
      h,
      n,
      xs,
      fs,
      subRows,
      notes: [simp13Note, simp38Note].filter(Boolean)
    };
  }

  return { solve };
})();
