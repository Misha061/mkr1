import React, { useMemo, useState } from 'react';
import { IterationRecord } from '../algorithm/simulatedAnnealing';

interface ConsoleLogProps {
  history: IterationRecord[];
  initialEnergy: number;
  bestEnergy: number;
  finished: boolean;
  elapsedMs: number;
}

type LogFilter = 'all' | 'accepted' | 'improved';

export const ConsoleLog: React.FC<ConsoleLogProps> = ({
  history,
  initialEnergy,
  bestEnergy,
  finished,
  elapsedMs,
}) => {
  const [filter, setFilter] = useState<LogFilter>('all');

  const filteredRows = useMemo(() => {
    const base =
      filter === 'all'
        ? history
        : filter === 'accepted'
          ? history.filter((r) => r.status !== 'rejected')
          : history.filter((r) => r.status === 'improved');
    // Show latest 150 rows in reverse chronological or chronological order (latest first or scrollable bottom)
    // Keeping chronological order (sliced to last 200) reads naturally like a console log
    return base.slice(-200);
  }, [history, filter]);

  const statusLabel = (status: IterationRecord['status']) => {
    if (status === 'improved') {
      return { text: 'Покращення', cls: 'text-emerald-700' };
    }
    if (status === 'accepted_worse') {
      return { text: 'Прийнято (гірше)', cls: 'text-amber-700' };
    }
    return { text: 'Відхилено', cls: 'text-slate-500' };
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Журнал ітерацій та зниження температури
          </h3>
          <p className="text-xs text-slate-500">
            Відображається до 200 останніх зафіксованих кроків (всього у журналі: {history.length})
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'all', label: 'Усі кроки' },
              { id: 'accepted', label: 'Прийняті' },
              { id: 'improved', label: 'Покращення' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-slate-200 rounded-lg overflow-hidden">
        <div className="max-h-72 overflow-y-auto bg-slate-50/40">
          <table className="w-full text-left border-collapse font-mono text-xs tabular-nums">
            <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 text-slate-700">
              <tr>
                <th className="py-2 px-3 font-semibold">Ітер.</th>
                <th className="py-2 px-3 font-semibold">Темп. T</th>
                <th className="py-2 px-3 font-semibold">Поточна E</th>
                <th className="py-2 px-3 font-semibold">Кандидат E&apos;</th>
                <th className="py-2 px-3 font-semibold">ΔE</th>
                <th className="py-2 px-3 font-semibold">P(прийняття)</th>
                <th className="py-2 px-3 font-semibold">Найкраща E*</th>
                <th className="py-2 px-3 font-semibold">Рішення</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 font-sans">
                    Журнал порожній. Натисніть «Запустити» або «Крок» для початку роботи алгоритму.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const st = statusLabel(row.status);
                  return (
                    <tr key={row.iteration} className="hover:bg-slate-100/60">
                      <td className="py-1.5 px-3 text-slate-700">{row.iteration}</td>
                      <td className="py-1.5 px-3 text-slate-800">
                        {row.temperature >= 1
                          ? row.temperature.toFixed(3)
                          : row.temperature.toFixed(5)}
                      </td>
                      <td className="py-1.5 px-3 text-slate-800">
                        {row.currentEnergy.toFixed(2)}
                      </td>
                      <td className="py-1.5 px-3 text-slate-600">
                        {row.candidateEnergy.toFixed(2)}
                      </td>
                      <td
                        className={`py-1.5 px-3 ${
                          row.deltaE <= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {row.deltaE > 0 ? `+${row.deltaE.toFixed(2)}` : row.deltaE.toFixed(2)}
                      </td>
                      <td className="py-1.5 px-3 text-slate-700">
                        {(row.acceptanceProb * 100).toFixed(1)}%
                      </td>
                      <td className="py-1.5 px-3 font-semibold text-sky-700">
                        {row.bestEnergy.toFixed(2)}
                      </td>
                      <td className={`py-1.5 px-3 font-medium font-sans ${st.cls}`}>
                        {st.text}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {finished && history.length > 0 && (
          <div className="bg-slate-100/80 border-t border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-700">
            <span>
              Завершено: початкова відстань {initialEnergy.toFixed(2)} → фінальна{' '}
              <strong className="text-slate-900">{bestEnergy.toFixed(2)}</strong>
            </span>
            <span>Час виконання: {elapsedMs.toFixed(2)} мс</span>
          </div>
        )}
      </div>
    </div>
  );
};
