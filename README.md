# P008: Late Ming Silver Deflation Crisis (1627–1644)

[![PHSL Series](https://img.shields.io/badge/PHSL_Series-P008-1f4e5f.svg)](https://www.pystrategylab.com/freehistorysimulator)
[![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](python/p008_ming_silver_crisis.py)
[![Web](https://img.shields.io/badge/Web-Zero_Cold_Start_HTML%2FJS-245668.svg)](web/index.html)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**A white-box 96-county Agent-Based Model (ABM) coupled with a monetary-fiscal stock-flow engine reconstructing the 1627–1644 Ming Silver Deflation Crisis—shipped as both a zero-cold-start client-side web simulator and a bit-exact isomorphic Python reference library.**

> *"Under silver deflation, raising nominal taxes does not fill the treasury—it destroys the peasant tax base faster than rates rise, trapping the state in a fiscal death spiral."*

**Lab Portal:** [PHSL Free Historical Strategy Simulators](https://www.pystrategylab.com/freehistorysimulator)

---

## Overview & Core Counter-Intuitive Thesis

Why did Emperor Chongzhen's Ming Empire collapse in 1644 despite aggressively raising emergency war surtaxes (*Sanxiang* / 三饷) across one of the largest economies on Earth?

Under the **Single Whip Law (一条鞭法)**, land taxes were assessed in **silver** while rural households produced **grain**. When external silver inflows collapsed (Japan's *Sakoku* edict of 1639 and Manila Galleon disruptions in 1640) and panic hoarding spiked, the real price of silver in grain surged (**deflation / 银贵谷贱**). Raising nominal tax rates to fund two-front defense multiplied peasants' real grain burden—pushing marginal farmers into bankruptcy and rebellion (**流民**), collapsing the active tax base while exploding domestic suppression outlays.

**P008** makes this **Deflation Laffer Death Spiral** interactive and falsifiable:
- **Zero-Cold-Start Web Edition (`web/`)**: Pure HTML/CSS/JS with **zero external runtime dependencies** (deployable directly to Cloudflare Pages, Vercel, or GitHub Pages). Includes a 96-county strategic canvas map, live 5-node causal chain, **Historical ↔ MBA Commercial Perspective Switch**, 4 mid-campaign sliders + 4 strategic decrees, 60-run Monte Carlo confidence bands, a clickable `7×7` policy phase-transition map, and PNG debrief poster export.
- **White-Box Python Edition (`python/`)**: Pure Python standard-library reference model sharing a bit-exact **Mulberry32 PRNG** with the web frontend, verified to produce identical trajectories down to the decimal place.

---

## Model Mechanics

```
  External Silver Shocks (1639 Sakoku / 1640 Manila) + Panic Hoarding
                                │
                                ▼
    Silver Price Multiplier = clamp(86 / max(24, SilverSupply × (1 - Hoarding)), 0.65, 3.20)
                                │
                                ▼
    County Real Burden = (NominalTax × EffectiveSilver × GentryRelief) / LocalHarvest
                                │
        ┌───────────────────────┴───────────────────────┐
        ▼ (NetStress > 1.20 nonlinear cliff)            ▼
  Peasant Bankruptcy & 6-Region Contagion         Actual Silver Collected
  (96 County Agents: Peasant / Rebel / Ruined)    Shrinks as Tax Base Collapses
        │                                               │
        └──────────────▶ Military Outlays Surge ◀───────┘
                         Treasury Deficit & Troop Arrears
```

### Key White-Box Equations (`python/p008_ming_silver_crisis.py` & `web/p008-model.js`)

1. **Deflation Multiplier (`_calc_silver_price`)**:
   $$\text{SilverPriceIndex} = \operatorname{clamp}\!\left(\frac{86}{\max(24,\; \text{SilverSupply} \cdot (1 - \text{HoardingRate}))},\; 0.65,\; 3.20\right)$$
2. **Real Household Tax Burden (`Single Whip Law` Amplification)**:
   $$\text{RealBurden}_i = \frac{(0.40 + 1.48 \cdot \text{TaxRate}) \cdot \text{EffectiveSilverMult} \cdot \text{GentryRelief}}{\text{LocalHarvest}_i}$$
3. **96-County Nonlinear Bankruptcy & Spatial Contagion**:
   Six strategic regions (**Beijing/Capital**, **Liaodong Frontier**, **Shaanxi**, **Henan**, **Jiangnan**, **Fujian-Guangdong Maritime**), each containing **16 county agents** (`96` total), update semi-annually across **34 turns** (`1627 Autumn → 1644 Spring`). Once `NetStress > 1.20`, peasant bankruptcy accelerates super-linearly (`0.029 × (NetStress - 1.20)^1.46`) and propagates across regional neighbor links.
4. **Actual Silver Collected (Deflation Laffer Curve)**:
   $$\text{TaxRevenue} = (1 - \text{Corruption}) \sum_{i=1}^{96} 0.74 \cdot W_i \cdot \text{Peasant}_i \cdot \max(0.18,\; 1 - 1.15 \cdot \text{Rebel}_i) \cdot \text{NominalTax}$$

---

## Verified Benchmark Results (Seed `1627`, Python ↔ JS Bit-Exact)

| Preset Strategy | Outcome & Survival Horizon | Final Treasury | Cumulative Silver Revenue | Core Mechanism Demonstrated |
| :--- | :--- | ---: | ---: | :--- |
| **Historical Route** *(Chongzhen baseline)* | `defeat_rebel` at **1640 Spring (T25/34)** | `-43.9` | `5,765.2` | Sea ban + escalating surtaxes erode tax base into deficit |
| **Extreme Tax Hike** *(95% surtax)* | `defeat_rebel` at **1636 Autumn (T18/34)** | `-488.3` | `3,914.2` | **Deflation Laffer Trap**: maximum tax rate collects **32% less** total revenue and collapses 7 turns earlier |
| **Blind Austerity** *(underfund frontier)* | `defeat_liaodong` at **1633 Autumn (T12/34)** | `-117.1` | `1,561.6` | Starving the core frontier defense triggers early external breach |
| **Maritime & Tax Reform** *(counterfactual)* | **`victory` (Grade S) at 1644 Spring (T34/34)** | `+1,236.6` | `9,763.5` | Maritime silver inflows + equitable taxation + grain/copper decoupling yield **+69% higher** cumulative revenue than history |

> **Phase-Space Finding**: Without institutional reforms (*Equitable Gentry Tax* + *Grain/Copper Decoupling*), strict maritime prohibition (`maritime_openness ≤ 0.33`) produces **0% survival across every tax rate**—low taxes trigger treasury bankruptcy, while high taxes trigger peasant collapse. Enacting institutional reforms shifts the survival frontier dramatically leftward.

---

## Historical × MBA Strategy Mapping

The web simulator features a live **one-click Dual-Perspective Switch** mapping every indicator, regional grid, historical anchor event, and post-mortem critique:

| Historical Strategy View (`1627–1644`) | MBA Corporate Liquidity View (`34 Quarters`) | Underlying Mechanism |
| :--- | :--- | :--- |
| **Silver Supply / Sakoku Shock** | **External Capital & Liquidity Tightening** | Exogenous monetary contraction |
| **Silver Price Deflation Multiplier** | **Real Debt / Liquidity Squeeze Multiplier** | Fixed obligations surge in real terms |
| **Sanxiang Surtax (`tax_rate`)** | **Channel Stuffing & Price Hikes** | Extracting short-term cash from stressed partners |
| **Peasant Tax Base → Rebels** | **Healthy Distributors → Defaults & Defection** | Nonlinear partner collapse & contagion |
| **Liaodong Frontier Defense** | **Core Moat / Flagship R&D Protection** | Non-negotiable defensive floor |
| **Maritime Trade Openness** | **Overseas Expansion & Diversified Financing** | External liquidity buffer vs. governance friction |
| **4 Mid-Campaign Imperial Decrees** | **4 Boardroom Turnaround Directives** | Structural reform trade-offs against political capital |

---

## Quick Start

### 1. Run the Zero-Cold-Start Web Simulator Locally
No build step or Node dependencies required—serve `web/` with any static server:
```bash
git clone https://github.com/pystrategylab/P008-Ming-Silver-Crisis.git
cd P008-Ming-Silver-Crisis
python3 -m http.server 8080 --directory web
```
Open `http://localhost:8080` in your browser, or deploy the `web/` folder directly to **Cloudflare Pages**, **Vercel**, or **GitHub Pages**.

### 2. Run the White-Box Python Model & Calibration Tests
Requires Python `3.10+` (standard library only—zero third-party dependencies):
```bash
python3 python/p008_ming_silver_crisis.py
python3 -m unittest discover -s python -p "test_*.py" -v
```

---

## Project Structure

```text
P008-Ming-Silver-Crisis/
├── python/
│   ├── p008_ming_silver_crisis.py   # White-box 96-county ABM + stock-flow engine (stdlib only)
│   └── test_model.py                # Determinism, conservation & behavioral calibration tests
├── web/
│   ├── index.html                   # Zero-cold-start interactive web entry
│   ├── styles.css                   # Archival ledger / editorial Vanilla CSS theme
│   ├── sim-core.js                  # Reusable PHSL core (Mulberry32 PRNG, Monte Carlo, PNG poster)
│   ├── p008-model.js                # Bit-exact JS counterpart of the Python model + dual copy
│   └── app.js                       # 96-county Canvas map, charts, phase lab & UI controller
├── LICENSE                          # MIT License
└── README.md                        # Documentation
```

---

## PHSL Open-Source Series

Part of the **Python Historical Strategy Lab (PHSL)** computational strategy collection (*"Code is Inference. Bleed in the code, to survive in reality."*):

| Project | Repository | Historical Prototype | Strategic Theme |
| :--- | :--- | :--- | :--- |
| **P002** | [**seapower**](https://github.com/pystrategylab/seapower) | 1914 Anglo-German Naval Rivalry | Command of the Sea, Blockade & Overhead Drag |
| **P003** | [**landpower**](https://github.com/pystrategylab/landpower) | 1904 Trans-Siberian Railway | Heavy-Asset J-Curve & Interior Lines |
| **P004** | [**P004-The-Moat-Trap**](https://github.com/pystrategylab/P004-The-Moat-Trap) | 1940 Maginot Line & Ardennes | Static Moat Trap & Dynamic Capabilities |
| **P005** | [**Fabianism**](https://github.com/pystrategylab/Fabianism) | Second Punic War (Fabius vs. Hannibal) | Asymmetric Attrition & Disruptive Innovation |
| **P006** | [**Gentactix**](https://github.com/pystrategylab/Gentactix) | Battle of Changping & Real GIS Maps | Multi-Model AI Wargame & Geometry Adjudication |
| **P008** | [**P008-Ming-Silver-Crisis**](https://github.com/pystrategylab/P008-Ming-Silver-Crisis) *(this repo)* | 1627–1644 Late Ming Silver Crisis | Deflation Death Spiral & Liquidity Crunch |

---

## License

Released under the [MIT License](LICENSE).  
Built by **Python Historical Strategy Lab (PHSL)** — [pystrategylab.com](https://www.pystrategylab.com) · [research@pystrategylab.com](mailto:research@pystrategylab.com)
