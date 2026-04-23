/**
 * ui/chart-renderer.js
 * ChartRenderer — subscribes to IterationStore and renders Chart.js visualisations
 *
 * Spec: Section 5.3 & 5.5 of System Design document
 *
 * Manages:
 *   - Convergence chart: x_n or error vs. iteration (log scale toggle)
 *   - Error chart: |error| vs. iteration on log y-axis
 */

const ChartRenderer = (() => {

  /** @type {Chart|null} */
  let _convergenceChart = null;

  /** @type {Chart|null} */
  let _errorChart = null;

  /** @type {boolean} */
  let _logScale = false;

  // Shared chart defaults
  function _chartDefaults() {
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    return {
      gridColor:  isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)',
      tickColor:  isDark ? '#555b72' : '#a0aec0',
      fontColor:  isDark ? '#8b90a4' : '#4a5568',
      tooltipBg:  isDark ? '#1e2333' : '#ffffff',
      tooltipBorder: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)',
    };
  }

  function _destroyIfExists(chart) {
    if (chart) { try { chart.destroy(); } catch (e) {/* ignore */} }
    return null;
  }

  /**
   * Render convergence chart from store state.
   * For root-finding methods: plots x_n vs iteration.
   * Switches to error vs iteration when method is 'integration'.
   * @param {Object} state — IterationStore snapshot
   */
  function renderConvergenceChart(state) {
    const ctx = document.getElementById('convergenceChart');
    if (!ctx) return;

    _convergenceChart = _destroyIfExists(_convergenceChart);

    const { method, iterations } = state;

    if (!iterations || iterations.length === 0) return;

    let labels, data, label, yLabel;

    if (method === 'newton') {
      labels = iterations.map(it => it.step);
      data   = iterations.map(it => it.variables['xₙ₊₁'] ?? it.variables['xₙ'] ?? null);
      label  = 'xₙ₊₁ (approximation)';
      yLabel = 'x value';
    } else if (method === 'bisection') {
      labels = iterations.map(it => it.step);
      data   = iterations.map(it => it.variables['c = (a+b)/2'] ?? null);
      label  = 'Midpoint c';
      yLabel = 'c value';
    } else if (method === 'gauss') {
      // No meaningful convergence plot; skip
      return;
    } else if (method === 'integration') {
      // Plot the three rule results as bar chart
      const results = [];
      const ruleLabels = [];
      iterations.forEach(it => {
        if (it.variables['Method'] && it.variables['Result'] !== undefined) {
          ruleLabels.push(it.variables['Method']);
          results.push(it.variables['Result']);
        }
      });

      const def = _chartDefaults();
      _convergenceChart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: ruleLabels,
          datasets: [{
            label: 'Integration Result',
            data: results,
            backgroundColor: ['rgba(99,179,237,0.5)', 'rgba(104,211,145,0.5)', 'rgba(246,173,85,0.5)'],
            borderColor:     ['#63b3ed', '#68d391', '#f6ad55'],
            borderWidth: 2,
            borderRadius: 4,
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: def.tooltipBg,
              borderColor: def.tooltipBorder,
              borderWidth: 1,
              bodyColor: def.fontColor,
              callbacks: {
                label: ctx => `Result: ${ctx.parsed.y.toPrecision(10)}`
              }
            }
          },
          scales: {
            x: {
              ticks: { color: def.tickColor, font: { family: "'JetBrains Mono', monospace", size: 10 } },
              grid:  { color: def.gridColor }
            },
            y: {
              ticks: { color: def.tickColor, font: { family: "'JetBrains Mono', monospace", size: 10 } },
              grid:  { color: def.gridColor }
            }
          }
        }
      });
      return;
    }

    const def = _chartDefaults();

    _convergenceChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label,
          data,
          borderColor: '#63b3ed',
          backgroundColor: 'rgba(99,179,237,0.08)',
          borderWidth: 2,
          pointRadius: 3,
          pointBackgroundColor: '#63b3ed',
          tension: 0.3,
          fill: true,
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: def.fontColor, font: { family: "'Space Grotesk', sans-serif", size: 11 } }
          },
          tooltip: {
            backgroundColor: def.tooltipBg,
            borderColor: def.tooltipBorder,
            borderWidth: 1,
            bodyColor: def.fontColor,
            callbacks: {
              label: ctx => `${label}: ${typeof ctx.parsed.y === 'number' ? ctx.parsed.y.toPrecision(8) : ctx.parsed.y}`
            }
          }
        },
        scales: {
          x: {
            title: { display: true, text: 'Iteration', color: def.tickColor, font: { size: 11 } },
            ticks: { color: def.tickColor, font: { family: "'JetBrains Mono', monospace", size: 10 } },
            grid:  { color: def.gridColor }
          },
          y: {
            title: { display: true, text: yLabel, color: def.tickColor, font: { size: 11 } },
            ticks: { color: def.tickColor, font: { family: "'JetBrains Mono', monospace", size: 10 } },
            grid:  { color: def.gridColor },
            type: _logScale && data.every(v => v > 0) ? 'logarithmic' : 'linear',
          }
        }
      }
    });
  }

  /**
   * Render error chart: |absolute error| vs iteration (log-y by default)
   * @param {Object} state — IterationStore snapshot
   */
  function renderErrorChart(state) {
    const ctx = document.getElementById('errorChart');
    if (!ctx) return;

    _errorChart = _destroyIfExists(_errorChart);

    const { errorHistory } = state;
    if (!errorHistory || errorHistory.length === 0) return;

    const labels = errorHistory.map((_, i) => i + 1);
    const def = _chartDefaults();

    _errorChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: '|Absolute Error|',
            data: errorHistory,
            borderColor: '#fc8181',
            backgroundColor: 'rgba(252,129,129,0.07)',
            borderWidth: 2,
            pointRadius: 3,
            pointBackgroundColor: '#fc8181',
            tension: 0.2,
            fill: true,
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            labels: { color: def.fontColor, font: { family: "'Space Grotesk', sans-serif", size: 11 } }
          },
          tooltip: {
            backgroundColor: def.tooltipBg,
            borderColor: def.tooltipBorder,
            borderWidth: 1,
            bodyColor: def.fontColor,
            callbacks: {
              label: ctx => `Error: ${ctx.parsed.y.toExponential(4)}`
            }
          }
        },
        scales: {
          x: {
            title: { display: true, text: 'Iteration', color: def.tickColor, font: { size: 11 } },
            ticks: { color: def.tickColor, font: { family: "'JetBrains Mono', monospace", size: 10 } },
            grid:  { color: def.gridColor }
          },
          y: {
            type: errorHistory.every(v => v > 0) ? 'logarithmic' : 'linear',
            title: { display: true, text: 'Absolute Error (log)', color: def.tickColor, font: { size: 11 } },
            ticks: {
              color: def.tickColor,
              font: { family: "'JetBrains Mono', monospace", size: 10 },
              callback: v => v.toExponential(1)
            },
            grid: { color: def.gridColor }
          }
        }
      }
    });
  }

  /**
   * Update scale type on the convergence chart without full re-render.
   * @param {boolean} useLog
   * @param {Object} state
   */
  function setLogScale(useLog, state) {
    _logScale = useLog;
    renderConvergenceChart(state);
  }

  /**
   * Destroy all charts (call on reset).
   */
  function destroyAll() {
    _convergenceChart = _destroyIfExists(_convergenceChart);
    _errorChart       = _destroyIfExists(_errorChart);
  }

  return { renderConvergenceChart, renderErrorChart, setLogScale, destroyAll };
})();
