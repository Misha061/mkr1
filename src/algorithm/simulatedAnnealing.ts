export interface Point2D {
  id: number;
  x: number;
  y: number;
}

export type NeighborMethod = 'swap' | 'reverse';
export type CoolingSchedule = 'exponential' | 'linear' | 'logarithmic';

export interface SAParams {
  initialTemp: number;
  minTemp: number;
  alpha: number;
  iterationsPerTemp: number;
  maxIterations: number;
  closedLoop: boolean;
  neighborMethod: NeighborMethod;
  coolingSchedule: CoolingSchedule;
}

export type DecisionStatus = 'improved' | 'accepted_worse' | 'rejected';

export interface IterationRecord {
  iteration: number;
  temperature: number;
  currentEnergy: number;
  candidateEnergy: number;
  bestEnergy: number;
  deltaE: number;
  acceptanceProb: number;
  status: DecisionStatus;
}

export interface SAState {
  points: Point2D[];
  initialOrder: number[];
  initialEnergy: number;
  currentOrder: number[];
  currentEnergy: number;
  bestOrder: number[];
  bestEnergy: number;
  temperature: number;
  tempLevel: number;
  stepAtTemp: number;
  iteration: number;
  acceptedBetterCount: number;
  acceptedWorseCount: number;
  rejectedCount: number;
  finished: boolean;
  elapsedMs: number;
  history: IterationRecord[];
}

export interface BenchmarkResult {
  alpha: number;
  runs: number;
  avgBestEnergy: number;
  minBestEnergy: number;
  maxBestEnergy: number;
  avgIterations: number;
  avgTimeMs: number;
  improvementPercent: number;
}

export function euclideanDistance(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function calculateTotalDistance(
  points: Point2D[],
  order: number[],
  closedLoop: boolean
): number {
  if (order.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < order.length - 1; i++) {
    const p1 = points[order[i]];
    const p2 = points[order[i + 1]];
    if (p1 && p2) {
      total += euclideanDistance(p1, p2);
    }
  }
  if (closedLoop && order.length > 2) {
    const last = points[order[order.length - 1]];
    const first = points[order[0]];
    if (last && first) {
      total += euclideanDistance(last, first);
    }
  }
  return total;
}

export function generateRandomPoints(count: number, minCoord = 0, maxCoord = 100): Point2D[] {
  const result: Point2D[] = [];
  for (let i = 0; i < count; i++) {
    const x = Math.round((minCoord + Math.random() * (maxCoord - minCoord)) * 10) / 10;
    const y = Math.round((minCoord + Math.random() * (maxCoord - minCoord)) * 10) / 10;
    result.push({ id: i + 1, x, y });
  }
  return result;
}

export function generateNeighborOrder(order: number[], method: NeighborMethod): number[] {
  const n = order.length;
  if (n < 2) return [...order];

  const next = [...order];
  let i = Math.floor(Math.random() * n);
  let j = Math.floor(Math.random() * n);
  while (j === i) {
    j = Math.floor(Math.random() * n);
  }

  if (method === 'swap') {
    const tmp = next[i];
    next[i] = next[j];
    next[j] = tmp;
    return next;
  }

  // 2-opt segment reversal
  if (i > j) {
    const tmp = i;
    i = j;
    j = tmp;
  }
  while (i < j) {
    const tmp = next[i];
    next[i] = next[j];
    next[j] = tmp;
    i++;
    j--;
  }
  return next;
}

export function computeNextTemperature(
  currentTemp: number,
  initialTemp: number,
  tempLevel: number,
  alpha: number,
  schedule: CoolingSchedule
): number {
  if (schedule === 'exponential') {
    return currentTemp * alpha;
  }
  if (schedule === 'linear') {
    const stepDrop = initialTemp * (1 - alpha);
    return Math.max(0, currentTemp - Math.max(stepDrop, 1e-6));
  }
  // logarithmic
  return initialTemp / (1 + (1 - alpha) * 15 * Math.log(1 + tempLevel));
}

export function createInitialSAState(
  points: Point2D[],
  params: SAParams,
  shuffleInitial = false
): SAState {
  const initialOrder = points.map((_, idx) => idx);
  if (shuffleInitial && initialOrder.length > 1) {
    for (let i = initialOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [initialOrder[i], initialOrder[j]] = [initialOrder[j], initialOrder[i]];
    }
  }
  const initialEnergy = calculateTotalDistance(points, initialOrder, params.closedLoop);
  return {
    points,
    initialOrder,
    initialEnergy,
    currentOrder: [...initialOrder],
    currentEnergy: initialEnergy,
    bestOrder: [...initialOrder],
    bestEnergy: initialEnergy,
    temperature: params.initialTemp,
    tempLevel: 0,
    stepAtTemp: 0,
    iteration: 0,
    acceptedBetterCount: 0,
    acceptedWorseCount: 0,
    rejectedCount: 0,
    finished: points.length < 2,
    elapsedMs: 0,
    history: [],
  };
}

export function stepSA(state: SAState, params: SAParams, recordHistory = true): SAState {
  if (state.finished || state.points.length < 2) {
    return state.finished ? state : { ...state, finished: true };
  }

  const nextIter = state.iteration + 1;
  const candidateOrder = generateNeighborOrder(state.currentOrder, params.neighborMethod);
  const candidateEnergy = calculateTotalDistance(
    state.points,
    candidateOrder,
    params.closedLoop
  );
  const deltaE = candidateEnergy - state.currentEnergy;

  let acceptanceProb = 1;
  let status: DecisionStatus;
  let nextCurrentOrder = state.currentOrder;
  let nextCurrentEnergy = state.currentEnergy;
  let nextBestOrder = state.bestOrder;
  let nextBestEnergy = state.bestEnergy;
  let acceptedBetterCount = state.acceptedBetterCount;
  let acceptedWorseCount = state.acceptedWorseCount;
  let rejectedCount = state.rejectedCount;

  if (deltaE <= 0) {
    acceptanceProb = 1;
    status = 'improved';
    nextCurrentOrder = candidateOrder;
    nextCurrentEnergy = candidateEnergy;
    acceptedBetterCount++;
    if (candidateEnergy < state.bestEnergy) {
      nextBestOrder = candidateOrder;
      nextBestEnergy = candidateEnergy;
    }
  } else {
    acceptanceProb = state.temperature > 0 ? Math.exp(-deltaE / state.temperature) : 0;
    if (Math.random() < acceptanceProb) {
      status = 'accepted_worse';
      nextCurrentOrder = candidateOrder;
      nextCurrentEnergy = candidateEnergy;
      acceptedWorseCount++;
    } else {
      status = 'rejected';
      rejectedCount++;
    }
  }

  let nextStepAtTemp = state.stepAtTemp + 1;
  let nextTemp = state.temperature;
  let nextTempLevel = state.tempLevel;

  if (nextStepAtTemp >= params.iterationsPerTemp) {
    nextStepAtTemp = 0;
    nextTempLevel += 1;
    nextTemp = computeNextTemperature(
      state.temperature,
      params.initialTemp,
      nextTempLevel,
      params.alpha,
      params.coolingSchedule
    );
  }

  const finished =
    nextTemp <= params.minTemp || nextIter >= params.maxIterations;

  let nextHistory = state.history;
  if (recordHistory) {
    const rec: IterationRecord = {
      iteration: nextIter,
      temperature: state.temperature,
      currentEnergy: nextCurrentEnergy,
      candidateEnergy,
      bestEnergy: nextBestEnergy,
      deltaE,
      acceptanceProb,
      status,
    };
    nextHistory = [...state.history, rec];
  }

  return {
    ...state,
    currentOrder: nextCurrentOrder,
    currentEnergy: nextCurrentEnergy,
    bestOrder: nextBestOrder,
    bestEnergy: nextBestEnergy,
    temperature: nextTemp,
    tempLevel: nextTempLevel,
    stepAtTemp: nextStepAtTemp,
    iteration: nextIter,
    acceptedBetterCount,
    acceptedWorseCount,
    rejectedCount,
    finished,
    history: nextHistory,
  };
}

export function runSimulatedAnnealingInstant(
  points: Point2D[],
  params: SAParams,
  initialOrderOverride?: number[]
): SAState {
  const startTime = performance.now();
  const baseOrder = initialOrderOverride
    ? [...initialOrderOverride]
    : points.map((_, i) => i);
  const initialEnergy = calculateTotalDistance(points, baseOrder, params.closedLoop);

  if (points.length < 2) {
    return {
      points,
      initialOrder: baseOrder,
      initialEnergy,
      currentOrder: baseOrder,
      currentEnergy: initialEnergy,
      bestOrder: baseOrder,
      bestEnergy: initialEnergy,
      temperature: params.initialTemp,
      tempLevel: 0,
      stepAtTemp: 0,
      iteration: 0,
      acceptedBetterCount: 0,
      acceptedWorseCount: 0,
      rejectedCount: 0,
      finished: true,
      elapsedMs: performance.now() - startTime,
      history: [],
    };
  }

  let currentOrder = [...baseOrder];
  let currentEnergy = initialEnergy;
  let bestOrder = [...baseOrder];
  let bestEnergy = initialEnergy;
  let temperature = params.initialTemp;
  let tempLevel = 0;
  let stepAtTemp = 0;
  let iteration = 0;
  let acceptedBetterCount = 0;
  let acceptedWorseCount = 0;
  let rejectedCount = 0;

  const history: IterationRecord[] = [];
  // Keep full detail up to 1500 entries; beyond that, downsample cleanly while keeping final step
  const maxStoredHistory = 1500;
  const estTotal = Math.min(
    params.maxIterations,
    params.coolingSchedule === 'exponential' && params.alpha < 1
      ? Math.ceil(
          (Math.log(params.minTemp / params.initialTemp) / Math.log(params.alpha)) *
            params.iterationsPerTemp
        )
      : params.maxIterations
  );
  const sampleStride = Math.max(1, Math.floor(estTotal / maxStoredHistory));

  while (temperature > params.minTemp && iteration < params.maxIterations) {
    iteration++;
    const candidateOrder = generateNeighborOrder(currentOrder, params.neighborMethod);
    const candidateEnergy = calculateTotalDistance(points, candidateOrder, params.closedLoop);
    const deltaE = candidateEnergy - currentEnergy;

    let acceptanceProb = 1;
    let status: DecisionStatus;

    if (deltaE <= 0) {
      acceptanceProb = 1;
      status = 'improved';
      currentOrder = candidateOrder;
      currentEnergy = candidateEnergy;
      acceptedBetterCount++;
      if (candidateEnergy < bestEnergy) {
        bestOrder = candidateOrder;
        bestEnergy = candidateEnergy;
      }
    } else {
      acceptanceProb = temperature > 0 ? Math.exp(-deltaE / temperature) : 0;
      if (Math.random() < acceptanceProb) {
        status = 'accepted_worse';
        currentOrder = candidateOrder;
        currentEnergy = candidateEnergy;
        acceptedWorseCount++;
      } else {
        status = 'rejected';
        rejectedCount++;
      }
    }

    const willCool = stepAtTemp + 1 >= params.iterationsPerTemp;
    const shouldRecord =
      iteration <= 25 ||
      iteration % sampleStride === 0 ||
      (status === 'improved' && candidateEnergy === bestEnergy);

    if (shouldRecord) {
      history.push({
        iteration,
        temperature,
        currentEnergy,
        candidateEnergy,
        bestEnergy,
        deltaE,
        acceptanceProb,
        status,
      });
    }

    stepAtTemp++;
    if (willCool) {
      stepAtTemp = 0;
      tempLevel++;
      temperature = computeNextTemperature(
        temperature,
        params.initialTemp,
        tempLevel,
        params.alpha,
        params.coolingSchedule
      );
    }
  }

  const elapsedMs = performance.now() - startTime;

  return {
    points,
    initialOrder: baseOrder,
    initialEnergy,
    currentOrder,
    currentEnergy,
    bestOrder,
    bestEnergy,
    temperature,
    tempLevel,
    stepAtTemp,
    iteration,
    acceptedBetterCount,
    acceptedWorseCount,
    rejectedCount,
    finished: true,
    elapsedMs,
    history,
  };
}

export function runCoolingBenchmark(
  points: Point2D[],
  baseParams: SAParams,
  alphas: number[],
  runsPerAlpha: number,
  initialOrder: number[]
): BenchmarkResult[] {
  const initialEnergy = calculateTotalDistance(points, initialOrder, baseParams.closedLoop);
  return alphas.map((alpha) => {
    let sumEnergy = 0;
    let minEnergy = Infinity;
    let maxEnergy = -Infinity;
    let sumIterations = 0;
    let sumTimeMs = 0;

    for (let r = 0; r < runsPerAlpha; r++) {
      const res = runSimulatedAnnealingInstant(
        points,
        { ...baseParams, alpha },
        initialOrder
      );
      sumEnergy += res.bestEnergy;
      if (res.bestEnergy < minEnergy) minEnergy = res.bestEnergy;
      if (res.bestEnergy > maxEnergy) maxEnergy = res.bestEnergy;
      sumIterations += res.iteration;
      sumTimeMs += res.elapsedMs;
    }

    const avgBestEnergy = sumEnergy / runsPerAlpha;
    const improvementPercent =
      initialEnergy > 0 ? ((initialEnergy - avgBestEnergy) / initialEnergy) * 100 : 0;

    return {
      alpha,
      runs: runsPerAlpha,
      avgBestEnergy,
      minBestEnergy: minEnergy,
      maxBestEnergy: maxEnergy,
      avgIterations: Math.round(sumIterations / runsPerAlpha),
      avgTimeMs: sumTimeMs / runsPerAlpha,
      improvementPercent,
    };
  });
}

export function parseCoordinatesText(text: string): Point2D[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const points: Point2D[] = [];
  for (const line of lines) {
    // Support formats: "10 20", "10, 20", "10; 20", "(10, 20)"
    const cleaned = line.replace(/[()]/g, ' ').trim();
    const parts = cleaned.split(/[\s,;]+/).filter(Boolean);
    if (parts.length >= 2) {
      const x = Number(parts[0].replace(',', '.'));
      const y = Number(parts[1].replace(',', '.'));
      if (Number.isFinite(x) && Number.isFinite(y)) {
        points.push({
          id: points.length + 1,
          x,
          y,
        });
      }
    }
  }
  return points;
}

export function formatCoordinatesText(points: Point2D[]): string {
  return points.map((p) => `${p.x} ${p.y}`).join('\n');
}
