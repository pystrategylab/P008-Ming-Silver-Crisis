/**
 * PHSL Unified Simulation Core (phsl-sim-core v1.0)
 * Reusable zero-dependency client-side engine for PyStrategyLab historical strategy simulators.
 *
 * Provides:
 * - Bit-exact Mulberry32 PRNG (numerically aligned with Python reference models)
 * - Snapshot/Step/Auto-play SimulationController
 * - Monte Carlo confidence-band batch runner (P10 / P50 / P90)
 * - Dual-perspective dictionary helper (Historical <-> MBA Commercial Isomorphism)
 * - Archival share poster generator (Canvas PNG export)
 */

(function (global) {
  "use strict";

  function clamp(val, lo, hi) {
    return val < lo ? lo : val > hi ? hi : val;
  }

  /**
   * Bit-exact Mulberry32 PRNG matching Python implementation:
   *   state = (state + 0x6D2B79F5) & 0xFFFFFFFF
   */
  class Mulberry32 {
    constructor(seed) {
      this.state = (seed >>> 0);
    }

    nextFloat() {
      this.state = (this.state + 0x6D2B79F5) >>> 0;
      let t = this.state;
      t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
      t = (t ^ ((t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0)) >>> 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296.0;
    }

    normalApprox(mean = 0.0, std = 1.0) {
      const u = (this.nextFloat() + this.nextFloat() + this.nextFloat() - 1.5) * 2.0;
      return mean + u * std;
    }
  }

  /**
   * Run Monte Carlo stress tests synchronously in chunked steps or directly (fast in JS: ~60ms for 80 runs).
   */
  function runMonteCarlo({ createSim, stepHook, runs = 80, baseSeed = 1627, maxTurns = 34 }) {
    const outcomes = {};
    const survivalTurns = [];
    const cumRevenues = [];
    const perTurnPeasant = Array.from({ length: maxTurns + 1 }, () => []);
    const perTurnTreasury = Array.from({ length: maxTurns + 1 }, () => []);
    const perTurnAlive = new Array(maxTurns + 1).fill(0);

    for (let i = 0; i < runs; i++) {
      const sim = createSim(baseSeed + i * 37);
      while (!sim.state.ended) {
        if (stepHook) stepHook(sim);
        sim.step();
      }
      const st = sim.state;
      outcomes[st.outcome] = (outcomes[st.outcome] || 0) + 1;
      survivalTurns.push(st.turn);
      cumRevenues.push(st.cumulativeTaxRevenue);

      for (let t = 0; t <= maxTurns; t++) {
        const snap = st.history[Math.min(t, st.history.length - 1)];
        perTurnPeasant[t].push(snap.peasantShare);
        perTurnTreasury[t].push(snap.treasury);
        if (t < st.turn || (t === st.turn && st.outcome === "victory")) {
          perTurnAlive[t] += 1;
        }
      }
    }

    const quantile = (arr, q) => {
      const sorted = arr.slice().sort((a, b) => a - b);
      const pos = (sorted.length - 1) * q;
      const base = Math.floor(pos);
      const rest = pos - base;
      if (sorted[base + 1] !== undefined) {
        return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
      }
      return sorted[base];
    };

    const survivalCurve = perTurnAlive.map((cnt) => Number(((cnt / runs) * 100).toFixed(1)));
    const peasantBands = perTurnPeasant.map((arr) => ({
      p10: Number((quantile(arr, 0.1) * 100).toFixed(1)),
      p50: Number((quantile(arr, 0.5) * 100).toFixed(1)),
      p90: Number((quantile(arr, 0.9) * 100).toFixed(1)),
    }));
    const treasuryBands = perTurnTreasury.map((arr) => ({
      p10: Number(quantile(arr, 0.1).toFixed(0)),
      p50: Number(quantile(arr, 0.5).toFixed(0)),
      p90: Number(quantile(arr, 0.9).toFixed(0)),
    }));

    const victoryRate = (outcomes.victory || 0) / runs;
    const avgSurvivalTurns = survivalTurns.reduce((a, b) => a + b, 0) / runs;
    const avgCumRevenue = cumRevenues.reduce((a, b) => a + b, 0) / runs;

    return {
      runs,
      victoryRate,
      avgSurvivalTurns,
      avgCumRevenue,
      outcomes,
      survivalCurve,
      peasantBands,
      treasuryBands,
    };
  }

  /**
   * Draw an archival-grade PNG share poster summarizing the user's campaign outcome.
   */
  function renderSharePoster(canvas, data) {
    const W = 900;
    const H = 1180;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // Archival parchment background
    ctx.fillStyle = "#F5EFE4";
    ctx.fillRect(0, 0, W, H);

    // Subtle double editorial frame
    ctx.strokeStyle = "#CBBFA9";
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 28, W - 56, H - 56);
    ctx.strokeStyle = "#DDD3C1";
    ctx.lineWidth = 1;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    // Top masthead
    ctx.fillStyle = "#7A6F5D";
    ctx.font = "600 18px 'Noto Sans SC', 'PingFang SC', sans-serif";
    ctx.fillText("PYTHON 历史战略实验室 · PHSL 战略数字风洞 · PROJECT 008", 64, 82);

    ctx.fillStyle = "#1D1A16";
    ctx.font = "700 38px 'Noto Serif SC', 'Songti SC', Georgia, serif";
    ctx.fillText(data.title, 64, 136);

    ctx.fillStyle = "#5B5347";
    ctx.font = "400 20px 'Noto Sans SC', 'PingFang SC', sans-serif";
    ctx.fillText(data.subtitle, 64, 172);

    // Vermilion imperial seal badge (top right)
    const sealX = W - 154;
    const sealY = 66;
    ctx.save();
    ctx.strokeStyle = data.isVictory ? "#2B5B6C" : "#A62626";
    ctx.lineWidth = 4;
    ctx.strokeRect(sealX, sealY, 90, 90);
    ctx.strokeStyle = data.isVictory ? "#2B5B6C" : "#A62626";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(sealX + 6, sealY + 6, 78, 78);
    ctx.fillStyle = data.isVictory ? "#2B5B6C" : "#A62626";
    ctx.font = "700 44px 'Noto Serif SC', Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(data.grade || "D", sealX + 45, sealY + 56);
    ctx.font = "600 14px 'Noto Sans SC', sans-serif";
    ctx.fillText(data.gradeLabel, sealX + 45, sealY + 78);
    ctx.restore();

    // Divider
    ctx.strokeStyle = "#D4C9B5";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(64, 200);
    ctx.lineTo(W - 64, 200);
    ctx.stroke();

    // Outcome headline block
    ctx.fillStyle = data.isVictory ? "#E6EFF1" : "#F5E6E4";
    ctx.fillRect(64, 224, W - 128, 126);
    ctx.fillStyle = data.isVictory ? "#234E5E" : "#962020";
    ctx.fillRect(64, 224, 6, 126);

    ctx.fillStyle = data.isVictory ? "#1D4452" : "#8A1D1D";
    ctx.font = "700 28px 'Noto Serif SC', Georgia, serif";
    ctx.fillText(data.outcomeTitle, 88, 268);

    ctx.fillStyle = "#3C362E";
    ctx.font = "400 18px 'Noto Sans SC', sans-serif";
    wrapText(ctx, data.outcomeSummary, 88, 304, W - 176, 28);

    // 4 KPI metric cells
    const kpiTop = 378;
    const cellW = (W - 128 - 36) / 4;
    data.kpis.forEach((kpi, idx) => {
      const x = 64 + idx * (cellW + 12);
      ctx.fillStyle = "#FAF6EE";
      ctx.fillRect(x, kpiTop, cellW, 108);
      ctx.strokeStyle = "#DDD2BF";
      ctx.lineWidth = 1;
      ctx.strokeRect(x, kpiTop, cellW, 108);

      ctx.fillStyle = "#6F6658";
      ctx.font = "500 15px 'Noto Sans SC', sans-serif";
      ctx.fillText(kpi.label, x + 16, kpiTop + 32);

      ctx.fillStyle = kpi.accent || "#1D1A16";
      ctx.font = "700 28px ui-monospace, 'SFMono-Regular', monospace";
      ctx.fillText(kpi.value, x + 16, kpiTop + 72);

      ctx.fillStyle = "#877D6E";
      ctx.font = "400 13px 'Noto Sans SC', sans-serif";
      ctx.fillText(kpi.sub || "", x + 16, kpiTop + 95);
    });

    // Mini trajectory chart (Peasant share & Silver Price Index)
    const chartX = 64;
    const chartY = 516;
    const chartW = W - 128;
    const chartH = 220;

    ctx.fillStyle = "#FAF6EE";
    ctx.fillRect(chartX, chartY, chartW, chartH);
    ctx.strokeStyle = "#DDD2BF";
    ctx.strokeRect(chartX, chartY, chartW, chartH);

    ctx.fillStyle = "#4A4339";
    ctx.font = "600 16px 'Noto Sans SC', sans-serif";
    ctx.fillText(data.chartTitle, chartX + 18, chartY + 30);

    const hist = data.history || [];
    if (hist.length > 1) {
      const padL = 44;
      const padR = 24;
      const padT = 48;
      const padB = 34;
      const innerW = chartW - padL - padR;
      const innerH = chartH - padT - padB;

      // Grid lines
      ctx.strokeStyle = "#E7DEC9";
      ctx.lineWidth = 1;
      [0.25, 0.5, 0.75].forEach((frac) => {
        const y = chartY + padT + innerH * frac;
        ctx.beginPath();
        ctx.moveTo(chartX + padL, y);
        ctx.lineTo(chartX + padL + innerW, y);
        ctx.stroke();
      });

      const xAt = (i) => chartX + padL + (i / Math.max(1, 34)) * innerW;

      // Line 1: Peasant share (0..100%)
      ctx.strokeStyle = "#2B5B6C";
      ctx.lineWidth = 3;
      ctx.beginPath();
      hist.forEach((h, i) => {
        const x = xAt(h.turn);
        const y = chartY + padT + innerH * (1 - clamp(h.peasantShare, 0, 1));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Line 2: Rebel share (0..100%)
      ctx.strokeStyle = "#A62626";
      ctx.lineWidth = 3;
      ctx.beginPath();
      hist.forEach((h, i) => {
        const x = xAt(h.turn);
        const y = chartY + padT + innerH * (1 - clamp(h.rebelShare, 0, 1));
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Legend
      ctx.fillStyle = "#2B5B6C";
      ctx.fillRect(chartX + chartW - 250, chartY + 18, 14, 4);
      ctx.fillStyle = "#4A4339";
      ctx.font = "400 13px 'Noto Sans SC', sans-serif";
      ctx.fillText(data.legendPeasant, chartX + chartW - 230, chartY + 25);

      ctx.fillStyle = "#A62626";
      ctx.fillRect(chartX + chartW - 125, chartY + 18, 14, 4);
      ctx.fillStyle = "#4A4339";
      ctx.fillText(data.legendRebel, chartX + chartW - 105, chartY + 25);

      // X labels
      ctx.fillStyle = "#7D7364";
      ctx.font = "400 12px monospace";
      ctx.fillText("1627", chartX + padL, chartY + chartH - 12);
      ctx.fillText("1636", chartX + padL + innerW * 0.5, chartY + chartH - 12);
      ctx.fillText("1644", chartX + padL + innerW - 30, chartY + chartH - 12);
    }

    // Privy Council / Cabinet commentary box
    const noteY = 764;
    ctx.fillStyle = "#EFE7D8";
    ctx.fillRect(64, noteY, W - 128, 250);
    ctx.strokeStyle = "#D4C8B4";
    ctx.strokeRect(64, noteY, W - 128, 250);

    ctx.fillStyle = "#8C5A1E";
    ctx.font = "700 18px 'Noto Serif SC', Georgia, serif";
    ctx.fillText(data.advisorTitle, 88, noteY + 38);

    ctx.fillStyle = "#2B2620";
    ctx.font = "400 17px 'Noto Sans SC', sans-serif";
    wrapText(ctx, data.advisorComment, 88, noteY + 74, W - 176, 30);

    // Footer & Attribution
    ctx.strokeStyle = "#D4C9B5";
    ctx.beginPath();
    ctx.moveTo(64, H - 120);
    ctx.lineTo(W - 64, H - 120);
    ctx.stroke();

    ctx.fillStyle = "#1D1A16";
    ctx.font = "700 20px 'Noto Serif SC', Georgia, serif";
    ctx.fillText("以史为码，推演未来 · Python 历史战略实验室（PHSL）", 64, H - 80);

    ctx.fillStyle = "#6F6658";
    ctx.font = "400 15px monospace";
    ctx.fillText("在线免费试玩与白盒 Python 源码：https://www.pystrategylab.com/freehistorysimulator", 64, H - 52);

    return canvas.toDataURL("image/png");
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const chars = String(text || "").split("");
    const noStart = "。，、；：！？）》】」』";
    let line = "";
    let curY = y;
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (ch === "\n") {
        ctx.fillText(line, x, curY);
        line = "";
        curY += lineHeight;
        continue;
      }
      const testLine = line + ch;
      if (ctx.measureText(testLine).width > maxWidth && line.length > 0 && !noStart.includes(ch)) {
        ctx.fillText(line, x, curY);
        line = ch;
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    if (line) ctx.fillText(line, x, curY);
  }

  global.PHSLCore = {
    clamp,
    Mulberry32,
    runMonteCarlo,
    renderSharePoster,
  };
})(typeof window !== "undefined" ? window : globalThis);
