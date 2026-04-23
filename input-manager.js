/**
 * input-manager.js
 * InputManager — parses and validates all user-entered parameters
 *
 * Spec: Section 3.1 (Stage 2) of System Design document
 *
 * - All user-supplied function strings are evaluated ONLY through
 *   math.js's evaluate() API — never via native eval() (XSS prevention).
 * - Returns a validated Config object or throws a descriptive error.
 */

const InputManager = (() => {

  /**
   * Compile a math.js safe function from a string expression.
   * @param {string} exprStr — e.g. "x^3 - x - 2"
   * @returns {Function}     — f(x: number) => number
   * @throws {Error} if expression is invalid
   */
  function compileFunction(exprStr) {
    if (!exprStr || exprStr.trim() === '') {
      throw new Error('Function expression is empty.');
    }

    // Sanitise: strip any characters that have no role in math expressions
    // (security layer on top of math.js sandboxing)
    const dangerous = /(import|require|fetch|XMLHttpRequest|eval|Function|window|document|process)/i;
    if (dangerous.test(exprStr)) {
      throw new Error('Invalid expression: contains disallowed keywords.');
    }

    let compiled;
    try {
      compiled = math.compile(exprStr);
    } catch (e) {
      throw new Error(`Cannot parse expression "${exprStr}": ${e.message}`);
    }

    // Return a pure JS function using math.js scope
    return function f(x) {
      try {
        const result = compiled.evaluate({ x });
        if (typeof result !== 'number' || !isFinite(result)) {
          return NaN;
        }
        return result;
      } catch (e) {
        return NaN;
      }
    };
  }

  /**
   * Validate Newton-Raphson config
   * @param {Object} raw  — raw DOM values
   * @returns {Object} validated Config
   */
  function parseNewton(raw) {
    const f   = compileFunction(raw.funcStr);
    const x0  = parseFloat(raw.x0);
    const tol = parseFloat(raw.tol);
    const maxIter = parseInt(raw.maxIter, 10);

    if (isNaN(x0))      throw new Error('Initial guess x₀ must be a number.');
    if (isNaN(tol) || tol <= 0) throw new Error('Tolerance must be a positive number.');
    if (isNaN(maxIter) || maxIter < 1) throw new Error('Max iterations must be ≥ 1.');

    // Quick check: can we evaluate f(x0)?
    const testVal = f(x0);
    if (isNaN(testVal)) throw new Error(`f(x₀) = f(${x0}) is undefined — check your function.`);

    return { f, funcStr: raw.funcStr, x0, tol, maxIter };
  }

  /**
   * Validate Bisection config
   * @param {Object} raw
   * @returns {Object} validated Config
   */
  function parseBisection(raw) {
    const f   = compileFunction(raw.funcStr);
    const a   = parseFloat(raw.a);
    const b   = parseFloat(raw.b);
    const tol = parseFloat(raw.tol);
    const maxIter = parseInt(raw.maxIter, 10);

    if (isNaN(a))       throw new Error('Lower bound a must be a number.');
    if (isNaN(b))       throw new Error('Upper bound b must be a number.');
    if (a >= b)         throw new Error('Interval a must be strictly less than b.');
    if (isNaN(tol) || tol <= 0) throw new Error('Tolerance must be a positive number.');
    if (isNaN(maxIter) || maxIter < 1) throw new Error('Max iterations must be ≥ 1.');

    return { f, funcStr: raw.funcStr, a, b, tol, maxIter };
  }

  /**
   * Validate Gauss Elimination config
   * @param {Object} raw
   *   raw.size  {number}    — system dimension n
   *   raw.cells {NodeList} — all matrix input elements in row-major order
   * @returns {Object} validated Config
   */
  function parseGauss(raw) {
    const n = raw.size;
    const A = [];
    const b = [];

    const cells = raw.cells; // flat array: row0=[c0,c1,...,cn-1,rhs0], row1=[...], ...
    let idx = 0;
    for (let i = 0; i < n; i++) {
      const row = [];
      for (let j = 0; j < n; j++) {
        const val = parseFloat(cells[idx++]);
        if (isNaN(val)) throw new Error(`Matrix cell A[${i + 1}][${j + 1}] is not a number.`);
        row.push(val);
      }
      const rhsVal = parseFloat(cells[idx++]);
      if (isNaN(rhsVal)) throw new Error(`RHS b[${i + 1}] is not a number.`);
      A.push(row);
      b.push(rhsVal);
    }

    // Check for all-zero rows (trivially singular)
    for (let i = 0; i < n; i++) {
      if (A[i].every(v => v === 0) && b[i] === 0) {
        throw new Error(`Row ${i + 1} is all zeros — system has infinitely many solutions.`);
      }
    }

    return { A, b, size: n };
  }

  /**
   * Validate Numerical Integration config
   * @param {Object} raw
   * @returns {Object} validated Config
   */
  function parseIntegration(raw) {
    const f = compileFunction(raw.funcStr);
    const a = parseFloat(raw.a);
    const b = parseFloat(raw.b);
    const n = parseInt(raw.n, 10);

    if (isNaN(a))           throw new Error('Lower bound a must be a number.');
    if (isNaN(b))           throw new Error('Upper bound b must be a number.');
    if (a >= b)             throw new Error('Lower bound a must be strictly less than b.');
    if (isNaN(n) || n < 2) throw new Error('Number of subintervals n must be ≥ 2.');
    if (n > 10000)          throw new Error('n too large (max 10000) — reduce for performance.');

    // Quick evaluation check
    const testVal = f(a);
    if (isNaN(testVal)) throw new Error(`f(a) = f(${a}) is undefined — check your function.`);

    return { f, funcStr: raw.funcStr, a, b, n };
  }

  return { compileFunction, parseNewton, parseBisection, parseGauss, parseIntegration };
})();
