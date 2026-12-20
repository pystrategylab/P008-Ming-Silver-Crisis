"""
Unit & Behavioral Calibration Tests for PHSL P008: 明末白银危局与通缩螺旋.
Verifies:
1. Determinism (same seed -> bit-identical trajectory)
2. Conservation (peasant + rebel + ruined == 1.0 in every county)
3. Historical reproduction (historical route collapses with high probability before/around 1644)
4. Deflation Laffer Trap (extreme tax hikes collapse earlier than historical / reform)
5. Strategic Counterfactual Viability (balanced maritime + fiscal + reform route can survive 1644)
6. Frontier Neglect Failure (pacifist underfunding triggers Liaodong collapse)
"""

import unittest
from p008_ming_silver_crisis import (
    MingSilverSimulator,
    PolicyLevers,
    monte_carlo_eval,
    run_preset,
)


class TestMingSilverCrisis(unittest.TestCase):
    def test_determinism(self) -> None:
        s1 = run_preset("historical", seed=1627)
        s2 = run_preset("historical", seed=1627)
        self.assertEqual(s1.turn, s2.turn)
        self.assertEqual(s1.outcome, s2.outcome)
        self.assertAlmostEqual(s1.treasury, s2.treasury, places=6)
        self.assertEqual(len(s1.history), len(s2.history))

    def test_county_population_conservation(self) -> None:
        sim = MingSilverSimulator(seed=42)
        for _ in range(15):
            sim.step()
            for c in sim.state.counties:
                total = c.peasant + c.rebel + c.ruined
                self.assertAlmostEqual(total, 1.0, places=6)
            if sim.state.ended:
                break

    def test_historical_vs_extreme_tax_vs_reform(self) -> None:
        mc_hist = monte_carlo_eval("historical", runs=40)
        mc_extreme = monte_carlo_eval("extreme_tax", runs=40)
        mc_pacifist = monte_carlo_eval("pacifist", runs=40)
        mc_reform = monte_carlo_eval("reform", runs=40)

        # Historical route should mostly fail before/near 1644
        self.assertLess(mc_hist["victory_rate"], 0.35, f"Historical route too easy: {mc_hist}")
        # Extreme tax hike should collapse faster than historical (Laffer deflation spiral)
        self.assertLess(
            mc_extreme["avg_survival_turns"],
            mc_hist["avg_survival_turns"],
            f"Extreme tax did not trigger faster collapse: extreme={mc_extreme}, hist={mc_hist}",
        )
        # Pacifist route should fail on frontier defense
        self.assertLess(mc_pacifist["victory_rate"], 0.15, f"Pacifist route too easy: {mc_pacifist}")
        # Reform route should meaningfully outperform historical
        self.assertGreater(
            mc_reform["victory_rate"],
            mc_hist["victory_rate"] + 0.35,
            f"Reform route did not significantly improve survival: reform={mc_reform}, hist={mc_hist}",
        )

    def test_decrees_and_limits(self) -> None:
        sim = MingSilverSimulator(seed=1627)
        ok, _ = sim.apply_decree("gentry_tax")
        self.assertTrue(ok)
        ok2, _ = sim.apply_decree("gentry_tax")
        self.assertFalse(ok2)

        ok3, _ = sim.apply_decree("noble_levy")
        ok4, _ = sim.apply_decree("noble_levy")
        ok5, _ = sim.apply_decree("noble_levy")
        self.assertTrue(ok3 and ok4 and not ok5)


if __name__ == "__main__":
    unittest.main()
