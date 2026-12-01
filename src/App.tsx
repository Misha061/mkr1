import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, StepForward, Zap, Plus, Trash2, Shuffle } from 'lucide-react';
import {
  CoolingSchedule,
  NeighborMethod,
  Point2D,
  SAParams,
  SAState,
  createInitialSAState,
  formatCoordinatesText,
  generateRandomPoints,
  parseCoordinatesText,
  runSimulatedAnnealingInstant,
  stepSA,
} from './algorithm/simulatedAnnealing';
import { PlaneCanvas, PlaneViewMode } from './components/PlaneCanvas';
import { ConvergenceChart } from './components/ConvergenceChart';
import { ConsoleLog } from './components/ConsoleLog';
import { CoolingBenchmark } from './components/CoolingBenchmark';

type ActiveSection = 'simulation' | 'benchmark';
type PlaybackSpeed = 'slow' | 'medium' | 'fast' | 'instant';

const DEFAULT_PARAMS: SAParams = {
  initialTemp: 500,
  minTemp: 0.05,
  alpha: 0.985,
  iterationsPerTemp: 5,
  maxIterations: 25000,
  closedLoop: false,
  neighborMethod: 'swap',
  coolingSchedule: 'exponential',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('simulation');

  // Initial 10 random points generated locally on load
  const [points, setPoints] = useState<Point2D[]>(() => generateRandomPoints(10, 5, 95));
  const [params, setParams] = useState<SAParams>(DEFAULT_PARAMS);
  const [saState, setSaState] = useState<SAState>(() =>
    createInitialSAState(points, DEFAULT_PARAMS)
  );

  // Playback & UI state
  const [isRunning, setIsRunning] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>('fast');
  const [planeViewMode, setPlaneViewMode] = useState<PlaneViewMode>('compare');
  const [showCoordinates, setShowCoordinates] = useState(true);

  // Coordinate input controls
  const [randomCount, setRandomCount] = useState(12);
  const [newX, setNewX] = useState('');
  const [newY, setNewY] = useState('');
  const [batchText, setBatchText] = useState(() => formatCoordinatesText(points));
  const [inputError, setInputError] = useState<string | null>(null);

  const animStartRef = useRef<number | null>(null);

  // Sync batch text whenever points change via buttons or canvas clicks
  const syncPoints = useCallback(
    (nextPoints: Point2D[], customParams?: SAParams) => {
      const normalized = nextPoints.map((p, idx) => ({
        id: idx + 1,
        x: p.x,
        y: p.y,
      }));
      setIsRunning(false);
      setPoints(normalized);
      setBatchText(formatCoordinatesText(normalized));
      setSaState(createInitialSAState(normalized, customParams ?? params));
    },
    [params]
  );

  // Re-initialize state if structural evaluation parameters change while idle
  const updateParams = (patch: Partial<SAParams>) => {
    const next = { ...params, ...patch };
    setParams(next);
    if (!isRunning && saState.iteration === 0) {
      setSaState(createInitialSAState(points, next));
    }
  };

  // Animation loop when running in slow / medium / fast mode
  useEffect(() => {
    if (!isRunning) return;

    if (saState.finished || points.length < 2) {
      setIsRunning(false);
      return;
    }

    if (animStartRef.current === null) {
      animStartRef.current = performance.now();
    }

    const intervalMs =
      playbackSpeed === 'slow' ? 140 : playbackSpeed === 'medium' ? 35 : 16;
    const stepsPerTick =
      playbackSpeed === 'slow' ? 1 : playbackSpeed === 'medium' ? 4 : 25;

    const timer = window.setInterval(() => {
      setSaState((prev) => {
        if (prev.finished) return prev;
        let next = prev;
        for (let s = 0; s < stepsPerTick; s++) {
          if (next.finished) break;
          next = stepSA(next, params, true);
        }
        const elapsed =
          animStartRef.current !== null ? performance.now() - animStartRef.current : 0;
        return { ...next, elapsedMs: prev.elapsedMs + elapsed };
      });
      animStartRef.current = performance.now();
    }, intervalMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [isRunning, playbackSpeed, params, points.length, saState.finished]);

  const handleRun = () => {
    if (points.length < 2) {
      setInputError('Додайте щонайменше 2 точки для запуску оптимізації.');
      return;
    }
    setInputError(null);

    if (playbackSpeed === 'instant') {
      setIsRunning(false);
      const baseOrder =
        saState.iteration === 0 ? saState.initialOrder : points.map((_, i) => i);
      const result = runSimulatedAnnealingInstant(points, params, baseOrder);
      setSaState(result);
      return;
    }

    if (saState.finished) {
      setSaState(createInitialSAState(points, params));
    }
    animStartRef.current = performance.now();
    setIsRunning(true);
  };

  const handlePause = () => {
    setIsRunning(false);
    animStartRef.current = null;
  };

  const handleInstantRun = () => {
    if (points.length < 2) {
      setInputError('Додайте щонайменше 2 точки для запуску оптимізації.');
      return;
    }
    setInputError(null);
    setIsRunning(false);
    const result = runSimulatedAnnealingInstant(points, params, saState.initialOrder);
    setSaState(result);
  };

  const handleSingleStep = () => {
    if (points.length < 2) return;
    setIsRunning(false);
    const t0 = performance.now();
    setSaState((prev) => {
      const base = prev.finished ? createInitialSAState(points, params) : prev;
      const next = stepSA(base, params, true);
      return { ...next, elapsedMs: next.elapsedMs + (performance.now() - t0) };
    });
  };

  const handleReset = () => {
    setIsRunning(false);
    animStartRef.current = null;
    setSaState(createInitialSAState(points, params));
  };

  const handleShuffleInitial = () => {
    setIsRunning(false);
    animStartRef.current = null;
    setSaState(createInitialSAState(points, params, true));
  };

  const handleGenerateRandom = () => {
    const count = Math.max(3, Math.min(80, Math.round(randomCount) || 10));
    setRandomCount(count);
    setInputError(null);
    syncPoints(generateRandomPoints(count, 5, 95));
  };

  const handleAddSinglePoint = (e: React.FormEvent) => {
    e.preventDefault();
    const x = Number(newX.replace(',', '.'));
    const y = Number(newY.replace(',', '.'));
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      setInputError('Введіть числові координати X та Y.');
      return;
    }
    setInputError(null);
    syncPoints([...points, { id: points.length + 1, x, y }]);
    setNewX('');
    setNewY('');
  };

  const handleAddPointFromCanvas = (x: number, y: number) => {
    if (isRunning) return;
    setInputError(null);
    syncPoints([...points, { id: points.length + 1, x, y }]);
  };

  const handleRemovePoint = (id: number) => {
    if (isRunning) return;
    syncPoints(points.filter((p) => p.id !== id));
  };

  const handleApplyBatchText = () => {
    const parsed = parseCoordinatesText(batchText);
    if (parsed.length < 2) {
      setInputError('Потрібно вказати щонайменше 2 рядки з координатами «X Y».');
      return;
    }
    setInputError(null);
    syncPoints(parsed);
  };

  const handleClearPoints = () => {
    setInputError(null);
    syncPoints([]);
  };

  const improvementPct = useMemo(() => {
    if (saState.initialEnergy <= 0) return 0;
    return ((saState.initialEnergy - saState.bestEnergy) / saState.initialEnergy) * 100;
  }, [saState.initialEnergy, saState.bestEnergy]);

  const formatSequence = (order: number[]) => {
    if (order.length === 0) return '—';
    const labels = order.map((idx) => `P${points[idx]?.id ?? idx + 1}`);
    if (params.closedLoop && order.length > 2) {
      labels.push(labels[0]);
    }
    return labels.join(' → ');
  };

  const totalDecisions =
    saState.acceptedBetterCount + saState.acceptedWorseCount + saState.rejectedCount;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 px-6 py-3.5">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('simulation');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Імітація відпалу
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveSection('simulation')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeSection === 'simulation'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Оптимізація на площині
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('benchmark')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeSection === 'benchmark'
                  ? 'border-sky-600 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Порівняння швидкостей
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            {isRunning ? (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
                Зупинити
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActiveSection('simulation');
                  handleRun();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Запустити алгоритм
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 w-full max-w-[1440px] mx-auto px-6 py-6">
        {activeSection === 'simulation' ? (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left Stage: Plane + Convergence + Console Log */}
            <div className="xl:col-span-7 space-y-6">
              <PlaneCanvas
                points={points}
                initialOrder={saState.initialOrder}
                currentOrder={saState.currentOrder}
                bestOrder={saState.bestOrder}
                closedLoop={params.closedLoop}
                viewMode={planeViewMode}
                onViewModeChange={setPlaneViewMode}
                showCoordinates={showCoordinates}
                onToggleCoordinates={() => setShowCoordinates((v) => !v)}
                onAddPointAt={handleAddPointFromCanvas}
                disabledAdd={isRunning}
              />

              <ConvergenceChart
                history={saState.history}
                initialEnergy={saState.initialEnergy}
                initialTemp={params.initialTemp}
              />

              <ConsoleLog
                history={saState.history}
                initialEnergy={saState.initialEnergy}
                bestEnergy={saState.bestEnergy}
                finished={saState.finished}
                elapsedMs={saState.elapsedMs}
              />
            </div>

            {/* Right Control & Telemetry Deck */}
            <div className="xl:col-span-5 space-y-6">
              {/* Results & Route Sequence Summary */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900">
                    Показники оптимізації
                  </h2>
                  <span className="text-xs font-medium text-slate-600">
                    {isRunning
                      ? 'Виконується пошук'
                      : saState.finished && saState.iteration > 0
                        ? 'Охолодження завершено'
                        : 'Готово до запуску'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-xs text-slate-500">Початкова відстань</div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {saState.initialEnergy.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-xs text-slate-500">Найкраща відстань</div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-sky-700 mt-0.5">
                      {saState.bestEnergy.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-xs text-slate-500">Скорочення шляху</div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                      {improvementPct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-xs text-slate-500">Температура T</div>
                    <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {saState.temperature >= 1
                        ? saState.temperature.toFixed(2)
                        : saState.temperature.toFixed(4)}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-xs text-slate-500">Ітерація</div>
                    <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {saState.iteration}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-xs text-slate-500">Час виконання</div>
                    <div className="text-base font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {saState.elapsedMs.toFixed(2)} мс
                    </div>
                  </div>
                </div>

                {totalDecisions > 0 && (
                  <div className="text-xs text-slate-600 font-mono tabular-nums flex flex-wrap gap-x-4 gap-y-1 pt-1 border-t border-slate-100">
                    <span>Покращень: {saState.acceptedBetterCount}</span>
                    <span>Прийнято гірших: {saState.acceptedWorseCount}</span>
                    <span>Відхилено: {saState.rejectedCount}</span>
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-slate-200 text-xs">
                  <div>
                    <div className="font-medium text-slate-500 mb-0.5">
                      Початкова послідовність обходу:
                    </div>
                    <div className="font-mono text-slate-700 break-words leading-relaxed">
                      {formatSequence(saState.initialOrder)}
                    </div>
                  </div>
                  <div>
                    <div className="font-medium text-slate-500 mb-0.5">
                      Фінальна (найкраща) послідовність:
                    </div>
                    <div className="font-mono font-medium text-sky-800 break-words leading-relaxed">
                      {formatSequence(saState.bestOrder)}
                    </div>
                  </div>
                </div>
              </section>

              {/* Simulation Controls & Parameters */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Керування та параметри алгоритму
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                  {isRunning ? (
                    <button
                      type="button"
                      onClick={handlePause}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      Пауза
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRun}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Запустити
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSingleStep}
                    disabled={isRunning || points.length < 2}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <StepForward className="w-3.5 h-3.5" />
                    Крок
                  </button>

                  <button
                    type="button"
                    onClick={handleInstantRun}
                    disabled={points.length < 2}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Миттєво
                  </button>

                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Скинути
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label
                      htmlFor="param-t0"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Початкова температура T₀: <span className="font-mono">{params.initialTemp}</span>
                    </label>
                    <input
                      id="param-t0"
                      type="number"
                      min={1}
                      max={100000}
                      step={10}
                      value={params.initialTemp}
                      disabled={isRunning}
                      onChange={(e) =>
                        updateParams({ initialTemp: Math.max(1, Number(e.target.value) || 100) })
                      }
                      className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="param-tmin"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Мінімальна температура T_min: <span className="font-mono">{params.minTemp}</span>
                    </label>
                    <input
                      id="param-tmin"
                      type="number"
                      min={0.0001}
                      max={100}
                      step={0.01}
                      value={params.minTemp}
                      disabled={isRunning}
                      onChange={(e) =>
                        updateParams({
                          minTemp: Math.max(0.0001, Number(e.target.value) || 0.01),
                        })
                      }
                      className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1">
                      <label htmlFor="param-alpha">Швидкість охолодження (α)</label>
                      <span className="font-mono tabular-nums text-slate-900">
                        {params.alpha.toFixed(3)}
                      </span>
                    </div>
                    <input
                      id="param-alpha"
                      type="range"
                      min={0.8}
                      max={0.998}
                      step={0.001}
                      value={params.alpha}
                      disabled={isRunning}
                      onChange={(e) => updateParams({ alpha: Number(e.target.value) })}
                      className="w-full accent-sky-600"
                    />
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                      <span>0.800 (швидке)</span>
                      <span>0.950</span>
                      <span>0.998 (повільне)</span>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="param-steps"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Ітерацій на рівні T
                    </label>
                    <input
                      id="param-steps"
                      type="number"
                      min={1}
                      max={200}
                      value={params.iterationsPerTemp}
                      disabled={isRunning}
                      onChange={(e) =>
                        updateParams({
                          iterationsPerTemp: Math.max(1, Math.round(Number(e.target.value) || 1)),
                        })
                      }
                      className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="param-speed"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Режим відтворення
                    </label>
                    <select
                      id="param-speed"
                      value={playbackSpeed}
                      onChange={(e) => setPlaybackSpeed(e.target.value as PlaybackSpeed)}
                      className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                    >
                      <option value="slow">Покроково (повільно)</option>
                      <option value="medium">Середня швидкість</option>
                      <option value="fast">Швидка анімація</option>
                      <option value="instant">Миттєвий розрахунок</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="param-schedule"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Закон охолодження
                    </label>
                    <select
                      id="param-schedule"
                      value={params.coolingSchedule}
                      disabled={isRunning}
                      onChange={(e) =>
                        updateParams({ coolingSchedule: e.target.value as CoolingSchedule })
                      }
                      className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                    >
                      <option value="exponential">Експоненційний (T·α)</option>
                      <option value="linear">Лінійний</option>
                      <option value="logarithmic">Логарифмічний</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="param-neighbor"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Перестановка точок
                    </label>
                    <select
                      id="param-neighbor"
                      value={params.neighborMethod}
                      disabled={isRunning}
                      onChange={(e) =>
                        updateParams({ neighborMethod: e.target.value as NeighborMethod })
                      }
                      className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                    >
                      <option value="swap">Обмін двох точок</option>
                      <option value="reverse">Інверсія сегмента (2-opt)</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={params.closedLoop}
                    disabled={isRunning}
                    onChange={(e) => updateParams({ closedLoop: e.target.checked })}
                    className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                  <span>Замкнути контур (враховувати повернення до першої точки)</span>
                </label>
              </section>

              {/* Coordinate Input & Points Editor */}
              <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900">
                    Координати об’єктів ({points.length})
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleShuffleInitial}
                      disabled={isRunning || points.length < 2}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Shuffle className="w-3 h-3" />
                      Перемішати порядок
                    </button>
                    <button
                      type="button"
                      onClick={handleClearPoints}
                      disabled={isRunning || points.length === 0}
                      className="px-2.5 py-1 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-md hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Очистити
                    </button>
                  </div>
                </div>

                {/* Random generator row */}
                <div className="flex items-end gap-2">
                  <div className="w-32">
                    <label
                      htmlFor="random-count"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      Кількість точок
                    </label>
                    <input
                      id="random-count"
                      type="number"
                      min={3}
                      max={80}
                      value={randomCount}
                      disabled={isRunning}
                      onChange={(e) => setRandomCount(Number(e.target.value))}
                      className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateRandom}
                    disabled={isRunning}
                    className="px-3.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer h-[34px]"
                  >
                    Згенерувати випадкові
                  </button>
                </div>

                {/* Single point add form */}
                <form onSubmit={handleAddSinglePoint} className="flex items-end gap-2">
                  <div className="flex-1">
                    <label htmlFor="add-x" className="block text-xs font-medium text-slate-600 mb-1">
                      X
                    </label>
                    <input
                      id="add-x"
                      type="text"
                      value={newX}
                      disabled={isRunning}
                      onChange={(e) => setNewX(e.target.value)}
                      placeholder="напр. 25.5"
                      className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                    />
                  </div>
                  <div className="flex-1">
                    <label htmlFor="add-y" className="block text-xs font-medium text-slate-600 mb-1">
                      Y
                    </label>
                    <input
                      id="add-y"
                      type="text"
                      value={newY}
                      disabled={isRunning}
                      onChange={(e) => setNewY(e.target.value)}
                      placeholder="напр. 64.0"
                      className="w-full px-3 py-1.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isRunning}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-800 rounded-lg hover:bg-slate-900 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer h-[34px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Додати
                  </button>
                </form>

                {/* Batch textarea input */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="batch-coords"
                      className="text-xs font-medium text-slate-600"
                    >
                      Список координат (формат: X Y у кожному рядку)
                    </label>
                    <button
                      type="button"
                      onClick={handleApplyBatchText}
                      disabled={isRunning}
                      className="text-xs font-medium text-sky-700 hover:text-sky-800 cursor-pointer disabled:opacity-50"
                    >
                      Зчитати координати
                    </button>
                  </div>
                  <textarea
                    id="batch-coords"
                    rows={4}
                    value={batchText}
                    disabled={isRunning}
                    onChange={(e) => setBatchText(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:bg-white focus:border-sky-600"
                    placeholder="10 20&#10;45 70&#10;80 15"
                  />
                </div>

                {inputError && (
                  <p className="text-xs font-medium text-rose-600">{inputError}</p>
                )}

                {/* Compact list of points */}
                {points.length > 0 && (
                  <div className="border border-slate-200 rounded-lg max-h-44 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                      <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-1.5 px-3 font-semibold">Об’єкт</th>
                          <th className="py-1.5 px-3 font-semibold">X</th>
                          <th className="py-1.5 px-3 font-semibold">Y</th>
                          <th className="py-1.5 px-3 text-right font-semibold">Дія</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70">
                        {points.map((pt) => (
                          <tr key={pt.id} className="hover:bg-slate-50">
                            <td className="py-1 px-3 font-medium text-slate-800">P{pt.id}</td>
                            <td className="py-1 px-3 text-slate-700">{pt.x}</td>
                            <td className="py-1 px-3 text-slate-700">{pt.y}</td>
                            <td className="py-1 px-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemovePoint(pt.id)}
                                disabled={isRunning}
                                aria-label={`Видалити точку P${pt.id}`}
                                className="text-slate-400 hover:text-rose-600 disabled:opacity-40 cursor-pointer p-0.5"
                              >
                                <Trash2 className="w-3.5 h-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          </div>
        ) : (
          <CoolingBenchmark
            points={points}
            baseParams={params}
            initialOrder={saState.initialOrder}
          />
        )}
      </main>
    </div>
  );
}
