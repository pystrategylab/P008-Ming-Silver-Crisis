"""
PHSL Project 008: 明末白银危局与通缩螺旋 (1627-1644)
Ming Silver Deflation Crisis & Fiscal Death Spiral — White-Box ABM + Stock-Flow Model

Repository: Python Historical Strategy Lab (PHSL)
License: MIT

Core Counter-Intuitive Thesis:
Under the Single Whip Law (一条鞭法), taxes are assessed in silver while peasants produce grain.
When external silver inflows collapse (Japan Sakoku 1639, Manila Galleon disruption 1640) and
hoarding spikes, the real price of silver in grain surges (银贵谷贱 / deflation). Raising nominal
taxes (三饷加派) to cover rising military outlays pushes marginal peasants into bankruptcy and
rebellion (流民), shrinking the real tax base while escalating suppression costs — a fiscal death
spiral where higher tax rates produce *lower* actual silver revenue.

This Python reference implementation is numerically isomorphic to the web simulator
(`web/p008-model.js`), using the exact same deterministic Mulberry32 PRNG and equations.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import math
from typing import Dict, List, Optional, Tuple


# ---------------------------------------------------------------------------
# Deterministic PRNG (Mulberry32 — bit-identical to web/sim-core.js)
# ---------------------------------------------------------------------------
class Mulberry32:
    """Bit-exact Mulberry32 PRNG shared between Python and JavaScript."""

    def __init__(self, seed: int) -> None:
        self.state = seed & 0xFFFFFFFF

    def next_float(self) -> float:
        self.state = (self.state + 0x6D2B79F5) & 0xFFFFFFFF
        t = self.state
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        t &= 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0

    def normal_approx(self, mean: float = 0.0, std: float = 1.0) -> float:
        # Bates(3) centered approximation: deterministic and identical in JS
        u = (self.next_float() + self.next_float() + self.next_float() - 1.5) * 2.0
        return mean + u * std


# ---------------------------------------------------------------------------
# Region & Historical Anchor Definitions
# ---------------------------------------------------------------------------
REGIONS: List[Dict] = [
    {
        "id": "beijing",
        "name": "京畿·北直隶",
        "mba_name": "总部中枢",
        "counties": 16,
        "base_wealth": 4.2,
        "init_peasant": 0.86,
        "init_rebel": 0.04,
        "drought_sensitivity": 0.65,
        "neighbors": ["liaodong", "henan", "shaanxi"],
    },
    {
        "id": "liaodong",
        "name": "辽东·关宁",
        "mba_name": "核心护城河产线",
        "counties": 16,
        "base_wealth": 2.0,
        "init_peasant": 0.74,
        "init_rebel": 0.06,
        "drought_sensitivity": 0.55,
        "neighbors": ["beijing"],
    },
    {
        "id": "shaanxi",
        "name": "陕西·关中",
        "mba_name": "下沉边缘大区",
        "counties": 16,
        "base_wealth": 2.4,
        "init_peasant": 0.72,
        "init_rebel": 0.10,
        "drought_sensitivity": 1.35,
        "neighbors": ["beijing", "henan"],
    },
    {
        "id": "henan",
        "name": "河南·中原",
        "mba_name": "主干腰部市场",
        "counties": 16,
        "base_wealth": 4.8,
        "init_peasant": 0.82,
        "init_rebel": 0.06,
        "drought_sensitivity": 1.15,
        "neighbors": ["shaanxi", "beijing", "jiangnan"],
    },
    {
        "id": "jiangnan",
        "name": "江南·苏松",
        "mba_name": "高毛利现金牛区",
        "counties": 16,
        "base_wealth": 8.6,
        "init_peasant": 0.90,
        "init_rebel": 0.02,
        "drought_sensitivity": 0.50,
        "neighbors": ["henan", "coastal"],
    },
    {
        "id": "coastal",
        "name": "闽粤·海贸",
        "mba_name": "出海与外部融资口",
        "counties": 16,
        "base_wealth": 5.0,
        "init_peasant": 0.85,
        "init_rebel": 0.04,
        "drought_sensitivity": 0.40,
        "neighbors": ["jiangnan"],
    },
]

# Historical anchor events indexed by turn (0 = 1627 秋, 34 = 1644 春)
HISTORICAL_EVENTS: Dict[int, Dict] = {
    1: {
        "title": "陕北大旱·王二揭竿",
        "mba_title": "下沉市场需求断崖·首家代理违约",
        "drought_delta": -0.22,
        "silver_delta": 0.0,
        "qing_delta": 2.0,
        "rebel_spark": ("shaanxi", 0.06),
    },
    4: {
        "title": "己巳之变·后金绕道京畿",
        "mba_title": "竞品绕过护城河直攻核心大客户",
        "drought_delta": -0.05,
        "silver_delta": -4.0,
        "qing_delta": 10.0,
        "rebel_spark": ("beijing", 0.03),
    },
    8: {
        "title": "大凌河失利·辽饷缺口扩大",
        "mba_title": "核心防线失血·刚性运维成本飙升",
        "drought_delta": -0.06,
        "silver_delta": -4.0,
        "qing_delta": 7.0,
        "rebel_spark": ("shaanxi", 0.05),
    },
    12: {
        "title": "料罗湾海战·东南海贸震荡",
        "mba_title": "跨境外汇通道波动·外部资本观望",
        "drought_delta": 0.0,
        "silver_delta": -8.0,
        "qing_delta": 3.0,
        "rebel_spark": ("coastal", 0.03),
    },
    18: {
        "title": "皇太极称帝·清军入关劫掠",
        "mba_title": "头部对手完成巨额融资全面价格战",
        "drought_delta": -0.10,
        "silver_delta": -6.0,
        "qing_delta": 12.0,
        "rebel_spark": ("henan", 0.05),
    },
    23: {
        "title": "日本幕府锁国令·东亚白银断流",
        "mba_title": "全球资本暴力紧缩·一级市场冻结",
        "drought_delta": -0.08,
        "silver_delta": -20.0,
        "qing_delta": 5.0,
        "rebel_spark": ("henan", 0.04),
    },
    25: {
        "title": "马尼拉航线受阻 + 崇祯大旱蝗灾",
        "mba_title": "外资撤离叠加行业需求冰点双重暴击",
        "drought_delta": -0.26,
        "silver_delta": -16.0,
        "qing_delta": 6.0,
        "rebel_spark": ("henan", 0.07),
    },
    28: {
        "title": "洛阳陷落·李自成「均田免赋」",
        "mba_title": "颠覆者补贴免佣虹吸存量渠道",
        "drought_delta": -0.06,
        "silver_delta": -8.0,
        "qing_delta": 6.0,
        "rebel_spark": ("henan", 0.09),
    },
    31: {
        "title": "松锦余波与京师大疫",
        "mba_title": "系统性黑天鹅与组织信心危机",
        "drought_delta": -0.10,
        "silver_delta": -6.0,
        "qing_delta": 8.0,
        "rebel_spark": ("beijing", 0.07),
    },
}


@dataclass
class PolicyLevers:
    """Continuous policy controls (adjustable mid-simulation every turn)."""

    tax_rate: float = 0.55          # 三饷加派强度 (0.0 - 1.0)
    military_ratio: float = 0.65    # 军费拨付强度 (0.2 - 1.0)
    relief_budget: float = 0.20     # 灾荒赈济投入 (0.0 - 1.0)
    maritime_openness: float = 0.25 # 开海通商程度 (0.0 - 1.0)


@dataclass
class CountyAgent:
    """Individual county agent (96 counties = 6 regions * 16 counties)."""

    region_id: str
    index: int
    base_wealth: float
    drought_sensitivity: float
    peasant: float
    rebel: float
    ruined: float
    local_stress: float = 0.0


@dataclass
class SimulationState:
    turn: int = 0
    max_turns: int = 34
    treasury: float = 340.0         # 太仓存银 (万两)
    silver_supply: float = 100.0    # 社会白银流通指数
    hoarding_rate: float = 0.14     # 市场/勋贵窖藏率
    silver_price_index: float = 1.0 # 银价倍率 (银贵谷贱指标)
    grain_index: float = 1.0        # 气候收成基准 (1.0 = 正常年景)
    qing_pressure: float = 28.0     # 关外后金/清军压力
    liaodong_defense: float = 78.0  # 关宁防线稳固度 (0-100)
    court_stability: float = 70.0   # 朝局稳定性 (0-100)
    corruption: float = 0.28        # 吏治寻租损耗率 (0.10-0.45)
    arrears_streak: int = 0         # 连续严重欠饷/枯竭回合数

    # Decree / reform flags
    gentry_tax_reformed: bool = False       # 官绅一体当差纳粮
    noble_levy_count: int = 0               # 括饷勋贵次数 (最多 2 次)
    paper_silver_turns: int = 0             # 银钱并行/本色折征剩余回合
    anticorruption_count: int = 0           # 严整吏治次数 (最多 2 次)

    # Last-turn telemetry
    last_tax_revenue: float = 0.0
    last_customs_revenue: float = 0.0
    last_military_cost: float = 0.0
    last_relief_cost: float = 0.0
    last_real_tax_burden: float = 1.0
    cumulative_tax_revenue: float = 0.0
    ended: bool = False
    outcome: str = "running"        # running | victory | defeat_rebel | defeat_liaodong | defeat_bankrupt | defeat_court
    outcome_grade: str = ""
    counties: List[CountyAgent] = field(default_factory=list)
    history: List[Dict] = field(default_factory=list)


def clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def turn_to_label(turn: int) -> str:
    year = 1627 + (turn + 1) // 2
    season = "秋" if turn % 2 == 0 else "春"
    return f"{year}年{season}"


class MingSilverSimulator:
    """
    White-box ABM + Stock-Flow Simulator for the Late Ming Silver Deflation Crisis (1627-1644).
    """

    def __init__(self, seed: int = 1627, policy: Optional[PolicyLevers] = None) -> None:
        self.seed = seed
        self.rng = Mulberry32(seed)
        self.policy = policy if policy is not None else PolicyLevers()
        self.state = self._create_initial_state()

    def _create_initial_state(self) -> SimulationState:
        counties: List[CountyAgent] = []
        for reg in REGIONS:
            for idx in range(reg["counties"]):
                jitter = (self.rng.next_float() - 0.5) * 0.06
                peasant = clamp(reg["init_peasant"] + jitter, 0.50, 0.96)
                rebel = clamp(reg["init_rebel"] - jitter * 0.4, 0.01, 0.25)
                ruined = max(0.0, 1.0 - peasant - rebel)
                counties.append(
                    CountyAgent(
                        region_id=reg["id"],
                        index=idx,
                        base_wealth=reg["base_wealth"],
                        drought_sensitivity=reg["drought_sensitivity"],
                        peasant=peasant,
                        rebel=rebel,
                        ruined=ruined,
                    )
                )
        st = SimulationState(counties=counties)
        st.silver_price_index = self._calc_silver_price(st.silver_supply, st.hoarding_rate)
        st.history.append(self._snapshot_metrics(st))
        return st

    @staticmethod
    def _calc_silver_price(silver_supply: float, hoarding_rate: float) -> float:
        effective_silver = max(24.0, silver_supply * (1.0 - hoarding_rate))
        # Normalized so 100 * (1 - 0.14) = 86 corresponds to price index 1.0
        return clamp(86.0 / effective_silver, 0.65, 3.20)

    def region_aggregates(self, st: Optional[SimulationState] = None) -> Dict[str, Dict[str, float]]:
        target = st if st is not None else self.state
        agg: Dict[str, Dict[str, float]] = {}
        for reg in REGIONS:
            cs = [c for c in target.counties if c.region_id == reg["id"]]
            n = len(cs)
            agg[reg["id"]] = {
                "peasant": sum(c.peasant for c in cs) / n,
                "rebel": sum(c.rebel for c in cs) / n,
                "ruined": sum(c.ruined for c in cs) / n,
                "stress": sum(c.local_stress for c in cs) / n,
            }
        return agg

    def apply_decree(self, decree_id: str) -> Tuple[bool, str]:
        """Enact one of 4 discrete strategic decrees mid-campaign."""
        st = self.state
        if st.ended:
            return False, "推演已结束"

        if decree_id == "gentry_tax":
            if st.gentry_tax_reformed:
                return False, "已推行「官绅一体当差纳粮」"
            st.gentry_tax_reformed = True
            st.court_stability = clamp(st.court_stability - 22.0, 0.0, 100.0)
            st.hoarding_rate = clamp(st.hoarding_rate - 0.04, 0.06, 0.55)
            return True, "推行「官绅一体当差纳粮」：自耕农实际税负降24%，税基扩大18%，但朝局震荡-22"

        if decree_id == "noble_levy":
            if st.noble_levy_count >= 2:
                return False, "勋贵括饷已达上限（2次）"
            st.noble_levy_count += 1
            gain = 210.0 if st.noble_levy_count == 1 else 135.0
            st.treasury += gain
            st.hoarding_rate = clamp(st.hoarding_rate - 0.06, 0.06, 0.55)
            st.court_stability = clamp(st.court_stability - (16.0 if st.noble_levy_count == 1 else 22.0), 0.0, 100.0)
            return True, f"第{st.noble_levy_count}次括饷勋贵：太仓立增+{gain:.0f}万两，释放窖藏白银，朝局受创"

        if decree_id == "paper_silver":
            if st.paper_silver_turns > 0:
                return False, f"银钱并行仍在生效中（剩余{st.paper_silver_turns}回合）"
            st.paper_silver_turns = 8
            st.court_stability = clamp(st.court_stability - 6.0, 0.0, 100.0)
            return True, "推行「本色折征·银钱并行」（8回合）：农税与白银部分脱钩，通缩税负放大效应降32%"

        if decree_id == "anticorruption":
            if st.anticorruption_count >= 2:
                return False, "吏治整饬已达上限（2次）"
            st.anticorruption_count += 1
            st.corruption = clamp(st.corruption - 0.075, 0.10, 0.45)
            st.court_stability = clamp(st.court_stability - 10.0, 0.0, 100.0)
            # Laying off post-station / redundant clerks briefly sparks Shanxi unrest
            for c in st.counties:
                if c.region_id in ("shaanxi", "henan"):
                    c.rebel = clamp(c.rebel + 0.03, 0.0, 1.0)
                    c.peasant = clamp(c.peasant - 0.03, 0.0, 1.0)
            return True, f"第{st.anticorruption_count}次严整吏治：官僚寻租损耗永久下降7.5%（现{st.corruption*100:.1f}%），裁撤驿卒令关中短暂波动"

        return False, f"未知政令: {decree_id}"

    def step(self) -> Dict:
        """Advance simulation by one half-year turn."""
        st = self.state
        if st.ended:
            return st.history[-1]

        st.turn += 1
        p = self.policy
        event = HISTORICAL_EVENTS.get(st.turn)

        # 1. Exogenous historical shocks (climate, global silver, Qing military pressure)
        # Mild mean reversion of climate + random weather noise
        weather_noise = self.rng.normal_approx(0.0, 0.035)
        st.grain_index = clamp(st.grain_index + (0.94 - st.grain_index) * 0.20 + weather_noise, 0.48, 1.12)

        # Secular East Asian silver inflow drift (declines after 1633)
        secular_silver_drift = -0.7 if st.turn < 12 else (-2.6 if st.turn < 22 else -3.8)
        # Maritime openness counteracts external silver shortage
        maritime_inflow = p.maritime_openness * (7.2 if st.turn < 22 else 6.4)
        st.silver_supply = clamp(st.silver_supply + secular_silver_drift + maritime_inflow + self.rng.normal_approx(0.0, 1.2), 28.0, 130.0)

        # Qing pressure slowly builds
        st.qing_pressure = clamp(st.qing_pressure + 0.72, 20.0, 88.0)

        if event:
            st.grain_index = clamp(st.grain_index + event["drought_delta"], 0.45, 1.12)
            # Maritime openness buffers 38% of external silver trade disruption via diversified routes
            silver_shock = event["silver_delta"] * (1.0 - 0.38 * p.maritime_openness) if event["silver_delta"] < 0 else event["silver_delta"]
            st.silver_supply = clamp(st.silver_supply + silver_shock, 28.0, 130.0)
            st.qing_pressure = clamp(st.qing_pressure + event["qing_delta"] * 0.75, 20.0, 88.0)
            spark_reg, spark_amt = event["rebel_spark"]
            for c in st.counties:
                if c.region_id == spark_reg:
                    delta = spark_amt * (1.0 - 0.40 * p.relief_budget)
                    c.rebel = clamp(c.rebel + delta, 0.0, 0.98)
                    c.peasant = clamp(c.peasant - delta, 0.02, 1.0)

        # 2. Endogenous silver hoarding (panic hoarding rises with rebel share & low treasury)
        agg_before = self.region_aggregates(st)
        national_rebel_before = sum(c.rebel for c in st.counties) / len(st.counties)
        target_hoarding = clamp(0.11 + 0.40 * national_rebel_before + (0.08 if st.treasury < 60 else 0.0) - 0.07 * p.maritime_openness, 0.07, 0.50)
        st.hoarding_rate = clamp(st.hoarding_rate + (target_hoarding - st.hoarding_rate) * 0.28, 0.07, 0.50)

        # 3. Silver deflation multiplier (银贵谷贱)
        st.silver_price_index = self._calc_silver_price(st.silver_supply, st.hoarding_rate)
        effective_silver_mult = st.silver_price_index
        if st.paper_silver_turns > 0:
            # Partial grain-tax / copper-coin substitution dampens silver deflation shock
            effective_silver_mult = 1.0 + (st.silver_price_index - 1.0) * 0.65
            st.paper_silver_turns -= 1

        # 4. Nominal vs Real tax burden & fiscal outlays
        # Base tax (no 三饷) = 0.40 (cannot sustain two-front war alone); full 三饷 pushes multiplier to 1.88x
        nominal_tax_mult = 0.40 + 1.48 * p.tax_rate
        gentry_relief = 0.74 if st.gentry_tax_reformed else 1.0
        gentry_base_bonus = 1.18 if st.gentry_tax_reformed else 1.0

        # Actual agricultural tax collection (depends on surviving peasants!)
        # Scaled to Late Ming semi-annual silver budget (~200-320 万两 / half-year)
        gross_tax = 0.0
        for c in st.counties:
            local_collect = c.peasant * max(0.18, 1.0 - 1.15 * c.rebel)
            gross_tax += c.base_wealth * 0.74 * local_collect * nominal_tax_mult * gentry_base_bonus
        cash_conversion = 0.92 if st.paper_silver_turns > 0 else 1.0
        tax_revenue = gross_tax * (1.0 - st.corruption) * cash_conversion

        # Maritime customs tariff revenue (scales with coastal stability & openness)
        coastal_health = agg_before["coastal"]["peasant"] * 0.6 + agg_before["jiangnan"]["peasant"] * 0.4
        customs_revenue = p.maritime_openness * 78.0 * coastal_health * (st.silver_supply / 100.0) * (1.0 - st.corruption * 0.45)

        # Required military expenditure: Liaodong border + domestic rebel suppression
        needed_border_mil = 112.0 + st.qing_pressure * 1.60
        needed_rebel_mil = national_rebel_before * 360.0
        total_needed_mil = needed_border_mil + needed_rebel_mil
        planned_mil_spend = total_needed_mil * p.military_ratio

        # Relief spending
        relief_spend = p.relief_budget * 82.0

        # Fixed imperial & administrative overhead
        admin_overhead = 70.0

        # Check treasury constraint (severe deficit forces actual troop pay cuts & mutiny risk)
        net_cash_flow = tax_revenue + customs_revenue - planned_mil_spend - relief_spend - admin_overhead
        st.treasury += net_cash_flow

        actual_mil_ratio = p.military_ratio
        if st.treasury < 0:
            shortfall_penalty = clamp(-st.treasury / 145.0, 0.0, 0.58)
            actual_mil_ratio = max(0.16, p.military_ratio * (1.0 - shortfall_penalty))
            st.arrears_streak += 1
        else:
            st.arrears_streak = max(0, st.arrears_streak - 1)

        st.last_tax_revenue = tax_revenue
        st.last_customs_revenue = customs_revenue
        st.last_military_cost = planned_mil_spend
        st.last_relief_cost = relief_spend
        st.cumulative_tax_revenue += tax_revenue + customs_revenue

        # 5. Update 96 county agents (ABM bankruptcy + spatial rebellion contagion + suppression)
        neighbor_map = {r["id"]: r["neighbors"] for r in REGIONS}
        suppression_power = clamp((actual_mil_ratio - 0.34) * 0.19, -0.05, 0.14)
        total_burden_accum = 0.0

        for c in st.counties:
            local_harvest = clamp(1.0 - (1.0 - st.grain_index) * c.drought_sensitivity, 0.34, 1.15)
            real_burden = (nominal_tax_mult * effective_silver_mult * gentry_relief) / local_harvest
            relief_shield = p.relief_budget * (0.48 if local_harvest < 0.85 else 0.22)
            net_stress = real_burden - relief_shield
            c.local_stress = net_stress
            total_burden_accum += net_stress

            nbr_ids = neighbor_map[c.region_id]
            nbr_rebel = sum(agg_before[nid]["rebel"] for nid in nbr_ids) / len(nbr_ids)
            own_reg_rebel = agg_before[c.region_id]["rebel"]

            # Non-linear bankruptcy & uprising trigger when real burden crosses ~1.20
            if net_stress > 1.20:
                bankrupt_rate = 0.029 * ((net_stress - 1.20) ** 1.46)
            else:
                bankrupt_rate = 0.0

            mutiny_push = 0.026 if st.treasury < -55 else 0.0
            contagion_push = 0.028 * own_reg_rebel + 0.020 * nbr_rebel
            rebel_inflow = c.peasant * clamp(bankrupt_rate + contagion_push * (0.38 + max(0.0, net_stress - 0.95)) + mutiny_push, 0.0, 0.28)

            pacify = c.rebel * clamp(suppression_power + (0.045 * p.relief_budget if net_stress < 1.20 else 0.0), 0.0, 0.22)
            reclaim = c.ruined * (0.05 if (net_stress < 1.10 and c.rebel < 0.14) else 0.01)

            micro_noise = self.rng.normal_approx(0.0, 0.006)

            new_rebel = clamp(c.rebel + rebel_inflow - pacify + micro_noise, 0.005, 0.96)
            new_ruined = clamp(c.ruined + rebel_inflow * 0.26 - reclaim, 0.0, 0.55)
            new_peasant = clamp(1.0 - new_rebel - new_ruined, 0.02, 0.99)
            norm = new_peasant + new_rebel + new_ruined
            c.peasant = new_peasant / norm
            c.rebel = new_rebel / norm
            c.ruined = new_ruined / norm

        st.last_real_tax_burden = total_burden_accum / len(st.counties)

        # 6. Update Liaodong border defense & Court stability
        border_balance = (actual_mil_ratio - 0.52) * 19.0 - max(0.0, st.qing_pressure - 34.0) * 0.068
        if st.treasury < -40:
            border_balance -= 5.0
        st.liaodong_defense = clamp(st.liaodong_defense + border_balance, 0.0, 100.0)

        agg_after = self.region_aggregates(st)
        national_rebel_after = sum(c.rebel for c in st.counties) / len(st.counties)
        court_delta = 1.6
        if p.maritime_openness > 0.62:
            court_delta -= (p.maritime_openness - 0.62) * 5.2
        if national_rebel_after > 0.24:
            court_delta -= (national_rebel_after - 0.24) * 14.0
        if st.treasury > 180 and st.liaodong_defense > 55:
            court_delta += 1.3
        if st.treasury < -30:
            court_delta -= 3.5
        st.court_stability = clamp(st.court_stability + court_delta, 0.0, 100.0)

        # 7. Check terminal conditions
        beijing_rebel = agg_after["beijing"]["rebel"]
        if beijing_rebel >= 0.60 or national_rebel_after >= 0.46:
            st.ended = True
            st.outcome = "defeat_rebel"
            st.outcome_grade = "D"
        elif st.liaodong_defense <= 10.0:
            st.ended = True
            st.outcome = "defeat_liaodong"
            st.outcome_grade = "D"
        elif st.treasury <= -120.0 and st.arrears_streak >= 3:
            st.ended = True
            st.outcome = "defeat_bankrupt"
            st.outcome_grade = "D"
        elif st.court_stability <= 8.0:
            st.ended = True
            st.outcome = "defeat_court"
            st.outcome_grade = "D"
        elif st.turn >= st.max_turns:
            st.ended = True
            st.outcome = "victory"
            avg_peasant = sum(c.peasant for c in st.counties) / len(st.counties)
            score = avg_peasant * 45.0 + (st.liaodong_defense / 100.0) * 25.0 + clamp(st.treasury / 350.0, 0.0, 1.0) * 15.0 + (st.court_stability / 100.0) * 15.0
            st.outcome_grade = "S" if score >= 74 else ("A" if score >= 60 else "B")

        snap = self._snapshot_metrics(st)
        st.history.append(snap)
        return snap

    def _snapshot_metrics(self, st: SimulationState) -> Dict:
        agg = self.region_aggregates(st)
        n = len(st.counties)
        return {
            "turn": st.turn,
            "label": turn_to_label(st.turn),
            "treasury": round(st.treasury, 1),
            "silver_supply": round(st.silver_supply, 1),
            "hoarding_rate": round(st.hoarding_rate, 3),
            "silver_price_index": round(st.silver_price_index, 2),
            "grain_index": round(st.grain_index, 2),
            "peasant_share": round(sum(c.peasant for c in st.counties) / n, 3),
            "rebel_share": round(sum(c.rebel for c in st.counties) / n, 3),
            "liaodong_defense": round(st.liaodong_defense, 1),
            "court_stability": round(st.court_stability, 1),
            "tax_revenue": round(st.last_tax_revenue, 1),
            "customs_revenue": round(st.last_customs_revenue, 1),
            "military_cost": round(st.last_military_cost, 1),
            "relief_cost": round(st.last_relief_cost, 1),
            "real_tax_burden": round(st.last_real_tax_burden, 2),
            "outcome": st.outcome,
            "regions": agg,
        }


# ---------------------------------------------------------------------------
# Preset Strategies & Monte Carlo Validation Utilities
# ---------------------------------------------------------------------------
def run_preset(preset: str, seed: int = 1627) -> SimulationState:
    """Run one full campaign under a named preset strategy."""
    if preset == "historical":
        # 崇祯历史路线：不断加派三饷、海禁偏严、重军轻赈、不动勋贵
        sim = MingSilverSimulator(seed=seed, policy=PolicyLevers(0.58, 0.68, 0.14, 0.20))
        while not sim.state.ended:
            if sim.state.turn == 10:
                sim.policy.tax_rate = 0.72
            elif sim.state.turn == 20:
                sim.policy.tax_rate = 0.88
            sim.step()
        return sim.state

    if preset == "extreme_tax":
        # 狂加三饷死局：试图通过强行加税填补赤字（演示拉弗通缩死亡螺旋）
        sim = MingSilverSimulator(seed=seed, policy=PolicyLevers(0.95, 0.72, 0.05, 0.10))
        while not sim.state.ended:
            sim.step()
        return sim.state

    if preset == "pacifist":
        # 盲目减税裁军：不保辽东防线
        sim = MingSilverSimulator(seed=seed, policy=PolicyLevers(0.12, 0.30, 0.45, 0.35))
        while not sim.state.ended:
            sim.step()
        return sim.state

    if preset == "reform":
        # 开海均税破局：适度税率 + 开海稳银 + 灾年赈济 + 关键节点施行硬核改革
        sim = MingSilverSimulator(seed=seed, policy=PolicyLevers(0.32, 0.70, 0.38, 0.78))
        while not sim.state.ended:
            t = sim.state.turn
            if t == 2:
                sim.apply_decree("anticorruption")
            elif t == 6:
                sim.apply_decree("gentry_tax")
            elif t == 14:
                sim.apply_decree("anticorruption")
            elif t == 22:
                sim.apply_decree("paper_silver")
            elif t == 25 and sim.state.treasury < 180:
                sim.apply_decree("noble_levy")
            elif t == 30 and sim.state.paper_silver_turns == 0:
                sim.apply_decree("paper_silver")
            if 23 <= t <= 28:
                sim.policy.relief_budget = 0.52
            else:
                sim.policy.relief_budget = 0.34
            sim.step()
        return sim.state

    raise ValueError(f"Unknown preset: {preset}")


def monte_carlo_eval(preset: str, runs: int = 100, base_seed: int = 1627) -> Dict:
    """Run Monte Carlo stress test across multiple random seeds."""
    outcomes: Dict[str, int] = {}
    survival_turns: List[int] = []
    cum_revs: List[float] = []
    for i in range(runs):
        st = run_preset(preset, seed=base_seed + i * 37)
        outcomes[st.outcome] = outcomes.get(st.outcome, 0) + 1
        survival_turns.append(st.turn)
        cum_revs.append(st.cumulative_tax_revenue)
    victory_rate = outcomes.get("victory", 0) / runs
    return {
        "preset": preset,
        "runs": runs,
        "victory_rate": round(victory_rate, 3),
        "avg_survival_turns": round(sum(survival_turns) / runs, 2),
        "avg_cum_revenue": round(sum(cum_revs) / runs, 1),
        "outcomes": outcomes,
    }


def phase_diagram(tax_steps: int = 7, maritime_steps: int = 7, runs_per_cell: int = 15) -> List[List[float]]:
    """Compute survival rate heatmap over (tax_rate x maritime_openness) phase space."""
    grid: List[List[float]] = []
    for ti in range(tax_steps):
        tax = ti / (tax_steps - 1)
        row: List[float] = []
        for mi in range(maritime_steps):
            maritime = mi / (maritime_steps - 1)
            wins = 0
            for r in range(runs_per_cell):
                sim = MingSilverSimulator(
                    seed=2000 + ti * 100 + mi * 10 + r,
                    policy=PolicyLevers(tax_rate=tax, military_ratio=0.64, relief_budget=0.32, maritime_openness=maritime),
                )
                while not sim.state.ended:
                    if sim.state.turn == 6 and tax <= 0.55:
                        sim.apply_decree("gentry_tax")
                    if sim.state.turn == 22:
                        sim.apply_decree("paper_silver")
                    sim.step()
                if sim.state.outcome == "victory":
                    wins += 1
            row.append(round(wins / runs_per_cell, 2))
        grid.append(row)
    return grid


if __name__ == "__main__":
    print("=== PHSL P008: 明末白银危局与通缩螺旋 (Monte Carlo Validation) ===")
    for name in ("historical", "extreme_tax", "pacifist", "reform"):
        res = monte_carlo_eval(name, runs=100)
        print(
            f"[{name:11s}] 1644生存率: {res['victory_rate']*100:5.1f}% | "
            f"平均存活回合: {res['avg_survival_turns']:5.1f}/34 | "
            f"累计财税实收: {res['avg_cum_revenue']:7.1f}万两 | 结局分布: {res['outcomes']}"
        )
