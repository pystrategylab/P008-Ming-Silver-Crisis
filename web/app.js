/**
 * PHSL Project 008 UI Controller & Canvas Visualizer
 */

(function () {
  "use strict";

  const { clamp, runMonteCarlo, renderSharePoster } = window.PHSLCore;
  const {
    REGIONS,
    COPY,
    PRESET_POLICIES,
    turnToLabel,
    MingSilverSimulator,
    generateAdvisorReview,
    computePhaseDiagram,
    applyPresetHook,
  } = window.PHSLP008;

  // App State ---------------------------------------------------------------
  let perspective = "history"; // 'history' | 'mba'
  let activePreset = null;     // null | 'historical' | 'extreme_tax' | 'pacifist' | 'reform'
  let sim = new MingSilverSimulator(1627);
  let timer = null;
  let speedMult = 1;
  let selectedRegionId = "shaanxi";
  let labData = null;
  let currentPosterUrl = "";

  const PYTHON_EXCERPT = `class MingSilverSimulator:
    """White-box 96-County ABM + Monetary-Fiscal Stock-Flow Engine"""

    @staticmethod
    def _calc_silver_price(silver_supply: float, hoarding_rate: float) -> float:
        effective_silver = max(24.0, silver_supply * (1.0 - hoarding_rate))
        return clamp(86.0 / effective_silver, 0.65, 3.20)

    def step(self) -> dict:
        # 1. 海外白银断流 (1639 日本锁国 / 1640 马尼拉航线受阻) + 开海对冲
        # 2. 恐慌窖藏率随流民占比上升 -> 触发「银贵谷贱」通缩倍率飙升
        effective_silver_mult = self.state.silver_price_index
        nominal_tax_mult = 0.40 + 1.48 * self.policy.tax_rate

        # 3. 96 县域非线性破产与流民传染 (越过 1.20 临界压力后加速坍塌)
        for c in self.state.counties:
            real_burden = (nominal_tax_mult * effective_silver_mult * gentry_relief) / local_harvest
            net_stress = real_burden - relief_shield
            bankrupt_rate = 0.029 * ((net_stress - 1.20) ** 1.46) if net_stress > 1.20 else 0.0
            # 流民扩张吞噬自耕农税基 -> 实收白银反降、剿匪军费暴涨
            ...`;

  // DOM helpers -------------------------------------------------------------
  const $ = (id) => document.getElementById(id);

  function getPalette() {
    const cs = getComputedStyle(document.body);
    return {
      bgRecessed: cs.getPropertyValue("--bg-recessed").trim() || "#ede5d6",
      bgSurface: cs.getPropertyValue("--bg-surface").trim() || "#fbf8f1",
      border: cs.getPropertyValue("--border-hairline").trim() || "#d8ccb8",
      ink: cs.getPropertyValue("--ink-primary").trim() || "#1c1915",
      inkSec: cs.getPropertyValue("--ink-secondary").trim() || "#585044",
      inkMuted: cs.getPropertyValue("--ink-muted").trim() || "#7f7566",
      primary: cs.getPropertyValue("--accent-primary").trim() || "#245668",
      danger: cs.getPropertyValue("--accent-danger").trim() || "#a62626",
      warn: cs.getPropertyValue("--accent-warn").trim() || "#9a6721",
      ok: cs.getPropertyValue("--accent-ok").trim() || "#2c6b4f",
    };
  }

  function prepCanvas(canvas, logicalW, logicalH) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(logicalW * dpr);
    canvas.height = Math.round(logicalH * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  // Controls & Playback -----------------------------------------------------
  function stopAutoPlay() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    updatePlayButton();
  }

  function startAutoPlay() {
    if (sim.state.ended) return;
    stopAutoPlay();
    const interval = speedMult === 2 ? 260 : 580;
    timer = setInterval(() => {
      doStep();
      if (sim.state.ended) stopAutoPlay();
    }, interval);
    updatePlayButton();
  }

  function updatePlayButton() {
    const btn = $("btn-play");
    const stepBtn = $("btn-step");
    if (sim.state.ended) {
      btn.textContent = "推演结束";
      btn.disabled = true;
      stepBtn.disabled = true;
    } else {
      btn.disabled = false;
      stepBtn.disabled = false;
      btn.textContent = timer ? "❚❚ 暂停推演" : "▶ 开始推演";
    }
  }

  function doStep() {
    if (sim.state.ended) return;
    if (activePreset) {
      applyPresetHook(activePreset, sim, perspective);
      syncSlidersFromPolicy();
    }
    sim.step(perspective);
    renderAll();
  }

  function resetSim(policyOverride = null, presetName = null) {
    stopAutoPlay();
    activePreset = presetName;
    const basePolicy = policyOverride || {
      taxRate: Number($("slider-tax").value) / 100,
      militaryRatio: Number($("slider-mil").value) / 100,
      reliefBudget: Number($("slider-relief").value) / 100,
      maritimeOpenness: Number($("slider-maritime").value) / 100,
    };
    sim = new MingSilverSimulator(1627, Object.assign({}, basePolicy));
    syncSlidersFromPolicy();
    renderAll();
  }

  function syncSlidersFromPolicy() {
    const p = sim.policy;
    $("slider-tax").value = Math.round(p.taxRate * 100);
    $("val-tax").textContent = `${Math.round(p.taxRate * 100)}%`;
    $("slider-mil").value = Math.round(p.militaryRatio * 100);
    $("val-mil").textContent = `${Math.round(p.militaryRatio * 100)}%`;
    $("slider-relief").value = Math.round(p.reliefBudget * 100);
    $("val-relief").textContent = `${Math.round(p.reliefBudget * 100)}%`;
    $("slider-maritime").value = Math.round(p.maritimeOpenness * 100);
    $("val-maritime").textContent = `${Math.round(p.maritimeOpenness * 100)}%`;
  }

  // Rendering: Text & Controls ----------------------------------------------
  function renderCopyAndLabels() {
    const c = COPY[perspective];
    document.body.dataset.perspective = perspective;

    $("ui-badge").textContent = c.badge;
    $("ui-title").textContent = c.title;
    $("ui-subtitle").textContent = c.subtitle;
    $("ui-hook-title").textContent = c.hookTitle;
    $("ui-hook-body").textContent = c.hookBody;

    $("lbl-tax").textContent = c.sliderTax;
    $("hint-tax").textContent = c.sliderTaxHint;
    $("lbl-mil").textContent = c.sliderMil;
    $("hint-mil").textContent = c.sliderMilHint;
    $("lbl-relief").textContent = c.sliderRelief;
    $("hint-relief").textContent = c.sliderReliefHint;
    $("lbl-maritime").textContent = c.sliderMaritime;
    $("hint-maritime").textContent = c.sliderMaritimeHint;

    $("ui-decrees-title").textContent = c.decreesTitle;
    $("ui-map-title").textContent = c.mapTitle;
    $("ui-chart-fiscal-title").textContent = c.chartFiscalTitle;
    $("ui-chart-pop-title").textContent = c.chartPopTitle;
    $("ui-mc-title").textContent = c.mcTitle;
    $("ui-mc-subtitle").textContent = c.mcSubtitle;

    // Map Legend
    const pal = getPalette();
    const swatches = [pal.primary, pal.warn, pal.danger];
    $("ui-map-legend").innerHTML = c.mapLegend
      .map(
        (label, idx) =>
          `<span class="legend-item"><span class="legend-swatch" style="background:${swatches[idx]}"></span>${label}</span>`
      )
      .join("");

    // Preset Buttons
    const presetOrder = ["historical", "extreme_tax", "pacifist", "reform"];
    $("ui-preset-grid").innerHTML = presetOrder
      .map((key) => {
        const meta = c.presets[key];
        const cls = activePreset === key ? "preset-btn active" : "preset-btn";
        return `<button type="button" class="${cls}" data-preset="${key}">
          <span class="preset-name">${meta.label}</span>
          <span class="preset-tag">${meta.tag}</span>
        </button>`;
      })
      .join("");

    $("ui-preset-grid").querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.preset;
        resetSim(PRESET_POLICIES[key], key);
        startAutoPlay();
      });
    });

    $("btn-mode-history").classList.toggle("active", perspective === "history");
    $("btn-mode-mba").classList.toggle("active", perspective === "mba");
  }

  function renderCausalChain() {
    const c = COPY[perspective];
    const st = sim.state;
    const last = st.history[st.history.length - 1];
    const totalRev = last.taxRevenue + last.customsRevenue;

    const nodes = [
      {
        label: c.chainSteps[0].label,
        val: `${last.silverSupply.toFixed(0)}`,
        status: last.silverSupply < 55 ? "danger" : last.silverSupply < 78 ? "warn" : "",
      },
      {
        label: c.chainSteps[1].label,
        val: `${last.silverPriceIndex.toFixed(2)}×`,
        status: last.silverPriceIndex >= 1.55 ? "danger" : last.silverPriceIndex >= 1.25 ? "warn" : "",
      },
      {
        label: c.chainSteps[2].label,
        val: `${last.realTaxBurden.toFixed(2)}×`,
        status: last.realTaxBurden >= 1.35 ? "danger" : last.realTaxBurden >= 1.15 ? "warn" : "",
      },
      {
        label: c.chainSteps[3].label,
        val: `${(last.peasantShare * 100).toFixed(1)}%`,
        status: last.peasantShare < 0.55 ? "danger" : last.peasantShare < 0.70 ? "warn" : "",
      },
      {
        label: c.chainSteps[4].label,
        val: st.turn === 0 ? "待征" : `${totalRev.toFixed(0)} ${c.kpiTreasuryUnit}`,
        status: st.turn > 4 && totalRev < last.militaryCost ? "danger" : "",
      },
    ];

    $("ui-causal-chain").innerHTML = nodes
      .map(
        (n) => `<div class="chain-node ${n.status}">
          <div class="chain-node-label">${n.label}</div>
          <div class="chain-node-val">${n.val}</div>
          <span class="chain-arrow">→</span>
        </div>`
      )
      .join("");
  }

  function renderKPIs() {
    const c = COPY[perspective];
    const st = sim.state;
    const last = st.history[st.history.length - 1];
    const pal = getPalette();

    $("ui-turn-badge").textContent = `${turnToLabel(st.turn, perspective)} · T${st.turn}/${st.maxTurns}`;
    $("ui-progress-fill").style.width = `${(st.turn / st.maxTurns) * 100}%`;
    $("ui-corruption-tag").textContent = `${perspective === "mba" ? "运营寻租损耗" : "寻租损耗"} ${(st.corruption * 100).toFixed(1)}%`;
    const chronTitle = $("ui-chronicle-title");
    if (chronTitle) {
      chronTitle.textContent = perspective === "mba" ? "周期冲击大事记与董事会指令" : "历史锚点大事记与政令奏报";
    }

    const isMba = perspective === "mba";
    const kpis = [
      {
        label: c.kpiTreasury,
        val: `${last.treasury.toFixed(0)}`,
        sub: `${c.kpiTreasuryUnit} · 净流 ${st.turn === 0 ? "—" : (last.taxRevenue + last.customsRevenue - last.militaryCost - last.reliefCost - 70).toFixed(0)}`,
        cls: last.treasury < 0 ? "danger" : last.treasury < 120 ? "warn" : "ok",
        pct: clamp((last.treasury + 120) / 600, 0, 1) * 100,
        bar: last.treasury < 0 ? pal.danger : pal.primary,
      },
      {
        label: c.kpiSilverPrice,
        val: `${last.silverPriceIndex.toFixed(2)}×`,
        sub: isMba
          ? `资金观望 ${(last.hoardingRate * 100).toFixed(0)}% · 景气 ${(last.grainIndex * 100).toFixed(0)}%`
          : `窖藏 ${(last.hoardingRate * 100).toFixed(0)}% · 年景 ${(last.grainIndex * 100).toFixed(0)}%`,
        cls: last.silverPriceIndex >= 1.6 ? "danger" : last.silverPriceIndex >= 1.25 ? "warn" : "",
        pct: clamp((last.silverPriceIndex - 0.65) / 2.2, 0, 1) * 100,
        bar: last.silverPriceIndex >= 1.55 ? pal.danger : pal.warn,
      },
      {
        label: c.kpiPeasant,
        val: `${(last.peasantShare * 100).toFixed(1)}%`,
        sub: `${isMba ? "累计净回款" : "累计财税"} ${st.cumulativeTaxRevenue.toFixed(0)} ${c.kpiTreasuryUnit}`,
        cls: last.peasantShare < 0.55 ? "danger" : last.peasantShare < 0.70 ? "warn" : "ok",
        pct: last.peasantShare * 100,
        bar: pal.primary,
      },
      {
        label: c.kpiRebel,
        val: `${(last.rebelShare * 100).toFixed(1)}%`,
        sub: `红线 46% · 实压 ${last.realTaxBurden.toFixed(2)}×`,
        cls: last.rebelShare >= 0.30 ? "danger" : last.rebelShare >= 0.16 ? "warn" : "",
        pct: clamp(last.rebelShare / 0.5, 0, 1) * 100,
        bar: pal.danger,
      },
      {
        label: c.kpiLiaodong,
        val: `${last.liaodongDefense.toFixed(0)}`,
        sub: `${isMba ? "竞品压迫" : "外部压力"} ${st.qingPressure.toFixed(0)} · 红线 10`,
        cls: last.liaodongDefense < 30 ? "danger" : last.liaodongDefense < 52 ? "warn" : "ok",
        pct: last.liaodongDefense,
        bar: last.liaodongDefense < 35 ? pal.danger : pal.ok,
      },
      {
        label: c.kpiCourt,
        val: `${last.courtStability.toFixed(0)}`,
        sub: st.paperSilverTurns > 0 ? `${isMba ? "本币缓冲余" : "银钱并行余"} ${st.paperSilverTurns} 季` : "红线 8",
        cls: last.courtStability < 25 ? "danger" : last.courtStability < 45 ? "warn" : "",
        pct: last.courtStability,
        bar: last.courtStability < 30 ? pal.danger : pal.warn,
      },
    ];

    $("ui-kpi-grid").innerHTML = kpis
      .map(
        (k) => `<div class="kpi-card">
          <div class="kpi-label">${k.label}</div>
          <div class="kpi-value ${k.cls}">${k.val}</div>
          <div class="kpi-sub">${k.sub}</div>
          <div class="kpi-meter"><div class="kpi-meter-bar" style="width:${k.pct.toFixed(1)}%;background:${k.bar}"></div></div>
        </div>`
      )
      .join("");
  }

  function renderDecrees() {
    const c = COPY[perspective];
    const st = sim.state;

    const specs = [
      {
        id: "gentry_tax",
        disabled: st.ended || st.gentryTaxReformed,
        status: st.gentryTaxReformed ? "已施行" : "限 1 次",
      },
      {
        id: "noble_levy",
        disabled: st.ended || st.nobleLevyCount >= 2,
        status: `已用 ${st.nobleLevyCount}/2`,
      },
      {
        id: "paper_silver",
        disabled: st.ended || st.paperSilverTurns > 0,
        status: st.paperSilverTurns > 0 ? `余 ${st.paperSilverTurns} 回合` : "可启用",
      },
      {
        id: "anticorruption",
        disabled: st.ended || st.anticorruptionCount >= 2,
        status: `已用 ${st.anticorruptionCount}/2`,
      },
    ];

    $("ui-decree-list").innerHTML = specs
      .map((s) => {
        const meta = c.decrees[s.id];
        return `<button type="button" class="decree-card" data-decree="${s.id}" ${s.disabled ? "disabled" : ""}>
          <div class="decree-head">
            <span class="decree-name">${meta.name}</span>
            <span class="decree-status">${s.status}</span>
          </div>
          <div class="decree-effect">${meta.effect}</div>
          <div class="decree-desc">${meta.desc}</div>
        </button>`;
      })
      .join("");

    $("ui-decree-list").querySelectorAll(".decree-card").forEach((btn) => {
      btn.addEventListener("click", () => {
        activePreset = null;
        sim.applyDecree(btn.dataset.decree, perspective);
        renderAll();
      });
    });
  }

  function renderChronicle() {
    const st = sim.state;
    if (st.eventLog.length === 0) {
      const intro =
        perspective === "mba"
          ? "起点（Y1 H2）：外部资金尚充裕，渠道体系稳健。点击「开始推演」或选择左侧预设策略，观察流动性紧缩如何在 34 个经营周期内演化。"
          : "天启七年秋（1627年秋）：崇祯即位，太仓尚存 340 万两，辽东尚稳而陕北隐忧渐显。点击「开始推演」或左侧预设，亲历 1627–1644 白银危机。";
      $("ui-chronicle-list").innerHTML = `<div class="log-item"><span class="log-turn">T0</span><span class="log-text">${intro}</span></div>`;
      return;
    }

    $("ui-chronicle-list").innerHTML = st.eventLog
      .slice(0, 14)
      .map((item) => {
        const title = item.raw
          ? perspective === "mba"
            ? item.raw.mbaTitle
            : item.raw.title
          : item.title;
        const desc = item.raw
          ? perspective === "mba"
            ? item.raw.mbaDesc
            : item.raw.desc
          : item.desc;
        return `<div class="log-item ${item.kind}">
          <span class="log-turn">${turnToLabel(item.turn, perspective)}</span>
          <span class="log-text"><strong>${title}</strong> — ${desc}</span>
        </div>`;
      })
      .join("");
  }

  function renderOutcomeBanner() {
    const st = sim.state;
    const c = COPY[perspective];
    const banner = $("ui-outcome-banner");
    const review = generateAdvisorReview(sim, perspective);

    if (!st.ended) {
      banner.className = "outcome-banner";
      const last = st.history[st.history.length - 1];
      const liveHint =
        last.realTaxBurden >= 1.25
          ? perspective === "mba"
            ? "警戒：渠道综合资金压力已越过 1.20 破产悬崖，继续压货提价将触发违约踩踏！"
            : "警戒：农户实际粮税已越过 1.20 破产临界线，若继续加派三饷，将加速坠入「越加税越减收」死亡螺旋！"
          : perspective === "mba"
          ? "当前渠道压力尚在可控区间；注意提前布局出海融资（开放度 > 55%），以应对第 23–25 季外部资本冻结。"
          : "当前局势尚可周旋；谨记 1639 日本锁国与 1640 崇祯大旱两道鬼门关，建议及早开海稳银并留出政治缓冲推行改革。";

      banner.innerHTML = `
        <div class="outcome-top">
          <div class="outcome-headline">
            <h3>${perspective === "mba" ? "实时战略参赞评估（推演中）" : "枢密院实时军机参赞（推演中）"}</h3>
            <p>${liveHint}</p>
          </div>
          <button type="button" class="btn btn-sm" id="btn-mid-poster">预览当前战报海报</button>
        </div>
        <div class="privy-cta">
          <span>白盒可验证模拟 · 想在《维多利亚 3》中体验张阁老与大学士实时读屏语音陪玩？</span>
          <a href="https://www.pystrategylab.com/the-privy-council" target="_blank" rel="noopener">了解「枢密院：维多利亚议政」 →</a>
        </div>
      `;
      const midBtn = $("btn-mid-poster");
      if (midBtn) midBtn.addEventListener("click", openPosterModal);
      return;
    }

    const isVictory = st.outcome === "victory";
    const meta = c.outcomes[st.outcome] || c.outcomes.defeat_rebel;
    const gradeLabel = c.gradeLabels[st.outcomeGrade] || "";

    banner.className = `outcome-banner ${isVictory ? "victory" : "defeat"}`;
    banner.innerHTML = `
      <div class="outcome-top">
        <div class="outcome-seal" title="${gradeLabel}">${st.outcomeGrade}</div>
        <div class="outcome-headline">
          <h3>${meta.title}（${gradeLabel} · 坚持至 ${turnToLabel(st.turn, perspective)}）</h3>
          <p>${meta.desc}</p>
        </div>
        <button type="button" class="btn btn-primary" id="btn-end-poster">📸 生成高清复盘海报</button>
      </div>
      <div class="advisor-grid">
        <div class="advisor-card">
          <div class="advisor-name">${review.zhangTitle}</div>
          <p class="advisor-text">${review.zhangText}</p>
        </div>
        <div class="advisor-card">
          <div class="advisor-name">${review.scholarTitle}</div>
          <p class="advisor-text">${review.scholarText}</p>
        </div>
      </div>
      <div class="privy-cta">
        <span>把你的破局成绩发到 B 站评论区或朋友圈，挑战历史结局！</span>
        <a href="https://www.pystrategylab.com/the-privy-council" target="_blank" rel="noopener">体验「枢密院」AI 语音军师完整版 →</a>
      </div>
    `;
    $("btn-end-poster").addEventListener("click", openPosterModal);
  }

  // Rendering: 96-County Strategic Map Canvas -------------------------------
  let regionHitBoxes = [];

  function drawStrategicMap() {
    const canvas = $("canvas-map");
    const W = 840;
    const H = 310;
    const ctx = prepCanvas(canvas, W, H);
    const pal = getPalette();
    const st = sim.state;
    const agg = sim.regionAggregates();

    ctx.fillStyle = pal.bgRecessed;
    ctx.fillRect(0, 0, W, H);

    const padX = 24;
    const padY = 18;
    const gapX = 22;
    const gapY = 20;
    const boxW = (W - padX * 2 - gapX * 2) / 3;
    const boxH = (H - padY * 2 - gapY) / 2;

    const centers = {};
    regionHitBoxes = [];

    for (const reg of REGIONS) {
      const x = padX + reg.mapPos.col * (boxW + gapX);
      const y = padY + reg.mapPos.row * (boxH + gapY);
      centers[reg.id] = { x: x + boxW / 2, y: y + boxH / 2 };
      regionHitBoxes.push({ id: reg.id, x, y, w: boxW, h: boxH });
    }

    // Draw contagion corridors between neighboring regions
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    const drawn = new Set();
    for (const reg of REGIONS) {
      for (const nid of reg.neighbors) {
        const pair = [reg.id, nid].sort().join("-");
        if (drawn.has(pair)) continue;
        drawn.add(pair);
        const a = centers[reg.id];
        const b = centers[nid];
        const stressEdge = Math.max(agg[reg.id].rebel, agg[nid].rebel);
        ctx.strokeStyle = stressEdge > 0.28 ? pal.danger : pal.border;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    // Draw each region card + 16 county micro-cells (4x4 ABM grid)
    for (let i = 0; i < REGIONS.length; i++) {
      const reg = REGIONS[i];
      const box = regionHitBoxes[i];
      const stat = agg[reg.id];
      const isSelected = selectedRegionId === reg.id;

      ctx.fillStyle = pal.bgSurface;
      ctx.fillRect(box.x, box.y, box.w, box.h);

      ctx.strokeStyle = isSelected ? pal.ink : stat.rebel > 0.35 ? pal.danger : pal.border;
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeRect(box.x, box.y, box.w, box.h);

      // Header text
      const title = perspective === "mba" ? reg.mbaName : reg.name;
      ctx.fillStyle = pal.ink;
      ctx.font = "700 13.5px 'Noto Serif SC', Georgia, serif";
      ctx.fillText(title, box.x + 12, box.y + 22);

      const rebelPct = (stat.rebel * 100).toFixed(0);
      ctx.fillStyle = stat.rebel > 0.28 ? pal.danger : pal.inkSec;
      ctx.font = "700 12px ui-monospace, monospace";
      ctx.textAlign = "right";
      ctx.fillText(
        `${perspective === "mba" ? "违约" : "流民"} ${rebelPct}%`,
        box.x + box.w - 12,
        box.y + 22
      );
      ctx.textAlign = "left";

      // 4x4 county cells
      const counties = st.counties.filter((c) => c.regionId === reg.id);
      const gridX = box.x + 12;
      const gridY = box.y + 32;
      const gridW = box.w - 24;
      const gridH = box.h - 58;
      const cellGap = 4;
      const cols = 8;
      const rows = 2;
      const cellW = (gridW - cellGap * (cols - 1)) / cols;
      const cellH = (gridH - cellGap * (rows - 1)) / rows;

      counties.forEach((c, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cx = gridX + col * (cellW + cellGap);
        const cy = gridY + row * (cellH + cellGap);

        // Color encoding: rebel > 0.32 vermilion; stress > 1.18 ochre; else teal-slate depth
        let fill;
        if (c.rebel >= 0.32) {
          const t = clamp((c.rebel - 0.32) / 0.45, 0, 1);
          fill = lerpHex("#C95C4E", "#8A1919", t);
        } else if (c.rebel >= 0.16 || c.localStress >= 1.18) {
          fill = "#C48A35";
        } else {
          const t = clamp((c.peasant - 0.55) / 0.4, 0, 1);
          fill = lerpHex("#648D9B", "#245668", t);
        }

        ctx.fillStyle = fill;
        ctx.fillRect(cx, cy, cellW, cellH);
      });

      // Bottom metrics strip
      ctx.fillStyle = pal.inkMuted;
      ctx.font = "500 11.5px ui-monospace, monospace";
      const peasantStr = `${perspective === "mba" ? "健康" : "税基"} ${(stat.peasant * 100).toFixed(0)}%`;
      const stressStr = `实压 ${stat.stress > 0 ? stat.stress.toFixed(2) + "×" : "—"}`;
      ctx.fillText(peasantStr, box.x + 12, box.y + box.h - 9);
      ctx.textAlign = "right";
      ctx.fillText(stressStr, box.x + box.w - 12, box.y + box.h - 9);
      ctx.textAlign = "left";
    }

    renderSelectedRegionBar(agg);
  }

  function renderSelectedRegionBar(agg) {
    const reg = REGIONS.find((r) => r.id === selectedRegionId) || REGIONS[0];
    const stat = agg[reg.id];
    const isMba = perspective === "mba";
    const name = isMba ? reg.mbaName : reg.name;
    $("ui-region-detail").innerHTML = `
      <span><strong>${name}（${isMba ? "16 区域渠道" : "16 县"}）</strong> · ${isMba ? "健康渠道" : "自耕农"} <strong>${(stat.peasant * 100).toFixed(1)}%</strong> · ${isMba ? "违约倒戈" : "流民义军"} <strong style="color:${stat.rebel > 0.25 ? "var(--accent-danger)" : "inherit"}">${(stat.rebel * 100).toFixed(1)}%</strong> · ${isMba ? "停摆损耗" : "荒芜"} ${(stat.ruined * 100).toFixed(1)}%</span>
      <span>${isMba ? "需求敏感度" : "旱灾敏感度"} ${reg.droughtSensitivity.toFixed(2)}× · ${isMba ? "营收权重" : "赋税权重"} ${reg.baseWealth.toFixed(1)}</span>
    `;
  }

  function lerpHex(a, b, t) {
    const pa = parseInt(a.slice(1), 16);
    const pb = parseInt(b.slice(1), 16);
    const r = Math.round(((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * t);
    const g = Math.round(((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * t);
    const bl = Math.round((pa & 255) + ((pb & 255) - (pa & 255)) * t);
    return `rgb(${r},${g},${bl})`;
  }

  // Rendering: Fiscal & Population Time-Series Charts -----------------------
  function drawFiscalChart() {
    const canvas = $("canvas-fiscal");
    const W = 420;
    const H = 210;
    const ctx = prepCanvas(canvas, W, H);
    const pal = getPalette();
    const hist = sim.state.history;

    ctx.fillStyle = pal.bgSurface;
    ctx.fillRect(0, 0, W, H);

    const padL = 44, padR = 14, padT = 24, padB = 26;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const treasVals = hist.map((h) => h.treasury);
    const revVals = hist.map((h) => h.taxRevenue + h.customsRevenue);
    const milVals = hist.map((h) => h.militaryCost);
    const maxVal = Math.max(400, ...treasVals, ...revVals, ...milVals);
    const minVal = Math.min(-140, ...treasVals);
    const yAt = (v) => padT + innerH * (1 - (v - minVal) / (maxVal - minVal));
    const xAt = (t) => padL + (t / 34) * innerW;

    // Zero baseline
    const yZero = yAt(0);
    ctx.strokeStyle = pal.danger;
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, yZero);
    ctx.lineTo(W - padR, yZero);
    ctx.stroke();
    ctx.setLineDash([]);

    // Y ticks
    ctx.fillStyle = pal.inkMuted;
    ctx.font = "500 11px ui-monospace, monospace";
    [maxVal, Math.round((maxVal + minVal) / 2), 0, minVal].forEach((val) => {
      const y = yAt(val);
      ctx.fillText(`${Math.round(val)}`, 4, y + 4);
    });

    // Draw curves
    drawLine(ctx, hist, (h) => xAt(h.turn), (h) => yAt(h.treasury), pal.primary, 2.5);
    if (hist.length > 1) {
      drawLine(ctx, hist.slice(1), (h) => xAt(h.turn), (h) => yAt(h.taxRevenue + h.customsRevenue), pal.ok, 1.8);
      drawLine(ctx, hist.slice(1), (h) => xAt(h.turn), (h) => yAt(h.militaryCost), pal.danger, 1.8);
    }

    // Legend
    const legY = 13;
    drawMiniLegend(ctx, padL, legY, pal.primary, perspective === "mba" ? "现金储备" : "太仓存银");
    drawMiniLegend(ctx, padL + 84, legY, pal.ok, perspective === "mba" ? "当季回款" : "实收税银");
    drawMiniLegend(ctx, padL + 168, legY, pal.danger, perspective === "mba" ? "防御支出" : "军费开支");

    // X ticks
    ctx.fillStyle = pal.inkMuted;
    ctx.fillText(perspective === "mba" ? "Y1" : "1627", padL, H - 7);
    ctx.fillText(perspective === "mba" ? "Y9" : "1636", padL + innerW * 0.48, H - 7);
    ctx.fillText(perspective === "mba" ? "Y17" : "1644", W - padR - 28, H - 7);
  }

  function drawPopChart() {
    const canvas = $("canvas-pop");
    const W = 420;
    const H = 210;
    const ctx = prepCanvas(canvas, W, H);
    const pal = getPalette();
    const hist = sim.state.history;

    ctx.fillStyle = pal.bgSurface;
    ctx.fillRect(0, 0, W, H);

    const padL = 38, padR = 34, padT = 24, padB = 26;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const xAt = (t) => padL + (t / 34) * innerW;
    const yPct = (v) => padT + innerH * (1 - clamp(v, 0, 1));
    const yPrice = (v) => padT + innerH * (1 - clamp((v - 0.6) / 2.6, 0, 1));

    // Grid
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach((p) => {
      const y = yPct(p);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
    });

    // Rebel collapse line (46%)
    ctx.strokeStyle = pal.danger;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(padL, yPct(0.46));
    ctx.lineTo(W - padR, yPct(0.46));
    ctx.stroke();
    ctx.setLineDash([]);

    // Lines
    drawLine(ctx, hist, (h) => xAt(h.turn), (h) => yPct(h.peasantShare), pal.primary, 2.4);
    drawLine(ctx, hist, (h) => xAt(h.turn), (h) => yPct(h.rebelShare), pal.danger, 2.4);

    // Silver Price Index dashed overlay
    ctx.save();
    ctx.setLineDash([5, 3]);
    drawLine(ctx, hist, (h) => xAt(h.turn), (h) => yPrice(h.silverPriceIndex), pal.warn, 2.0);
    ctx.restore();

    // Axes labels
    ctx.fillStyle = pal.inkMuted;
    ctx.font = "500 11px ui-monospace, monospace";
    ctx.fillText("100%", 3, padT + 4);
    ctx.fillText("50%", 7, yPct(0.5) + 4);
    ctx.fillText("0%", 12, padT + innerH + 4);
    ctx.fillStyle = pal.warn;
    ctx.fillText("3.2×", W - padR + 4, padT + 4);
    ctx.fillText("1.0×", W - padR + 4, yPrice(1.0) + 4);

    drawMiniLegend(ctx, padL, 13, pal.primary, perspective === "mba" ? "健康渠道" : "自耕农");
    drawMiniLegend(ctx, padL + 78, 13, pal.danger, perspective === "mba" ? "违约率" : "流民占比");
    drawMiniLegend(ctx, padL + 156, 13, pal.warn, perspective === "mba" ? "紧缩倍率" : "银价倍率");

    ctx.fillStyle = pal.inkMuted;
    ctx.fillText(perspective === "mba" ? "Y1" : "1627", padL, H - 7);
    ctx.fillText(perspective === "mba" ? "Y9" : "1636", padL + innerW * 0.48, H - 7);
    ctx.fillText(perspective === "mba" ? "Y17" : "1644", W - padR - 28, H - 7);
  }

  function drawLine(ctx, arr, xFn, yFn, color, width) {
    if (!arr.length) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    arr.forEach((item, i) => {
      const x = xFn(item);
      const y = yFn(item);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function drawMiniLegend(ctx, x, y, color, text) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y - 4, 12, 3);
    ctx.fillStyle = getPalette().inkSec;
    ctx.font = "500 11.5px 'Noto Sans SC', sans-serif";
    ctx.fillText(text, x + 16, y);
  }

  // Tab 2: Monte Carlo & Phase Space Lab ------------------------------------
  function runAndRenderLab() {
    const withReforms = $("chk-lab-reforms").checked;
    const p = {
      taxRate: Number($("slider-tax").value) / 100,
      militaryRatio: Number($("slider-mil").value) / 100,
      reliefBudget: Number($("slider-relief").value) / 100,
      maritimeOpenness: Number($("slider-maritime").value) / 100,
    };

    const mc = runMonteCarlo({
      runs: 60,
      baseSeed: 1627,
      maxTurns: 34,
      createSim: (seed) => new MingSilverSimulator(seed, Object.assign({}, p)),
      stepHook: withReforms
        ? (s) => {
            if (s.state.turn === 2 && s.state.anticorruptionCount === 0) s.applyDecree("anticorruption");
            if (s.state.turn === 6 && !s.state.gentryTaxReformed) s.applyDecree("gentry_tax");
            if (s.state.turn === 22 && s.state.paperSilverTurns === 0) s.applyDecree("paper_silver");
          }
        : null,
    });

    const phase = computePhaseDiagram({
      militaryRatio: p.militaryRatio,
      reliefBudget: p.reliefBudget,
      withReforms,
      runsPerCell: 6,
    });

    labData = { mc, phase, policy: p, withReforms };
    renderLabView();
  }

  function renderLabView() {
    if (!labData) return;
    const { mc, phase, policy } = labData;
    const c = COPY[perspective];
    const pal = getPalette();

    const failText = Object.entries(mc.outcomes)
      .filter(([k]) => k !== "victory")
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => {
        const map = {
          defeat_rebel: perspective === "mba" ? "渠道崩盘" : "流民倾覆",
          defeat_liaodong: perspective === "mba" ? "壁垒失守" : "关宁失守",
          defeat_bankrupt: perspective === "mba" ? "现金断裂" : "太仓枯竭",
          defeat_court: perspective === "mba" ? "治理失控" : "朝局崩解",
        };
        return `${map[k] || k} ${v}次`;
      })
      .join(" · ") || "零崩溃";

    $("ui-mc-summary").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">${perspective === "mba" ? "穿越周期生存率" : "1644 生存概率"}</div>
        <div class="kpi-value ${mc.victoryRate >= 0.7 ? "ok" : mc.victoryRate >= 0.35 ? "warn" : "danger"}">${(mc.victoryRate * 100).toFixed(1)}%</div>
        <div class="kpi-sub">60 组随机扰动样本</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">平均坚持回合</div>
        <div class="kpi-value">${mc.avgSurvivalTurns.toFixed(1)}<span style="font-size:13px;font-weight:500;"> / 34</span></div>
        <div class="kpi-sub">约 ${(mc.avgSurvivalTurns / 2).toFixed(1)} 年</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">平均累计实收</div>
        <div class="kpi-value">${mc.avgCumRevenue.toFixed(0)}</div>
        <div class="kpi-sub">${c.kpiTreasuryUnit}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">主要失败归因</div>
        <div class="kpi-value" style="font-size:13.5px;margin-top:8px;">${failText}</div>
        <div class="kpi-sub">当前参数组合诊断</div>
      </div>
    `;

    // Draw MC Confidence Band Canvas
    const canvas = $("canvas-mc");
    const W = 820, H = 220;
    const ctx = prepCanvas(canvas, W, H);
    ctx.fillStyle = pal.bgSurface;
    ctx.fillRect(0, 0, W, H);

    const padL = 44, padR = 20, padT = 26, padB = 28;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const xAt = (t) => padL + (t / 34) * innerW;
    const yPct = (pct) => padT + innerH * (1 - clamp(pct, 0, 100) / 100);

    // Grid
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    [25, 50, 75].forEach((v) => {
      const y = yPct(v);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
    });

    // P10-P90 Shaded Peasant Band
    ctx.fillStyle = "rgba(36, 86, 104, 0.16)";
    ctx.beginPath();
    mc.peasantBands.forEach((b, t) => {
      const x = xAt(t), y = yPct(b.p90);
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    for (let t = mc.peasantBands.length - 1; t >= 0; t--) {
      ctx.lineTo(xAt(t), yPct(mc.peasantBands[t].p10));
    }
    ctx.closePath();
    ctx.fill();

    // P50 Peasant median
    ctx.strokeStyle = pal.primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    mc.peasantBands.forEach((b, t) => {
      const x = xAt(t), y = yPct(b.p50);
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Survival curve
    ctx.strokeStyle = pal.danger;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    mc.survivalCurve.forEach((v, t) => {
      const x = xAt(t), y = yPct(v);
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Ticks & legend
    ctx.fillStyle = pal.inkMuted;
    ctx.font = "500 11px ui-monospace, monospace";
    ctx.fillText("100%", 4, padT + 4);
    ctx.fillText("50%", 10, yPct(50) + 4);
    ctx.fillText("0%", 16, padT + innerH + 4);
    ctx.fillText(perspective === "mba" ? "Y1" : "1627", padL, H - 8);
    ctx.fillText(perspective === "mba" ? "Y9" : "1636", padL + innerW * 0.48, H - 8);
    ctx.fillText(perspective === "mba" ? "Y17" : "1644", W - padR - 28, H - 8);

    drawMiniLegend(ctx, padL, 14, pal.danger, "王朝/集团实时存活率 (%)");
    drawMiniLegend(ctx, padL + 185, 14, pal.primary, "税基/健康渠道中位数与 P10–P90 置信带");

    // Render 7x7 Phase Diagram Table (rows: high tax on top -> low tax on bottom)
    const cols = phase[0].map((cell) => `${Math.round(cell.maritimeOpenness * 100)}%`);
    const curTaxIdx = Math.round(policy.taxRate * 6);
    const curMarIdx = Math.round(policy.maritimeOpenness * 6);

    let html = `<thead><tr><th>${c.phaseYLabel} \\ ${c.phaseXLabel}</th>${cols
      .map((lbl) => `<th>开海 ${lbl}</th>`)
      .join("")}</tr></thead><tbody>`;

    for (let ti = phase.length - 1; ti >= 0; ti--) {
      const taxPct = Math.round(phase[ti][0].taxRate * 100);
      html += `<tr><th>税压 ${taxPct}%</th>`;
      for (let mi = 0; mi < phase[ti].length; mi++) {
        const cell = phase[ti][mi];
        const isCurrent = ti === curTaxIdx && mi === curMarIdx;
        const pct = Math.round(cell.winRate * 100);
        const bg =
          cell.winRate >= 0.75
            ? "#245668"
            : cell.winRate >= 0.4
            ? "#9A6721"
            : cell.winRate > 0
            ? "#C26045"
            : "#9E2B25";
        const fg = "#ffffff";
        const failBadge =
          cell.winRate === 0
            ? cell.dominantFail === "defeat_bankrupt"
              ? "枯竭"
              : cell.dominantFail === "defeat_liaodong"
              ? "失防"
              : "崩盘"
            : `${pct}%`;

        html += `<td class="phase-cell ${isCurrent ? "current" : ""}"
          data-tax="${cell.taxRate}" data-maritime="${cell.maritimeOpenness}"
          style="background:${bg};color:${fg};"
          title="税率 ${taxPct}% × 开海 ${Math.round(cell.maritimeOpenness * 100)}%：生存率 ${pct}%（点击直接应用参数）">
          ${failBadge}
        </td>`;
      }
      html += "</tr>";
    }
    html += "</tbody>";
    $("ui-phase-table").innerHTML = html;

    $("ui-phase-table").querySelectorAll(".phase-cell").forEach((td) => {
      td.addEventListener("click", () => {
        const tVal = Number(td.dataset.tax);
        const mVal = Number(td.dataset.maritime);
        $("slider-tax").value = Math.round(tVal * 100);
        $("slider-maritime").value = Math.round(mVal * 100);
        resetSim();
        switchTab("sim");
        startAutoPlay();
      });
    });
  }

  // Share Poster Modal ------------------------------------------------------
  function openPosterModal() {
    const c = COPY[perspective];
    const st = sim.state;
    const last = st.history[st.history.length - 1];
    const review = generateAdvisorReview(sim, perspective);
    const isVictory = st.outcome === "victory";
    const meta = st.ended
      ? c.outcomes[st.outcome]
      : {
          title: `推演进行至 ${turnToLabel(st.turn, perspective)}`,
          desc: `当前银价通缩倍率 ${last.silverPriceIndex.toFixed(2)}×，自耕农税基 ${(last.peasantShare * 100).toFixed(1)}%，太仓存银 ${last.treasury.toFixed(0)} ${c.kpiTreasuryUnit}。`,
        };

    const grade = st.ended ? st.outcomeGrade : last.rebelShare < 0.18 ? "A" : "B";
    const gradeLabel = st.ended ? c.gradeLabels[grade] : "推演战报";

    currentPosterUrl = renderSharePoster($("canvas-poster"), {
      title: c.title,
      subtitle: c.subtitle,
      isVictory: st.ended ? isVictory : last.rebelShare < 0.25,
      grade,
      gradeLabel,
      outcomeTitle: meta.title,
      outcomeSummary: meta.desc,
      kpis: [
        { label: "坚持节点", value: turnToLabel(st.turn, perspective), sub: `共 ${st.turn}/34 回合` },
        { label: c.kpiTreasury, value: `${last.treasury.toFixed(0)}`, sub: c.kpiTreasuryUnit, accent: last.treasury < 0 ? "#A62626" : "#245668" },
        { label: "银价峰值", value: `${st.peakSilverPrice.toFixed(2)}×`, sub: "通缩倍率", accent: "#9A6721" },
        { label: "累计财税", value: `${st.cumulativeTaxRevenue.toFixed(0)}`, sub: c.kpiTreasuryUnit },
      ],
      chartTitle: `${c.chartPopTitle}（1627–1644）`,
      legendPeasant: perspective === "mba" ? "健康渠道" : "自耕农税基",
      legendRebel: perspective === "mba" ? "违约率" : "流民义军",
      history: st.history,
      advisorTitle: review.zhangTitle,
      advisorComment: `${review.zhangText}\n${review.scholarText}`,
    });

    $("poster-img").src = currentPosterUrl;
    $("poster-modal").classList.add("open");
  }

  // Tab Switching & Master Render -------------------------------------------
  function switchTab(tabName) {
    document.querySelectorAll(".tab-btn").forEach((b) => {
      const active = b.dataset.tab === tabName;
      b.classList.toggle("active", active);
      b.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".tab-pane").forEach((pane) => {
      pane.classList.toggle("active", pane.id === `tab-${tabName}`);
    });
    if (tabName === "lab" && !labData) {
      runAndRenderLab();
    } else if (tabName === "lab") {
      renderLabView();
    } else if (tabName === "sim") {
      drawStrategicMap();
      drawFiscalChart();
      drawPopChart();
    }
  }

  function renderAll() {
    renderCopyAndLabels();
    renderCausalChain();
    renderKPIs();
    renderDecrees();
    drawStrategicMap();
    drawFiscalChart();
    drawPopChart();
    renderChronicle();
    renderOutcomeBanner();
    updatePlayButton();
  }

  // Event Binding -----------------------------------------------------------
  function init() {
    if (/\/p008(\/|$)/i.test(window.location.pathname)) {
      const backBtn = $("btn-back-hub");
      if (backBtn) backBtn.style.display = "inline-flex";
    }
    $("ui-python-excerpt").textContent = PYTHON_EXCERPT;

    $("btn-mode-history").addEventListener("click", () => {
      perspective = "history";
      renderAll();
      if (labData) renderLabView();
    });
    $("btn-mode-mba").addEventListener("click", () => {
      perspective = "mba";
      renderAll();
      if (labData) renderLabView();
    });

    $("btn-play").addEventListener("click", () => {
      if (timer) stopAutoPlay();
      else startAutoPlay();
    });
    $("btn-step").addEventListener("click", () => {
      stopAutoPlay();
      doStep();
    });
    $("btn-reset").addEventListener("click", () => resetSim(null, null));
    $("btn-speed").addEventListener("click", () => {
      speedMult = speedMult === 1 ? 2 : 1;
      $("btn-speed").textContent = `速度 ${speedMult}×`;
      if (timer) startAutoPlay();
    });

    const bindSlider = (id, valId, policyKey) => {
      $(id).addEventListener("input", (e) => {
        activePreset = null;
        const pct = Number(e.target.value);
        $(valId).textContent = `${pct}%`;
        sim.policy[policyKey] = pct / 100;
        renderCopyAndLabels();
      });
    };
    bindSlider("slider-tax", "val-tax", "taxRate");
    bindSlider("slider-mil", "val-mil", "militaryRatio");
    bindSlider("slider-relief", "val-relief", "reliefBudget");
    bindSlider("slider-maritime", "val-maritime", "maritimeOpenness");

    // Map click/hover region selection
    const mapCanvas = $("canvas-map");
    const pickRegion = (evt) => {
      const rect = mapCanvas.getBoundingClientRect();
      const x = ((evt.clientX - rect.left) / rect.width) * 840;
      const y = ((evt.clientY - rect.top) / rect.height) * 310;
      for (const box of regionHitBoxes) {
        if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
          if (selectedRegionId !== box.id) {
            selectedRegionId = box.id;
            drawStrategicMap();
          }
          break;
        }
      }
    };
    mapCanvas.addEventListener("click", pickRegion);
    mapCanvas.addEventListener("mousemove", pickRegion);

    // Tabs
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Lab actions
    $("btn-run-lab").addEventListener("click", runAndRenderLab);
    $("chk-lab-reforms").addEventListener("change", runAndRenderLab);

    // Share Poster Modal
    $("btn-open-poster").addEventListener("click", openPosterModal);
    $("btn-close-poster").addEventListener("click", () => $("poster-modal").classList.remove("open"));
    $("poster-modal").addEventListener("click", (e) => {
      if (e.target === $("poster-modal")) $("poster-modal").classList.remove("open");
    });
    $("btn-download-poster").addEventListener("click", () => {
      if (!currentPosterUrl) return;
      const a = document.createElement("a");
      a.href = currentPosterUrl;
      a.download = `PHSL-P008-${perspective}-T${sim.state.turn}.png`;
      a.click();
    });

    syncSlidersFromPolicy();
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
