import React, { useMemo, useRef, useState } from 'react';
import { Point2D } from '../algorithm/simulatedAnnealing';

export type PlaneViewMode = 'compare' | 'current' | 'initial' | 'best';

interface PlaneCanvasProps {
  points: Point2D[];
  initialOrder: number[];
  currentOrder: number[];
  bestOrder: number[];
  closedLoop: boolean;
  viewMode: PlaneViewMode;
  onViewModeChange: (mode: PlaneViewMode) => void;
  showCoordinates: boolean;
  onToggleCoordinates: () => void;
  onAddPointAt: (x: number, y: number) => void;
  disabledAdd?: boolean;
}

export const PlaneCanvas: React.FC<PlaneCanvasProps> = ({
  points,
  initialOrder,
  currentOrder,
  bestOrder,
  closedLoop,
  viewMode,
  onViewModeChange,
  showCoordinates,
  onToggleCoordinates,
  onAddPointAt,
  disabledAdd = false,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const width = 720;
  const height = 460;
  const padding = 44;

  const bounds = useMemo(() => {
    if (points.length === 0) {
      return { minX: 0, maxX: 100, minY: 0, maxY: 100 };
    }
    let minX = Math.min(...points.map((p) => p.x));
    let maxX = Math.max(...points.map((p) => p.x));
    let minY = Math.min(...points.map((p) => p.y));
    let maxY = Math.max(...points.map((p) => p.y));

    if (maxX - minX < 10) {
      minX -= 10;
      maxX += 10;
    }
    if (maxY - minY < 10) {
      minY -= 10;
      maxY += 10;
    }
    const padX = (maxX - minX) * 0.1;
    const padY = (maxY - minY) * 0.1;
    return {
      minX: Math.floor(minX - padX),
      maxX: Math.ceil(maxX + padX),
      minY: Math.floor(minY - padY),
      maxY: Math.ceil(maxY + padY),
    };
  }, [points]);

  const toSvgX = (x: number) => {
    const span = bounds.maxX - bounds.minX || 1;
    return padding + ((x - bounds.minX) / span) * (width - 2 * padding);
  };

  const toSvgY = (y: number) => {
    const span = bounds.maxY - bounds.minY || 1;
    return height - padding - ((y - bounds.minY) / span) * (height - 2 * padding);
  };

  const buildPolylinePoints = (order: number[]) => {
    if (order.length < 2) return '';
    const coords = order
      .map((idx) => points[idx])
      .filter(Boolean)
      .map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.y).toFixed(1)}`);
    if (closedLoop && order.length > 2 && points[order[0]]) {
      const first = points[order[0]];
      coords.push(`${toSvgX(first.x).toFixed(1)},${toSvgY(first.y).toFixed(1)}`);
    }
    return coords.join(' ');
  };

  const gridTicks = useMemo(() => {
    const count = 5;
    const xTicks: number[] = [];
    const yTicks: number[] = [];
    for (let i = 0; i <= count; i++) {
      xTicks.push(bounds.minX + ((bounds.maxX - bounds.minX) * i) / count);
      yTicks.push(bounds.minY + ((bounds.maxY - bounds.minY) * i) / count);
    }
    return { xTicks, yTicks };
  }, [bounds]);

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (disabledAdd || !svgRef.current) return;
    if ((e.target as HTMLElement).closest('[data-point-node]')) return;

    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    const svgX = (e.clientX - rect.left) * scaleX;
    const svgY = (e.clientY - rect.top) * scaleY;

    if (
      svgX < padding ||
      svgX > width - padding ||
      svgY < padding ||
      svgY > height - padding
    ) {
      return;
    }

    const dataX =
      bounds.minX + ((svgX - padding) / (width - 2 * padding)) * (bounds.maxX - bounds.minX);
    const dataY =
      bounds.minY +
      ((height - padding - svgY) / (height - 2 * padding)) * (bounds.maxY - bounds.minY);

    onAddPointAt(Math.round(dataX * 10) / 10, Math.round(dataY * 10) / 10);
  };

  const activeOrderForLabels =
    viewMode === 'initial'
      ? initialOrder
      : viewMode === 'current'
        ? currentOrder
        : bestOrder;

  const orderRankByPointIdx = useMemo(() => {
    const map = new Map<number, number>();
    activeOrderForLabels.forEach((ptIdx, seqIdx) => {
      map.set(ptIdx, seqIdx + 1);
    });
    return map;
  }, [activeOrderForLabels]);

  const showInitialPath = viewMode === 'compare' || viewMode === 'initial';
  const showBestPath = viewMode === 'compare' || viewMode === 'best';
  const showCurrentPath = viewMode === 'current';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Координатна площина розташування об’єктів
          </h2>
          <p className="text-xs text-slate-500">
            Натисніть на вільне поле координат, щоб додати нову точку
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'compare', label: 'Порівняння' },
                { id: 'best', label: 'Фінальний' },
                { id: 'current', label: 'Поточний' },
                { id: 'initial', label: 'Початковий' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onViewModeChange(item.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleCoordinates}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              showCoordinates
                ? 'bg-sky-50 border-sky-200 text-sky-800'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {showCoordinates ? 'Сховати (x, y)' : 'Показати (x, y)'}
          </button>
        </div>
      </div>

      <div className="border border-slate-200 rounded-lg bg-slate-50/60 overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          onClick={handleSvgClick}
          className={`w-full h-auto block select-none ${
            disabledAdd ? 'cursor-default' : 'cursor-crosshair'
          }`}
          role="img"
          aria-label="Координатна площина з точками та маршрутом обходу"
        >
          {/* Coordinate Grid */}
          {gridTicks.xTicks.map((val, idx) => {
            const x = toSvgX(val);
            return (
              <g key={`x-${idx}`}>
                <line
                  x1={x}
                  y1={padding}
                  x2={x}
                  y2={height - padding}
                  stroke="#e2e8f0"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={height - padding + 16}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {val.toFixed(0)}
                </text>
              </g>
            );
          })}

          {gridTicks.yTicks.map((val, idx) => {
            const y = toSvgY(val);
            return (
              <g key={`y-${idx}`}>
                <line
                  x1={padding}
                  y1={y}
                  x2={width - padding}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeWidth={1}
                />
                <text
                  x={padding - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px] font-mono tabular-nums"
                >
                  {val.toFixed(0)}
                </text>
              </g>
            );
          })}

          {/* Axis Frame */}
          <rect
            x={padding}
            y={padding}
            width={width - 2 * padding}
            height={height - 2 * padding}
            fill="none"
            stroke="#cbd5e1"
            strokeWidth={1}
          />
          <text
            x={width / 2}
            y={height - 8}
            textAnchor="middle"
            className="fill-slate-500 text-[11px] font-medium"
          >
            X
          </text>
          <text
            x={14}
            y={height / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${height / 2})`}
            className="fill-slate-500 text-[11px] font-medium"
          >
            Y
          </text>

          {/* Initial route */}
          {showInitialPath && initialOrder.length >= 2 && (
            <polyline
              points={buildPolylinePoints(initialOrder)}
              fill="none"
              stroke={viewMode === 'initial' ? '#475569' : '#94a3b8'}
              strokeWidth={viewMode === 'initial' ? 2.2 : 1.6}
              strokeDasharray={viewMode === 'compare' ? '6 4' : undefined}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Current exploration route */}
          {showCurrentPath && currentOrder.length >= 2 && (
            <polyline
              points={buildPolylinePoints(currentOrder)}
              fill="none"
              stroke="#d97706"
              strokeWidth={2.2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Best optimized route */}
          {showBestPath && bestOrder.length >= 2 && (
            <polyline
              points={buildPolylinePoints(bestOrder)}
              fill="none"
              stroke="#0284c7"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Point nodes */}
          {points.map((pt, idx) => {
            const cx = toSvgX(pt.x);
            const cy = toSvgY(pt.y);
            const rank = orderRankByPointIdx.get(idx);
            const isStart = rank === 1;
            const isEnd = rank === points.length && !closedLoop;
            const isHovered = hoveredIdx === idx;

            let fill = '#0f172a';
            if (isStart) fill = '#059669';
            else if (isEnd) fill = '#0284c7';

            return (
              <g
                key={pt.id}
                data-point-node="true"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? 8 : 6}
                  fill={fill}
                  stroke="#ffffff"
                  strokeWidth={2}
                />
                <text
                  x={cx + 9}
                  y={cy - 7}
                  className="fill-slate-900 text-[11px] font-semibold font-mono"
                >
                  P{pt.id}
                  {rank ? ` [#${rank}]` : ''}
                </text>
                {(showCoordinates || isHovered) && (
                  <text
                    x={cx + 9}
                    y={cy + 8}
                    className="fill-slate-600 text-[10px] font-mono tabular-nums"
                  >
                    ({pt.x}, {pt.y})
                  </text>
                )}
              </g>
            );
          })}

          {points.length === 0 && (
            <text
              x={width / 2}
              y={height / 2}
              textAnchor="middle"
              className="fill-slate-400 text-sm"
            >
              Додайте точки або згенеруйте координати праворуч
            </text>
          )}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-3 text-xs text-slate-600">
        {showBestPath && (
          <div className="flex items-center gap-2">
            <span className="inline-block w-5 h-0.5 bg-sky-600" />
            <span>Найкращий знайдений шлях</span>
          </div>
        )}
        {showCurrentPath && (
          <div className="flex items-center gap-2">
            <span className="inline-block w-5 h-0.5 bg-amber-600" />
            <span>Поточний стан перестановки</span>
          </div>
        )}
        {showInitialPath && (
          <div className="flex items-center gap-2">
            <span
              className={`inline-block w-5 h-0.5 ${
                viewMode === 'compare'
                  ? 'border-t-2 border-dashed border-slate-400 bg-transparent'
                  : 'bg-slate-600'
              }`}
            />
            <span>Початковий порядок</span>
          </div>
        )}
        <div className="flex items-center gap-2">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-600" />
          <span>Початкова точка (#1)</span>
        </div>
        {!closedLoop && points.length > 1 && (
          <div className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-sky-600" />
            <span>Кінцева точка (#{points.length})</span>
          </div>
        )}
      </div>
    </div>
  );
};
