import React, { useMemo } from 'react';
import { IterationRecord } from '../algorithm/simulatedAnnealing';

interface ConvergenceChartProps {
  history: IterationRecord[];
  initialEnergy: number;
  initialTemp: number;
}

export const ConvergenceChart: React.FC<ConvergenceChartProps> = ({
  history,
  initialEnergy,
  initialTemp,
}) => {
  const width = 720;
  const height = 240;
  const padLeft = 56;
  const padRight = 56;
  const padTop = 20;
  const padBottom = 34;

  const sampled = useMemo(() => {
    if (history.length <= 240) return history;
    const step = history.length / 240;
    const out: IterationRecord[] = [];
    for (let i = 0; i < 240; i++) {
      out.push(history[Math.floor(i * step)]);
    }
    out.push(history[history.length - 1]);
    return out;
  }, [history]);

  const metrics = useMemo(() => {
    if (sampled.length === 0) {
      return {
        minE: 0,
        maxE: Math.max(10, initialEnergy),
        maxIter: 1,
        maxT: Math.max(1, initialTemp),
      };
    }
    let minE = sampled[0].bestEnergy;
    let maxE = Math.max(initialEnergy, sampled[0].currentEnergy);
    for (const r of sampled) {
      if (r.bestEnergy < minE) minE = r.bestEnergy;
      if (r.currentEnergy > maxE) maxE = r.currentEnergy;
    }
    const spanE = maxE - minE || 1;
    const paddedMinE = Math.max(0, minE - spanE * 0.08);
    const paddedMaxE = maxE + spanE * 0.08;
    const maxIter = Math.max(1, sampled[sampled.length - 1].iteration);
    const maxT = Math.max(initialTemp, sampled[0].temperature, 1e-6);

    return {
      minE: paddedMinE,
      maxE: paddedMaxE,
      maxIter,
      maxT,
    };
  }, [sampled, initialEnergy, initialTemp]);

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const toX = (iter: number) =>
    padLeft + (iter / (metrics.maxIter || 1)) * plotW;

  const toYE = (energy: number) => {
    const span = metrics.maxE - metrics.minE || 1;
    return padTop + plotH - ((energy - metrics.minE) / span) * plotH;
  };

  const toYT = (temp: number) =>
    padTop + plotH - (Math.min(temp, metrics.maxT) / (metrics.maxT || 1)) * plotH;

  const currentLine = useMemo(
    () =>
      sampled
        .map((r) => `${toX(r.iteration).toFixed(1)},${toYE(r.currentEnergy).toFixed(1)}`)
        .join(' '),
    [sampled, metrics]
  );

  const bestLine = useMemo(
    () =>
      sampled
        .map((r) => `${toX(r.iteration).toFixed(1)},${toYE(r.bestEnergy).toFixed(1)}`)
        .join(' '),
    [sampled, metrics]
  );

  const tempLine = useMemo(
    () =>
      sampled
        .map((r) => `${toX(r.iteration).toFixed(1)},${toYT(r.temperature).toFixed(1)}`)
        .join(' '),
    [sampled, metrics]
  );

  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Динаміка зменшення температури та сумарної відстані
          </h3>
          <p className="text-xs text-slate-500">
            Залежність цільової функції енергії (відстані) та температури T від номера ітерації
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-4 h-0.5 bg-amber-500" />
            <span>Поточна E</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-4 h-0.5 bg-sky-600" />
            <span>Найкраща E*</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-block w-4 h-0.5 border-t-2 border-dashed border-rose-500" />
            <span>Температура T</span>
          </div>
        </div>
      </div>

      <div className="border border-slate-200 rounded-lg bg-slate-50/50 overflow-hidden">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label="Графік збіжності алгоритму імітації відпалу"
        >
          {yTicks.map((ratio, idx) => {
            const y = padTop + plotH * (1 - ratio);
            const eVal = metrics.minE + (metrics.maxE - metrics.minE) * ratio;
            const tVal = metrics.maxT * ratio;
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {eVal.toFixed(1)}
                </text>
                <text
                  x={width - padRight + 8}
                  y={y + 3}
                  textAnchor="start"
                  className="fill-rose-600 text-[10px] font-mono tabular-nums"
                >
                  {tVal >= 10 ? tVal.toFixed(0) : tVal.toFixed(2)}
                </text>
              </g>
            );
          })}

          {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
            const iterVal = Math.round(metrics.maxIter * ratio);
            const x = padLeft + plotW * ratio;
            return (
              <text
                key={idx}
                x={x}
                y={height - 12}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {iterVal}
              </text>
            );
          })}

          <rect
            x={padLeft}
            y={padTop}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="#cbd5e1"
            strokeWidth={1}
          />

          <text
            x={12}
            y={padTop + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 12 ${padTop + plotH / 2})`}
            className="fill-slate-500 text-[10px] font-medium"
          >
            Відстань E
          </text>
          <text
            x={width - 10}
            y={padTop + plotH / 2}
            textAnchor="middle"
            transform={`rotate(90 ${width - 10} ${padTop + plotH / 2})`}
            className="fill-rose-600 text-[10px] font-medium"
          >
            Температура T
          </text>

          {sampled.length > 0 ? (
            <>
              <polyline
                points={currentLine}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={1.3}
                strokeOpacity={0.75}
              />
              <polyline
                points={tempLine}
                fill="none"
                stroke="#f43f5e"
                strokeWidth={1.6}
                strokeDasharray="4 3"
              />
              <polyline
                points={bestLine}
                fill="none"
                stroke="#0284c7"
                strokeWidth={2.2}
              />
            </>
          ) : (
            <text
              x={width / 2}
              y={height / 2}
              textAnchor="middle"
              className="fill-slate-400 text-xs"
            >
              Запустіть симуляцію для побудови графіка збіжності
            </text>
          )}
        </svg>
      </div>
    </div>
  );
};
