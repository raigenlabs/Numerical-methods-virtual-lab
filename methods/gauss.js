/**
 * methods/gauss.js
 * Gaussian Elimination with Partial Pivoting
 *
 * Spec: Section 4.4 of System Design document
 *
 * Solves Ax = b by:
 *   1. Building augmented matrix [A | b]
 *   2. Forward elimination with partial pivoting (swap row with max |pivot|)
 *   3. Back substitution to recover solution vector x
 *
 * Each elimination step is captured for display.
 *
 * Pure function: solve(config) => Result
 */

const GaussElimination = (() => {

  /**
   * Deep-copy a 2D array of numbers
   * @param {number[][]} m
   * @returns {number[][]}
   */
  function copyMatrix(m) {
    return m.map(row => [...row]);
  }

  /**
   * Format a 2D matrix snapshot as a plain array of arrays (for display)
   * @param {number[][]} m
   * @returns {number[][]}
   */
  function snapshotMatrix(m) {
    return m.map(row => row.map(v => parseFloat(v.toPrecision(10))));
  }

  /**
   * @param {Object} config
   *   config.A       {number[][]}  — n×n coefficient matrix
   *   config.b       {number[]}    — constants vector (length n)
   * @returns {Object} Result
   */
  function solve(config) {
    const { A, b } = config;
    const n = A.length;

    // Build augmented matrix [A | b]
    let M = A.map((row, i) => [...row, b[i]]);

    const iterations  = [];
    const errorHistory = [];
    let stepIndex = 0;

    // ── FORWARD ELIMINATION ──────────────────────────────────────
    for (let col = 0; col < n; col++) {
      // ── Partial Pivoting: find row with max |M[row][col]| ──
      let maxVal = Math.abs(M[col][col]);
      let maxRow = col;
      for (let row = col + 1; row < n; row++) {
        if (Math.abs(M[row][col]) > maxVal) {
          maxVal = Math.abs(M[row][col]);
          maxRow = row;
        }
      }

      // Swap rows if needed
      let swapNote = '';
      if (maxRow !== col) {
        [M[col], M[maxRow]] = [M[maxRow], M[col]];
        swapNote = `Row swap: R${col + 1} ↔ R${maxRow + 1} (partial pivot)`;
        stepIndex++;
        iterations.push({
          step: stepIndex,
          variables: {
            operation: swapNote,
            matrix: snapshotMatrix(M),
          },
          absoluteError: null,
          relativeError: null,
          notes: swapNote,
          matrixSnapshot: snapshotMatrix(M),
          operationType: 'swap'
        });
      }

      // ── Elimination rows below pivot ──
      for (let row = col + 1; row < n; row++) {
        if (Math.abs(M[col][col]) < 1e-15) {
          // Singular or near-singular pivot
          iterations.push({
            step: stepIndex + 1,
            variables: { operation: 'Near-zero pivot detected — system may be singular' },
            absoluteError: null, relativeError: null,
            notes: '⚠ Near-zero pivot — system may be singular or ill-conditioned',
            matrixSnapshot: snapshotMatrix(M),
            operationType: 'warning'
          });
          break;
        }
        const factor = M[row][col] / M[col][col];
        for (let k = col; k <= n; k++) {
          M[row][k] -= factor * M[col][k];
        }
        stepIndex++;
        const opLabel = `R${row + 1} ← R${row + 1} - (${factor.toPrecision(5)}) × R${col + 1}`;
        iterations.push({
          step: stepIndex,
          variables: {
            operation: opLabel,
            factor: factor,
            matrix: snapshotMatrix(M),
          },
          absoluteError: null,
          relativeError: null,
          notes: opLabel,
          matrixSnapshot: snapshotMatrix(M),
          operationType: 'elimination'
        });
      }
    }

    // ── BACK SUBSTITUTION ─────────────────────────────────────────
    const x = new Array(n).fill(0);
    for (let row = n - 1; row >= 0; row--) {
      let sum = M[row][n];
      for (let j = row + 1; j < n; j++) {
        sum -= M[row][j] * x[j];
      }
      if (Math.abs(M[row][row]) < 1e-15) {
        x[row] = NaN; // Singular
      } else {
        x[row] = sum / M[row][row];
      }
    }

    // ── Residual calculation: r = b - Ax ──────────────────────────
    const residual = b.map((bi, i) => {
      const Axi = A[i].reduce((acc, aij, j) => acc + aij * x[j], 0);
      return bi - Axi;
    });

    const maxResidual = Math.max(...residual.map(Math.abs));
    const converged   = !x.some(isNaN) && maxResidual < 1e-8;

    return {
      method: 'gauss',
      config,
      iterations,
      converged,
      finalValue: x,        // solution vector
      errorHistory: [maxResidual],
      residual,
      solutionVector: x,
      upperTriangular: snapshotMatrix(M)
    };
  }

  return { solve };
})();
