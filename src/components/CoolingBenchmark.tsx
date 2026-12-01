import React, { useMemo, useState } from 'react';
import {
  BenchmarkResult,
  Point2D,
  SAParams,
  runCoolingBenchmark,
} from '../algorithm/simulatedAnnealing';

interface CoolingBenchmarkProps {
  points: Point2D[];
  baseParams: SAParams;
  initialOrder: number[];
}

export const CoolingBenchmark: React.FC<CoolingBenchmarkProps> = ({
  points,
  baseParams,
  initialOrder,
}) => {
  const [alphasInput, setAlphasInput] = useState('0.80, 0.88, 0.93, 0.96, 0.985, 0.995');
  const [runsPerAlpha, setRunsPerAlpha] = useState(5);
  const [results, setResults] = useState<BenchmarkResult[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRunBenchmark = () => {
    setErrorMsg(null);
    if (points.length < 3) {
      setErrorMsg('Для порівняння потрібно щонайменше 3 точки на площині.');
      return;
    }

    const parsedAlphas = alphasInput
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim().replace(',', '.')))
      .filter((n) => Number.isFinite(n) && n > 0 && n < 1);

    if (parsedAlphas.length === 0) {
      setErrorMsg('Введіть коректні значення коефіцієнта α в межах (0, 1).');
      return;
    }

    const uniqueSorted = Array.from(new Set(parsedAlphas)).sort((a, b) => a - b);
    const clampedRuns = Math.max(1, Math.min(30, runsPerAlpha));
    const measured = runCoolingBenchmark(
      points,
      baseParams,
      uniqueSorted,
      clampedRuns,
      initialOrder
    );
    setResults(measured);
  };

  const chartStats = useMemo(() => {
    if (results.length === 0) return null;
    const minDist = Math.min(...results.map((r) => r.avgBestEnergy));
    const maxDist = Math.max(...results.map((r) => r.avgBestEnergy));
    const maxTime = Math.max(...results.map((r) => r.avgTimeMs), 0.01);

    const bestAccuracy = results.reduce((a, b) =>
      b.avgBestEnergy < a.avgBestEnergy ? b : a
    );
    const fastest = results.reduce((a, b) => (b.avgTimeMs < a.avgTimeMs ? b : a));

    // Normalized trade-off score: equal weight to normalized distance and normalized time
    const distSpan = maxDist - minDist || 1;
    const minTime = Math.min(...results.map((r) => r.avgTimeMs));
    const timeSpan = maxTime - minTime || 1;
    const balanced = results.reduce((best, cur) => {
      const scoreCur =
        (cur.avgBestEnergy - minDist) / distSpan + (cur.avgTimeMs - minTime) / timeSpan;
      const scoreBest =
        (best.avgBestEnergy - minDist) / distSpan + (best.avgTimeMs - minTime) / timeSpan;
      return scoreCur < scoreBest ? cur : best;
    });

    return { minDist, maxDist, maxTime, bestAccuracy, fastest, balanced };
  }, [results]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Оцінка часу виконання та точності при різних швидкостях охолодження
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Серія запусків на поточному наборі з {points.length} точок (T₀ = {baseParams.initialTemp}, T_min = {baseParams.minTemp}, кроків при T = {baseParams.iterationsPerTemp})
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunBenchmark}
            className="px-4 py-2 text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Провести серію експериментів
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label
              htmlFor="alphas-input"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Набір коефіцієнтів охолодження α (через кому або пробіл, від 0 до 1)
            </label>
            <input
              id="alphas-input"
              type="text"
              value={alphasInput}
              onChange={(e) => setAlphasInput(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600"
              placeholder="0.80, 0.90, 0.95, 0.98, 0.99"
            />
          </div>

          <div>
            <label
              htmlFor="runs-input"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Повторів для кожного α: {runsPerAlpha}
            </label>
            <input
              id="runs-input"
              type="range"
              min={1}
              max={20}
              value={runsPerAlpha}
              onChange={(e) => setRunsPerAlpha(Number(e.target.value))}
              className="w-full accent-sky-600 mt-2"
            />
          </div>
        </div>

        {errorMsg && (
          <p className="mt-3 text-xs font-medium text-rose-600">{errorMsg}</p>
        )}
      </div>

      {results.length > 0 && chartStats && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Найвища точність</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                α = {chartStats.bestAccuracy.alpha}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 mt-1">
                Середня відстань: {chartStats.bestAccuracy.avgBestEnergy.toFixed(2)} · Час:{' '}
                {chartStats.bestAccuracy.avgTimeMs.toFixed(2)} мс
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Найшвидша збіжність</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                α = {chartStats.fastest.alpha}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 mt-1">
                Час: {chartStats.fastest.avgTimeMs.toFixed(2)} мс · Середня відстань:{' '}
                {chartStats.fastest.avgBestEnergy.toFixed(2)}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Оптимальний баланс (точність / час)</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-sky-700 mt-1">
                α = {chartStats.balanced.alpha}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 mt-1">
                Відстань: {chartStats.balanced.avgBestEnergy.toFixed(2)} · Час:{' '}
                {chartStats.balanced.avgTimeMs.toFixed(2)} мс
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Comparison Table */}
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h3 className="text-base font-semibold text-slate-900 mb-3">
                Таблиця вимірювань для різних режимів охолодження
              </h3>
              <div className="border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead className="bg-slate-100 border-b border-slate-200 text-slate-700">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">α</th>
                      <th className="py-2.5 px-3 font-semibold">Сер. ітер.</th>
                      <th className="py-2.5 px-3 font-semibold">Сер. відстань</th>
                      <th className="py-2.5 px-3 font-semibold">Мін. відстань</th>
                      <th className="py-2.5 px-3 font-semibold">Покращення</th>
                      <th className="py-2.5 px-3 font-semibold">Сер. час (мс)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {results.map((r) => {
                      const isBalanced = r.alpha === chartStats.balanced.alpha;
                      return (
                        <tr
                          key={r.alpha}
                          className={isBalanced ? 'bg-sky-50/70' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {r.alpha}
                          </td>
                          <td className="py-2 px-3 text-slate-700">{r.avgIterations}</td>
                          <td className="py-2 px-3 text-slate-900 font-medium">
                            {r.avgBestEnergy.toFixed(2)}
                          </td>
                          <td className="py-2 px-3 text-emerald-700">
                            {r.minBestEnergy.toFixed(2)}
                          </td>
                          <td className="py-2 px-3 text-slate-700">
                            {r.improvementPercent.toFixed(1)}%
                          </td>
                          <td className="py-2 px-3 text-slate-900">
                            {r.avgTimeMs.toFixed(3)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Dual Visual Bar Comparison */}
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h3 className="text-base font-semibold text-slate-900 mb-1">
                Співвідношення точності та часу виконання
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Менша відстань означає вищу точність; довший стовпчик часу показує вищі витрати
              </p>

              <div className="space-y-3">
                {results.map((r) => {
                  const distRatio =
                    chartStats.maxDist > 0
                      ? (r.avgBestEnergy / chartStats.maxDist) * 100
                      : 0;
                  const timeRatio =
                    chartStats.maxTime > 0
                      ? (r.avgTimeMs / chartStats.maxTime) * 100
                      : 0;

                  return (
                    <div key={r.alpha} className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                        <span className="font-semibold text-slate-800">
                          α = {r.alpha}
                        </span>
                        <span className="text-slate-600">
                          E = {r.avgBestEnergy.toFixed(2)} · {r.avgTimeMs.toFixed(2)} мс
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="h-2.5 bg-slate-100 rounded overflow-hidden">
                          <div
                            className="h-full bg-sky-600 rounded"
                            style={{ width: `${Math.max(4, distRatio)}%` }}
                            title={`Середня відстань: ${r.avgBestEnergy.toFixed(2)}`}
                          />
                        </div>
                        <div className="h-2.5 bg-slate-100 rounded overflow-hidden">
                          <div
                            className="h-full bg-amber-500 rounded"
                            style={{ width: `${Math.max(4, timeRatio)}%` }}
                            title={`Середній час: ${r.avgTimeMs.toFixed(3)} мс`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center gap-5 mt-4 text-xs text-slate-600">
                <div className="flex items-center gap-1.5">
                  <span className="inline-block w-3 h-2 bg-sky-600 rounded-sm" />
                  <span>Середня сумарна відстань</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-block w-3 h-2 bg-amber-500 rounded-sm" />
                  <span>Час виконання (мс)</span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
