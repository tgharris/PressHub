import {
  CostBracket,
  CurveConfig,
  FeeConfig,
  PricingModelMode,
  RoundingMode,
  calculatePriceDetails,
  formatCurrency,
  formatPercent,
} from '../utils/pricing';

interface PricingGuideSectionProps {
  curve: CurveConfig;
  brackets: CostBracket[];
  mode: PricingModelMode;
  rounding: RoundingMode;
  feeConfig: FeeConfig;
}

export function PricingGuideSection({
  curve,
  brackets,
  mode,
  rounding,
  feeConfig,
}: PricingGuideSectionProps) {
  const sampleLow = calculatePriceDetails(curve.minCost, curve, brackets, mode, rounding, feeConfig);
  const midCost = Math.round(Math.sqrt(curve.minCost * curve.maxCost) * 100) / 100;
  const sampleMid = calculatePriceDetails(midCost, curve, brackets, mode, rounding, feeConfig);
  const sampleHigh = calculatePriceDetails(curve.maxCost, curve, brackets, mode, rounding, feeConfig);

  return (
    <section
      id="formula-guide"
      className="rounded-xl border border-slate-200 bg-white p-6"
      aria-labelledby="guide-heading"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h2 id="guide-heading" className="font-display text-lg font-semibold text-slate-900">
            How Inverse Dynamic Markup Works
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            In print e-commerce, low-cost items like proof cards or sticker packs carry the same setup,
            packaging, and support overhead as big orders. A flat markup underprices small items and
            overprices high-cost runs.
          </p>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            PressHub interpolates along a logarithmic cost scale between your{' '}
            <span className="font-medium text-slate-900">Low-Cost Floor</span> and{' '}
            <span className="font-medium text-slate-900">High-Cost Ceiling</span>, ensuring lower costs
            always earn higher markup percentages while higher costs taper smoothly to stay competitive.
          </p>

          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-xs text-slate-700">
            {mode === 'curve' ? (
              <div className="space-y-1">
                <div>t = ln(Cost / {formatCurrency(curve.minCost)}) / ln({formatCurrency(curve.maxCost)} / {formatCurrency(curve.minCost)})</div>
                <div>
                  Markup % = {curve.minMarkup}% + ({curve.maxMarkup}% − {curve.minMarkup}%) × (1 − t)
                  <sup>{curve.steepness.toFixed(2)}</sup>
                </div>
                <div>Price = Cost × (1 + Markup % / 100)</div>
              </div>
            ) : (
              <div className="space-y-1">
                <div>Mode: Stepped Cost Brackets</div>
                <div>Price = Cost × (1 + Bracket Markup % / 100)</div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Live Comparison Across Cost Tiers
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Calculated directly from your active {mode === 'curve' ? 'curve anchors' : 'bracket tiers'}.
          </p>

          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="px-4 py-2.5">Order Tier</th>
                  <th className="px-4 py-2.5 text-right">Cost</th>
                  <th className="px-4 py-2.5 text-right">Markup %</th>
                  <th className="px-4 py-2.5 text-right">Selling Price</th>
                  <th className="px-4 py-2.5 text-right">Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-3 font-medium text-slate-900">Low-Cost Run</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                    {formatCurrency(sampleLow.cost)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-blue-700">
                    {formatPercent(sampleLow.effectiveMarkupPct)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {formatCurrency(sampleLow.sellingPrice)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                    {formatCurrency(feeConfig.enabled ? sampleLow.netProfit : sampleLow.grossProfit)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-slate-900">Mid-Range Run</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                    {formatCurrency(sampleMid.cost)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-blue-700">
                    {formatPercent(sampleMid.effectiveMarkupPct)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {formatCurrency(sampleMid.sellingPrice)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                    {formatCurrency(feeConfig.enabled ? sampleMid.netProfit : sampleMid.grossProfit)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-medium text-slate-900">High-Cost Run</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                    {formatCurrency(sampleHigh.cost)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-blue-700">
                    {formatPercent(sampleHigh.effectiveMarkupPct)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {formatCurrency(sampleHigh.sellingPrice)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                    {formatCurrency(feeConfig.enabled ? sampleHigh.netProfit : sampleHigh.grossProfit)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
