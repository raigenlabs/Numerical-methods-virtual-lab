/**
 * app.js
 * AppController — Central orchestrator
 *
 * Spec: Section 2.3 & 3.1 of System Design document
 *
 * Responsibilities:
 *  - Wires all DOM events (tabs, solve, step, reset, export, copy, theme)
 *  - Dispatches validated Config to the correct method module
 *  - Writes Result to IterationStore
 *  - Coordinates TableDisplay rendering
 *  - Manages step-by-step mode state
 *  - Handles preset population
 *  - Manages Gauss matrix size changes
 */

(function AppController() {

  // ── Active method state ────────────────────────────────────────
  let _activeMethod = 'newton'; // 'newton' | 'bisection' | 'gauss' | 'integration'

  // Step mode state per method
  const _stepState = {
    newton: { running: false, result: null, cursor: 0 },
    bisection: { running: false, result: null, cursor: 0 },
    gauss: { running: false, result: null, cursor: 0 },
    integration: { running: false, result: null, cursor: 0 },
  };

  // ── DOM references ─────────────────────────────────────────────
  const $ = id => document.getElementById(id);

  // ── Number formatting ──────────────────────────────────────────
  function fmt(n, sigFigs = 10) {
    if (n === null || n === undefined) return '—';
    if (typeof n !== 'number')        return String(n);
    if (isNaN(n))                     return 'NaN';
    if (!isFinite(n))                 return n > 0 ? '+∞' : '−∞';
    if (Math.abs(n) === 0)            return '0';
    if (Math.abs(n) < 1e-4 || Math.abs(n) > 1e8) return n.toExponential(6);
    return parseFloat(n.toPrecision(sigFigs)).toString();
  }

  // ── Status bar ─────────────────────────────────────────────────
  function setStatus(msg, state = '') {
    $('statusText').textContent = msg;
    const dot = $('statusDot');
    dot.className = 'status-dot';
    if (state) dot.classList.add(state);
  }

  // ── Error display ──────────────────────────────────────────────
  function showError(msg) {
    const banner = $('inputError');
    banner.textContent = '⚠ ' + msg;
    banner.classList.remove('hidden');
  }

  function clearError() {
    $('inputError').classList.add('hidden');
    $('inputError').textContent = '';
  }

  // ── Method Tab switching ───────────────────────────────────────
  function switchMethod(method) {
    _activeMethod = method;

    // Tab buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.method === method);
      btn.setAttribute('aria-selected', btn.dataset.method === method);
    });

    // Input sections
    document.querySelectorAll('.input-section').forEach(sec => sec.classList.add('hidden'));
    $(`inputs-${method}`).classList.remove('hidden');

    // Method label
    const labels = {
      newton: 'Newton-Raphson',
      bisection: 'Bisection Method',
      gauss: 'Gauss Elimination',
      integration: 'Numerical Integration'
    };
    $('methodLabel').textContent = labels[method];

    // Reset the output panel when switching methods
    resetOutput();
    IterationStore.reset(method);
  }

  // ── Reset output panel ─────────────────────────────────────────
  function resetOutput() {
    // Reset step state
    const ss = _stepState[_activeMethod];
    ss.running = false;
    ss.result  = null;
    ss.cursor  = 0;

    // DOM
    $('emptyState').classList.remove('hidden');
    $('tableScroll').classList.add('hidden');
    $('summaryStats').classList.add('hidden');
    $('convergenceBadge').classList.add('hidden');
    $('convergenceBadge').textContent = '';

    $('tableHead').innerHTML = '';
    $('tableBody').innerHTML = '';

    $('statIter').textContent  = '—';
    $('statFinal').textContent = '—';
    $('statError').textContent = '—';
    $('statConv').textContent  = '—';

    updateSummaryCard(null);
    ChartRenderer.destroyAll();

    setStatus('Ready');
    clearError();
  }

  // ── Get raw input values for active method ─────────────────────
  function getRawInputs() {
    const m = _activeMethod;

    if (m === 'newton') {
      return {
        funcStr:  $('nr-func').value.trim(),
        x0:       $('nr-x0').value,
        tol:      $('nr-tol').value,
        maxIter:  $('nr-max').value
      };
    }
    if (m === 'bisection') {
      return {
        funcStr:  $('bi-func').value.trim(),
        a:        $('bi-a').value,
        b:        $('bi-b').value,
        tol:      $('bi-tol').value,
        maxIter:  $('bi-max').value
      };
    }
    if (m === 'gauss') {
      const n     = parseInt($('gauss-size').value, 10);
      const cells = Array.from(document.querySelectorAll('.matrix-cell')).map(c => c.value);
      return { size: n, cells };
    }
    if (m === 'integration') {
      return {
        funcStr: $('int-func').value.trim(),
        a:       $('int-a').value,
        b:       $('int-b').value,
        n:       $('int-n').value
      };
    }
  }

  // ── Parse & validate inputs ────────────────────────────────────
  function parseInputs() {
    const raw = getRawInputs();
    switch (_activeMethod) {
      case 'newton':      return InputManager.parseNewton(raw);
      case 'bisection':   return InputManager.parseBisection(raw);
      case 'gauss':       return InputManager.parseGauss(raw);
      case 'integration': return InputManager.parseIntegration(raw);
    }
  }

  // ── Run algorithm and get result object ────────────────────────
  function runAlgorithm(config) {
    switch (_activeMethod) {
      case 'newton':      return NewtonRaphson.solve(config);
      case 'bisection':   return Bisection.solve(config);
      case 'gauss':       return GaussElimination.solve(config);
      case 'integration': return NumericalIntegration.solve(config);
    }
  }

  // ── SOLVE ALL ──────────────────────────────────────────────────
  function solveAll() {
    clearError();
    resetOutput();
    setStatus('Computing…', 'running');

    let config;
    try {
      config = parseInputs();
    } catch (e) {
      showError(e.message);
      setStatus('Input error', 'diverged');
      return;
    }

    const result = runAlgorithm(config);

    // Handle error returned from solver (e.g. bad bracket)
    if (result.error) {
      showError(result.error);
      setStatus('Solver error', 'diverged');
      return;
    }

    // Write to store (triggers subscribers)
    IterationStore.setResult(result);

    // Render output
    renderTable(result);
    renderSummaryStats(result);
    updateConvergenceBadge(result);
    updateSummaryCard(result);

    // Charts rendered in animation frame for performance
    requestAnimationFrame(() => {
      ChartRenderer.renderConvergenceChart(IterationStore.getState());
      ChartRenderer.renderErrorChart(IterationStore.getState());
    });

    setStatus(
      result.converged
        ? `Converged in ${result.iterations.length} iteration(s)`
        : `Max iterations reached (${result.iterations.length})`,
      result.converged ? 'converged' : 'diverged'
    );
  }

  // ── STEP MODE ──────────────────────────────────────────────────
  function stepOnce() {
    const ss = _stepState[_activeMethod];

    // First step: parse inputs and run full algorithm, then reveal step 1
    if (!ss.running) {
      clearError();
      resetOutput();

      let config;
      try {
        config = parseInputs();
      } catch (e) {
        showError(e.message);
        setStatus('Input error', 'diverged');
        return;
      }

      const result = runAlgorithm(config);

      if (result.error) {
        showError(result.error);
        setStatus('Solver error', 'diverged');
        return;
      }

      ss.result  = result;
      ss.cursor  = 0;
      ss.running = true;

      // Show table (initially empty)
      $('emptyState').classList.add('hidden');
      $('tableScroll').classList.remove('hidden');
      $('summaryStats').classList.remove('hidden');
      buildTableHeaders(result);
    }

    const result = ss.result;
    if (ss.cursor >= result.iterations.length) {
      // All steps revealed
      setStatus('All steps revealed', result.converged ? 'converged' : 'diverged');
      updateConvergenceBadge(result);
      updateSummaryCard(result);
      requestAnimationFrame(() => {
        ChartRenderer.renderConvergenceChart(IterationStore.getState());
        ChartRenderer.renderErrorChart(IterationStore.getState());
      });
      return;
    }

    // Reveal next row
    const step = result.iterations[ss.cursor];
    IterationStore.appendStep(step);
    appendTableRow(step, ss.cursor, result);
    ss.cursor++;

    renderSummaryStats({ ...result, iterations: result.iterations.slice(0, ss.cursor) });

    // Partial chart update
    requestAnimationFrame(() => {
      ChartRenderer.renderConvergenceChart(IterationStore.getState());
      ChartRenderer.renderErrorChart(IterationStore.getState());
    });

    setStatus(`Step ${ss.cursor} of ${result.iterations.length}`, 'running');

    if (ss.cursor >= result.iterations.length) {
      updateConvergenceBadge(result);
      updateSummaryCard(result);
      setStatus(
        result.converged ? `Converged at step ${ss.cursor}` : 'Max iterations reached',
        result.converged ? 'converged' : 'diverged'
      );
    }
  }

  // ── TABLE RENDERING ────────────────────────────────────────────

  function getColumnKeys(result) {
    if (!result.iterations.length) return [];
    const m = _activeMethod;

    if (m === 'gauss') {
      return ['Step', 'Operation', 'Notes'];
    }

    if (m === 'integration') {
      return ['Step', 'Method', 'h', 'n', 'Result', 'Error Order'];
    }

    const firstVars = result.iterations[0].variables;
    return ['Step', ...Object.keys(firstVars)];
  }

  function buildTableHeaders(result) {
    const cols = getColumnKeys(result);
    const head = $('tableHead');
    const tr = document.createElement('tr');
    cols.forEach(c => {
      const th = document.createElement('th');
      th.textContent = c;
      tr.appendChild(th);
    });
    head.appendChild(tr);
  }

  function appendTableRow(step, index, result) {
    const cols = getColumnKeys(result);
    const tbody = $('tableBody');
    const tr = document.createElement('tr');
    tr.classList.add('highlight-new');
    if (result.converged && index === result.iterations.length - 1) {
      tr.classList.add('converged-row');
    }

    cols.forEach(col => {
      const td = document.createElement('td');
      if (col === 'Step') {
        td.textContent = step.step;
      } else if (col === 'Operation' || col === 'Notes') {
        td.textContent = step.notes || '';
        td.className   = 'notes-cell';
      } else {
        const val = step.variables[col];
        td.textContent = val !== undefined ? fmt(val) : '—';
      }
      tr.appendChild(td);
    });

    tbody.appendChild(tr);

    // Scroll to bottom
    const scroll = $('tableScroll');
    scroll.scrollTop = scroll.scrollHeight;

    // Remove animation class after it finishes
    setTimeout(() => tr.classList.remove('highlight-new'), 350);
  }

  function renderTable(result) {
    if (_activeMethod === 'gauss') {
      renderGaussTable(result);
      return;
    }
    if (_activeMethod === 'integration') {
      renderIntegrationTable(result);
      return;
    }

    if (!result.iterations.length) return;

    $('emptyState').classList.add('hidden');
    $('tableScroll').classList.remove('hidden');
    $('summaryStats').classList.remove('hidden');

    const thead = $('tableHead');
    const tbody = $('tableBody');
    thead.innerHTML = '';
    tbody.innerHTML = '';

    buildTableHeaders(result);
    result.iterations.forEach((step, idx) => appendTableRow(step, idx, result));
  }

  function renderGaussTable(result) {
    $('emptyState').classList.add('hidden');
    $('tableScroll').classList.remove('hidden');
    $('summaryStats').classList.remove('hidden');

    const container = $('tableContainer');

    // Clear and use a custom display for Gauss
    const scroll = $('tableScroll');
    scroll.innerHTML = '';

    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'padding: 16px; overflow-y: auto; height: 100%;';

    // Render each elimination step
    result.iterations.forEach(step => {
      const label = document.createElement('div');
      label.className = 'step-label';
      label.textContent = `Step ${step.step}`;
      wrapper.appendChild(label);

      const note = document.createElement('div');
      note.style.cssText = `font-size:12px; color: var(--accent-orange); margin-bottom:6px; font-family: var(--font-mono);`;
      note.textContent = step.notes;
      wrapper.appendChild(note);

      if (step.matrixSnapshot) {
        const mDiv = document.createElement('div');
        mDiv.className = 'matrix-display';
        const n = step.matrixSnapshot.length;
        const table = document.createElement('table');

        step.matrixSnapshot.forEach((row, ri) => {
          const tr = document.createElement('tr');
          row.forEach((val, ci) => {
            const td = document.createElement('td');
            td.textContent = fmt(val, 7);
            if (ci === result.config.size - 1) td.className = 'pivot-col';
            if (ci === result.config.size) td.className = 'rhs-col';
            tr.appendChild(td);
          });
          table.appendChild(tr);
        });
        mDiv.appendChild(table);
        wrapper.appendChild(mDiv);
      }
    });

    // Solution vector
    if (result.solutionVector && result.solutionVector.length) {
      const solDiv = document.createElement('div');
      solDiv.className = 'solution-vector';
      solDiv.innerHTML = `<div class="step-label" style="margin:0 0 8px">Solution Vector</div>`;
      result.solutionVector.forEach((val, i) => {
        const row = document.createElement('div');
        row.className = 'solution-row';
        row.innerHTML = `<span class="solution-var">x${i + 1}</span><span class="solution-val">${fmt(val, 10)}</span>`;
        solDiv.appendChild(row);
      });

      // Residual
      if (result.residual) {
        const rDiv = document.createElement('div');
        rDiv.style.cssText = `margin-top:8px; font-family:var(--font-mono); font-size:11px; color:var(--text-muted);`;
        rDiv.textContent = `Max residual: ${Math.max(...result.residual.map(Math.abs)).toExponential(4)}`;
        solDiv.appendChild(rDiv);
      }

      wrapper.appendChild(solDiv);
    }

    scroll.appendChild(wrapper);
  }

  function renderIntegrationTable(result) {
    $('emptyState').classList.add('hidden');
    $('tableScroll').classList.remove('hidden');
    $('summaryStats').classList.remove('hidden');

    const scroll = $('tableScroll');
    scroll.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'padding: 16px;';

    // Results summary table
    const resTable = document.createElement('table');
    resTable.className = 'int-result-table';
    resTable.innerHTML = `
      <tr><th>Method</th><th>Result</th><th>Accuracy Order</th><th>Notes</th></tr>
      <tr>
        <td>Trapezoidal Rule</td>
        <td class="result-val">${result.trapResult !== null ? result.trapResult.toPrecision(12) : '—'}</td>
        <td>O(h²)</td>
        <td></td>
      </tr>
      <tr>
        <td>Simpson's 1/3</td>
        <td class="result-val">${result.simp13Result !== null ? result.simp13Result.toPrecision(12) : '—'}</td>
        <td>O(h⁴)</td>
        <td style="font-size:10px;color:var(--accent-orange)">${result.simp13Note || ''}</td>
      </tr>
      <tr>
        <td>Simpson's 3/8</td>
        <td class="result-val">${result.simp38Result !== null ? result.simp38Result.toPrecision(12) : '—'}</td>
        <td>O(h⁴)</td>
        <td style="font-size:10px;color:var(--accent-orange)">${result.simp38Note || ''}</td>
      </tr>
    `;
    wrapper.appendChild(resTable);

    // Subinterval breakdown
    const stepLabel = document.createElement('div');
    stepLabel.className = 'step-label';
    stepLabel.style.marginTop = '16px';
    stepLabel.textContent = 'Subinterval Breakdown (first 50 shown)';
    wrapper.appendChild(stepLabel);

    const subTable = document.createElement('table');
    subTable.className = 'subinterval-table';
    subTable.innerHTML = '<tr><th>#</th><th>xᵢ</th><th>xᵢ₊₁</th><th>f(xᵢ)</th><th>f(xᵢ₊₁)</th></tr>';

    const limit = Math.min(result.subRows.length, 50);
    result.subRows.slice(0, limit).forEach(row => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${row.i}</td>
        <td>${fmt(row.xi)}</td>
        <td>${fmt(row.xi1)}</td>
        <td>${fmt(row.fxi)}</td>
        <td>${fmt(row.fxi1)}</td>
      `;
      subTable.appendChild(tr);
    });

    if (result.subRows.length > limit) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td colspan="5" style="text-align:center;color:var(--text-muted);font-size:10px">… ${result.subRows.length - limit} more rows hidden</td>`;
      subTable.appendChild(tr);
    }

    wrapper.appendChild(subTable);
    scroll.appendChild(wrapper);
  }

  // ── Summary stats strip ────────────────────────────────────────
  function renderSummaryStats(result) {
    $('summaryStats').classList.remove('hidden');
    $('statIter').textContent  = result.iterations.length;

    if (_activeMethod === 'gauss') {
      const x = result.solutionVector;
      $('statFinal').textContent = x ? x.map((v, i) => `x${i+1}=${fmt(v,6)}`).join(', ') : '—';
      $('statError').textContent = result.residual
        ? Math.max(...result.residual.map(Math.abs)).toExponential(2)
        : '—';
    } else if (_activeMethod === 'integration') {
      $('statFinal').textContent = result.trapResult !== null ? fmt(result.trapResult, 12) : '—';
      $('statError').textContent = '—';
    } else {
      $('statFinal').textContent = result.finalValue !== null ? fmt(result.finalValue) : '—';
      const lastErr = result.errorHistory.at(-1);
      $('statError').textContent = lastErr !== undefined ? lastErr.toExponential(4) : '—';
    }

    $('statConv').textContent = result.converged ? '✓ Yes' : '✗ No';
    $('statConv').style.color = result.converged ? 'var(--accent-green)' : 'var(--accent-red)';
  }

  // ── Convergence badge ──────────────────────────────────────────
  function updateConvergenceBadge(result) {
    const badge = $('convergenceBadge');
    badge.classList.remove('hidden');
    if (result.converged) {
      badge.textContent = '✓ Converged';
      badge.className = 'convergence-badge converged';
    } else {
      badge.textContent = '✗ Not Converged';
      badge.className = 'convergence-badge diverged';
    }
  }

  // ── Summary card (right panel) ─────────────────────────────────
  function updateSummaryCard(result) {
    const card = $('summaryCard');
    if (!result) {
      card.innerHTML = '<p class="summary-empty">Run a computation to see the summary.</p>';
      return;
    }

    const items = [];

    const methodNames = {
      newton: 'Newton-Raphson', bisection: 'Bisection',
      gauss: 'Gauss Elimination', integration: 'Numerical Integration'
    };

    items.push({ label: 'Method', val: methodNames[result.method] || result.method, cls: '' });
    items.push({ label: 'Total Iterations', val: result.iterations.length, cls: '' });
    items.push({
      label: 'Status',
      val: result.converged ? 'Converged ✓' : 'Not Converged ✗',
      cls: result.converged ? 'good' : 'bad'
    });

    if (_activeMethod === 'gauss') {
      if (result.solutionVector) {
        result.solutionVector.forEach((v, i) => {
          items.push({ label: `x${i + 1}`, val: fmt(v, 10), cls: 'good' });
        });
      }
      if (result.residual) {
        items.push({ label: 'Max Residual', val: Math.max(...result.residual.map(Math.abs)).toExponential(4), cls: '' });
      }
    } else if (_activeMethod === 'integration') {
      if (result.trapResult !== null) items.push({ label: 'Trapezoidal', val: fmt(result.trapResult, 12), cls: 'good' });
      if (result.simp13Result !== null) items.push({ label: "Simpson's 1/3", val: fmt(result.simp13Result, 12), cls: 'good' });
      if (result.simp38Result !== null) items.push({ label: "Simpson's 3/8", val: fmt(result.simp38Result, 12), cls: 'good' });
      if (result.h) items.push({ label: 'Step size h', val: fmt(result.h), cls: '' });
    } else {
      if (result.finalValue !== null) {
        items.push({ label: 'Final Value', val: fmt(result.finalValue, 12), cls: 'good' });
      }
      const lastErr = result.errorHistory && result.errorHistory.at(-1);
      if (lastErr !== undefined) {
        items.push({ label: 'Final |Error|', val: lastErr.toExponential(4), cls: lastErr < 1e-6 ? 'good' : lastErr < 1e-3 ? 'warn' : 'bad' });
      }

      // Convergence rate estimate (ratio of successive errors — quadratic = ~2)
      const eh = result.errorHistory;
      if (eh && eh.length >= 3) {
        const r1 = eh[eh.length - 1] / (eh[eh.length - 2] + 1e-50);
        const r2 = eh[eh.length - 2] / (eh[eh.length - 3] + 1e-50);
        const orderEst = Math.log(r1) / (Math.log(r2) + 1e-50);
        if (isFinite(orderEst) && orderEst > 0) {
          const orderLabel = orderEst > 1.8 ? `~${orderEst.toFixed(1)} (Quadratic)` : `~${orderEst.toFixed(1)} (Linear)`;
          items.push({ label: 'Convergence Order', val: orderLabel, cls: orderEst > 1.8 ? 'good' : 'warn' });
        }
      }

      if (result.config && result.config.tol) {
        items.push({ label: 'Tolerance', val: result.config.tol.toExponential(0), cls: '' });
      }
    }

    card.innerHTML = items.map(item => `
      <div class="summary-item">
        <span class="summary-item-label">${item.label}</span>
        <span class="summary-item-val ${item.cls}">${item.val}</span>
      </div>
    `).join('');
  }

  // ── CSV Export ─────────────────────────────────────────────────
  function exportCSV() {
    const state = IterationStore.getState();
    if (!state.iterations || state.iterations.length === 0) return;

    if (_activeMethod === 'gauss') {
      alert('CSV export is not available for Gauss Elimination matrix steps. Please use copy button.');
      return;
    }

    const rows  = state.iterations;
    const keys  = Object.keys(rows[0].variables);
    const header = ['Step', ...keys, 'AbsoluteError', 'RelativeError'].join(',');
    const lines  = rows.map(r => {
      const vals = keys.map(k => {
        const v = r.variables[k];
        return (typeof v === 'number') ? v : (v || '');
      });
      return [r.step, ...vals, r.absoluteError ?? '', r.relativeError ?? ''].join(',');
    });

    const csv  = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `${_activeMethod}_iterations.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Copy to clipboard ──────────────────────────────────────────
  function copyTable() {
    const table = $('iterationTable');
    if (table) {
      const text = Array.from(table.querySelectorAll('tr'))
        .map(tr => Array.from(tr.querySelectorAll('th,td')).map(td => td.textContent).join('\t'))
        .join('\n');
      navigator.clipboard.writeText(text).then(() => {
        $('copyBtn').textContent = '✓ Copied';
        setTimeout(() => $('copyBtn').textContent = '⎘ Copy', 2000);
      });
    }
  }

  // ── Gauss matrix size change ───────────────────────────────────
  function buildGaussMatrix() {
    const n        = parseInt($('gauss-size').value, 10);
    const container = $('gauss-matrix-input');
    container.innerHTML = '';

    for (let i = 0; i < n; i++) {
      const rowDiv = document.createElement('div');
      rowDiv.className = 'matrix-row';

      for (let j = 0; j < n; j++) {
        const input = document.createElement('input');
        input.type      = 'number';
        input.className = 'matrix-cell';
        input.step      = 'any';
        input.value     = '0';
        input.setAttribute('aria-label', `A[${i + 1}][${j + 1}]`);
        rowDiv.appendChild(input);
      }

      const sep = document.createElement('span');
      sep.className   = 'matrix-sep';
      sep.textContent = '|';
      rowDiv.appendChild(sep);

      const rhsInput = document.createElement('input');
      rhsInput.type      = 'number';
      rhsInput.className = 'matrix-cell';
      rhsInput.step      = 'any';
      rhsInput.value     = '0';
      rhsInput.setAttribute('aria-label', `b[${i + 1}]`);
      rowDiv.appendChild(rhsInput);

      container.appendChild(rowDiv);
    }
  }

  function populateGaussPreset(n, data) {
    $('gauss-size').value = n;
    buildGaussMatrix();
    const cells = document.querySelectorAll('.matrix-cell');
    data.forEach((val, i) => { if (cells[i]) cells[i].value = val; });
  }

  // ── Preset definitions ─────────────────────────────────────────
  const PRESETS = {
    // Newton-Raphson
    nr1: { el: 'nr-func', val: 'x^3 - x - 2',  x0: '1.5', tol: '1e-10', max: '50' },
    nr2: { el: 'nr-func', val: 'cos(x) - x',    x0: '1',   tol: '1e-10', max: '50' },
    nr3: { el: 'nr-func', val: 'x^2 - 2',       x0: '1',   tol: '1e-10', max: '50' },
    // Bisection
    bi1: { el: 'bi-func', val: 'cos(x) - x',    a: '0', b: '1',  tol: '1e-8', max: '60' },
    bi2: { el: 'bi-func', val: 'x^3 - x - 2',   a: '1', b: '2',  tol: '1e-8', max: '60' },
    bi3: { el: 'bi-func', val: 'sin(x) - 0.5',  a: '0', b: '2',  tol: '1e-8', max: '60' },
    // Integration
    i1: { funcStr: 'x^2',    a: '0',   b: '1',         n: '6'  },
    i2: { funcStr: 'sin(x)', a: '0',   b: '3.14159265', n: '6'  },
    i3: { funcStr: 'exp(x)', a: '0',   b: '1',          n: '6'  },
  };

  function applyPreset(key) {
    const p = PRESETS[key];
    if (!p) return;

    if (key.startsWith('nr')) {
      $('nr-func').value = p.val;
      $('nr-x0').value   = p.x0;
      $('nr-tol').value  = p.tol;
      $('nr-max').value  = p.max;
    } else if (key.startsWith('bi')) {
      $('bi-func').value = p.val;
      $('bi-a').value    = p.a;
      $('bi-b').value    = p.b;
      $('bi-tol').value  = p.tol;
      $('bi-max').value  = p.max;
    } else if (key.startsWith('g')) {
      applyGaussPreset(key);
    } else if (key.startsWith('i')) {
      $('int-func').value = p.funcStr;
      $('int-a').value    = p.a;
      $('int-b').value    = p.b;
      $('int-n').value    = p.n;
    }

    resetOutput();
  }

  function applyGaussPreset(key) {
    if (key === 'g1') {
      // 2×2: 2x+y=5, x+3y=10 → x=1, y=3
      populateGaussPreset(2, [2, 1, 5, 1, 3, 10]);
    } else if (key === 'g2') {
      // 3×3 system
      populateGaussPreset(3, [2, 1, -1, 8, -3, -1, 2, -11, -2, 1, 2, -3]);
    } else if (key === 'g3') {
      // 3×3 ill-conditioned
      populateGaussPreset(3, [1, 2, 3, 14, 4, 5, 6, 32, 7, 8, 10, 50]);
    }
  }

  // ── Visualisation tab switching ────────────────────────────────
  function switchVizTab(tabName) {
    document.querySelectorAll('.viz-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.viz === tabName);
    });
    document.querySelectorAll('.viz-section').forEach(s => {
      s.classList.toggle('active', s.id === `viz-${tabName}`);
      s.classList.toggle('hidden', s.id !== `viz-${tabName}`);
    });
  }

  // ── Theme toggle ───────────────────────────────────────────────
  function toggleTheme() {
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    document.documentElement.setAttribute('data-theme', isDark ? 'light' : 'dark');
    $('themeToggle').textContent = isDark ? '☾' : '☀';

    // Re-render charts with new theme colours
    const state = IterationStore.getState();
    if (state.iterations && state.iterations.length > 0) {
      requestAnimationFrame(() => {
        ChartRenderer.renderConvergenceChart(state);
        ChartRenderer.renderErrorChart(state);
      });
    }
  }

  // ── Wire all events ────────────────────────────────────────────
  function init() {
    // Method tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => switchMethod(btn.dataset.method));
    });

    // Solve / Step / Reset per method
    const methodEvents = [
      { solve: 'nr-solve',     step: 'nr-step',     reset: 'nr-reset'    },
      { solve: 'bi-solve',     step: 'bi-step',     reset: 'bi-reset'    },
      { solve: 'gauss-solve',  step: 'gauss-step',  reset: 'gauss-reset' },
      { solve: 'int-solve',    step: null,           reset: 'int-reset'   },
    ];

    methodEvents.forEach(evts => {
      const solveEl = $(evts.solve);
      const stepEl  = evts.step ? $(evts.step)  : null;
      const resetEl = $(evts.reset);

      if (solveEl) solveEl.addEventListener('click', solveAll);
      if (stepEl)  stepEl.addEventListener('click', stepOnce);
      if (resetEl) resetEl.addEventListener('click', () => { resetOutput(); IterationStore.reset(_activeMethod); });
    });

    // Also wire int-solve explicitly (no step mode for integration)
    $('int-solve').addEventListener('click', solveAll);

    // Preset buttons
    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
    });

    // Export & Copy
    $('exportCsvBtn').addEventListener('click', exportCSV);
    $('copyBtn').addEventListener('click', copyTable);

    // Visualisation tabs
    document.querySelectorAll('.viz-tab').forEach(tab => {
      tab.addEventListener('click', () => switchVizTab(tab.dataset.viz));
    });

    // Log scale toggle
    $('logScaleToggle').addEventListener('change', e => {
      ChartRenderer.setLogScale(e.target.checked, IterationStore.getState());
    });

    // Theme toggle
    $('themeToggle').addEventListener('click', toggleTheme);

    // Gauss matrix size selector
    $('gauss-size').addEventListener('change', () => {
      buildGaussMatrix();
      resetOutput();
    });

    // Keyboard shortcut: Enter to Solve
    document.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.matches('input')) {
        solveAll();
      }
    });

    // Initialise Gauss matrix with default 3×3
    buildGaussMatrix();

    // Apply default preset for Newton-Raphson on load
    $('nr-func').value = 'x^3 - x - 2';
    $('nr-x0').value   = '1.5';
    $('nr-tol').value  = '1e-10';
    $('nr-max').value  = '50';

    setStatus('Ready');
  }

  // ── Boot ───────────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
