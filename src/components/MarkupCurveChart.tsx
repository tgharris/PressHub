import React, { useMemo, useRef, useState } from 'react';
import {
  CostBracket,
  CurveConfig,
  FeeConfig,
  PricingModelMode,
  RoundingMode,
  calculateDynamicMarkup,
  calculatePriceDetails,
  formatCurrency,
  formatPercent,
} from '../utils/pricing';

interface MarkupCurveChartProps {
  currentCost: number;
  curve: CurveConfig;
  brackets: CostBracket[];
  mode: PricingModelMode;
  rounding: RoundingMode;
  feeConfig: FeeConfig;
  onSelectCost: (cost: number) => void;
}

type ChartMetricView = 'markup' | 'price';

export function MarkupCurveChart({
  currentCost,
  curve,
  brackets,
  mode,
  rounding,
  feeConfig,
  onSelectCost,
}: MarkupCurveChartProps) {
  const [metricView, setMetricView] = useState<ChartMetricView>('markup');
  const [hoverXRatio, setHoverXRatio] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const width = 760;
  const height = 320;
  const pad = { top: 24, right: 28, bottom: 44, left: 62 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  // Domain bounds for cost X-axis: ensure both currentCost and curve.maxCost fit cleanly
  const domainMinCost = 0.5;
  const domainMaxCost = useMemo(() => {
    const bracketMax = brackets.reduce((acc, b) => (b.upToCost && b.upToCost > acc ? b.upToCost : acc), 0);
    const refMax = Math.max(curve.maxCost * 1.2, bracketMax * 1.25, currentCost * 1.15, 300);
    // Round up to clean number
    if (refMax <= 300) return 300;
    if (refMax <= 500) return 500;
    if (refMax <= 1000) return 1000;
    return Math.ceil(refMax / 250) * 250;
  }, [curve.maxCost, brackets, currentCost]);

  // Sample 140 points across the domain
  const samples = useMemo(() => {
    const count = 140;
    const pts: Array<{ cost: number; markup: number; price: number }> = [];
    for (let i = 0; i <= count; i++) {
      const ratio = i / count;
      const cost = domainMinCost + ratio * (domainMaxCost - domainMinCost);
      const markup = calculateDynamicMarkup(cost, curve, brackets, mode);
      const price = cost * (1 + markup / 100);
      pts.push({ cost, markup, price });
    }
    return pts;
  }, [domainMaxCost, curve, brackets, mode]);

  const yMax = useMemo(() => {
    if (metricView === 'markup') {
      const peak = Math.max(...samples.map((s) => s.markup), 100);
      return Math.ceil((peak * 1.12) / 50) * 50;
    }
    const peakPrice = Math.max(...samples.map((s) => s.price), 100);
    return Math.ceil((peakPrice * 1.1) / 100) * 100;
  }, [samples, metricView]);

  const toX = (cost: number) => {
    const clamped = Math.max(domainMinCost, Math.min(domainMaxCost, cost));
    const ratio = (clamped - domainMinCost) / (domainMaxCost - domainMinCost);
    return pad.left + ratio * plotW;
  };

  const toY = (val: number) => {
    const clamped = Math.max(0, Math.min(yMax, val));
    return pad.top + plotH - (clamped / yMax) * plotH;
  };

  const pathData = useMemo(() => {
    return samples
      .map((pt, idx) => {
        const x = toX(pt.cost);
        const y = toY(metricView === 'markup' ? pt.markup : pt.price);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
      })
      .join(' ');
  }, [samples, metricView, domainMaxCost, yMax]);

  const areaData = useMemo(() => {
    if (samples.length === 0) return '';
    const lastX = toX(samples[samples.length - 1].cost);
    const firstX = toX(samples[0].cost);
    const baseY = pad.top + plotH;
    return `${pathData} L ${lastX.toFixed(2)} ${baseY.toFixed(2)} L ${firstX.toFixed(2)} ${baseY.toFixed(2)} Z`;
  }, [pathData, samples, domainMaxCost]);

  const currentDetails = useMemo(
    () => calculatePriceDetails(currentCost, curve, brackets, mode, rounding, feeConfig),
    [currentCost, curve, brackets, mode, rounding, feeConfig]
  );

  const activePointX = toX(currentCost);
  const activePointY = toY(
    metricView === 'markup' ? currentDetails.rawMarkupPct : currentDetails.rawSellingPrice
  );

  const inspectedCost =
    hoverXRatio !== null ? domainMinCost + hoverXRatio * (domainMaxCost - domainMinCost) : null;
  const inspectedDetails = useMemo(() => {
    if (inspectedCost === null) return null;
    return calculatePriceDetails(inspectedCost, curve, brackets, mode, rounding, feeConfig);
  }, [inspectedCost, curve, brackets, mode, rounding, feeConfig]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * width;
    const ratio = (svgX - pad.left) / plotW;
    if (ratio >= 0 && ratio <= 1) {
      setHoverXRatio(ratio);
    } else {
      setHoverXRatio(null);
    }
  };

  const handleChartClick = () => {
    if (inspectedCost !== null) {
      onSelectCost(Math.round(inspectedCost * 100) / 100);
    }
  };

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * yMax));
  const xTicks = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) =>
    Math.round(domainMinCost + t * (domainMaxCost - domainMinCost))
  );

  const displayPoint = inspectedDetails ?? currentDetails;
  const isInspecting = inspectedDetails !== null;

  return (
    <section
      id="markup-curve"
      className="rounded-xl border border-slate-200 bg-white p-6"
      aria-labelledby="curve-heading"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
        <div>
          <h2 id="curve-heading" className="font-display text-lg font-semibold text-slate-900">
            Dynamic Markup Curve
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Hover to inspect any production cost point, or click the chart to set the active cost.
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMetricView('markup')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              metricView === 'markup'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Markup % Curve
          </button>
          <button
            type="button"
            onClick={() => setMetricView('price')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              metricView === 'price'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Selling Price Curve
          </button>
        </div>
      </div>

      {/* Live readout bar above chart */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4 text-sm">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-slate-600">
          <span className="font-medium text-slate-900">
            {isInspecting ? 'Inspected Point' : 'Active Calculator Cost'}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            /
          </span>
          <span>
            Cost:{' '}
            <strong className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(displayPoint.cost)}
            </strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Dynamic Markup:{' '}
            <strong className="font-mono font-semibold text-blue-700 tabular-nums">
              {formatPercent(displayPoint.rawMarkupPct)}
            </strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Selling Price:{' '}
            <strong className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(displayPoint.sellingPrice)}
            </strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Gross Profit:{' '}
            <strong className="font-mono font-semibold text-emerald-700 tabular-nums">
              {formatCurrency(displayPoint.grossProfit)}
            </strong>
          </span>
        </div>
      </div>

      {/* SVG Chart */}
      <div className="mt-4 w-full overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none cursor-crosshair"
          role="img"
          aria-label="Chart showing how dynamic markup percentage decreases as production cost increases"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverXRatio(null)}
          onClick={handleChartClick}
        >
          <defs>
            <linearGradient id="pressScaleArea" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y Labels */}
          {yTicks.map((tick) => {
            const y = toY(tick);
            return (
              <g key={`y-${tick}`}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={width - pad.right}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={pad.left - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[11px] tabular-nums"
                >
                  {metricView === 'markup' ? `${tick}%` : `$${tick}`}
                </text>
              </g>
            );
          })}

          {/* Vertical Gridlines & X Labels */}
          {xTicks.map((tick, i) => {
            const x = toX(i === 0 ? domainMinCost : tick);
            return (
              <g key={`x-${tick}-${i}`}>
                <line
                  x1={x}
                  y1={pad.top}
                  x2={x}
                  y2={pad.top + plotH}
                  stroke="#f1f5f9"
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={height - 14}
                  textAnchor="middle"
                  className="fill-slate-500 font-mono text-[11px] tabular-nums"
                >
                  ${i === 0 ? '1' : tick}
                </text>
              </g>
            );
          })}

          {/* Axis Labels */}
          <text
            x={pad.left + plotW / 2}
            y={height - 2}
            textAnchor="middle"
            className="fill-slate-400 text-[10px] font-medium"
          >
            Production Cost ($)
          </text>

          {/* Anchor Guides in Curve Mode */}
          {mode === 'curve' && (
            <>
              <line
                x1={toX(curve.minCost)}
                y1={pad.top}
                x2={toX(curve.minCost)}
                y2={pad.top + plotH}
                stroke="#94a3b8"
                strokeWidth="1"
                strokeDasharray="2 4"
              />
              {curve.maxCost <= domainMaxCost && (
                <line
                  x1={toX(curve.maxCost)}
                  y1={pad.top}
                  x2={toX(curve.maxCost)}
                  y2={pad.top + plotH}
                  stroke="#94a3b8"
                  strokeWidth="1"
                  strokeDasharray="2 4"
                />
              )}
            </>
          )}

          {/* Area and Main Curve */}
          <path d={areaData} fill="url(#pressScaleArea)" />
          <path
            d={pathData}
            fill="none"
            stroke="#1d4ed8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Hover Scrub Line & Marker */}
          {inspectedDetails !== null && (
            <g>
              <line
                x1={toX(inspectedDetails.cost)}
                y1={pad.top}
                x2={toX(inspectedDetails.cost)}
                y2={pad.top + plotH}
                stroke="#64748b"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={toX(inspectedDetails.cost)}
                cy={toY(
                  metricView === 'markup'
                    ? inspectedDetails.rawMarkupPct
                    : inspectedDetails.rawSellingPrice
                )}
                r="5"
                fill="#ffffff"
                stroke="#475569"
                strokeWidth="2"
              />
            </g>
          )}

          {/* Active Calculator Cost Marker */}
          <g>
            <line
              x1={activePointX}
              y1={activePointY}
              x2={activePointX}
              y2={pad.top + plotH}
              stroke="#1d4ed8"
              strokeOpacity="0.35"
              strokeWidth="1.5"
            />
            <circle
              cx={activePointX}
              cy={activePointY}
              r="7"
              fill="#1d4ed8"
              fillOpacity="0.18"
            />
            <circle
              cx={activePointX}
              cy={activePointY}
              r="4.5"
              fill="#1d4ed8"
              stroke="#ffffff"
              strokeWidth="2"
            />
          </g>
        </svg>
      </div>
    </section>
  );
}
