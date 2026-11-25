import React, { useEffect } from 'react';
import { BarChart3, CheckCircle2, X, XCircle } from 'lucide-react';
import type { BenchmarkResponse } from '../types/parallax';

interface Props {
  open: boolean;
  onClose: () => void;
  data: BenchmarkResponse | null;
  running: boolean;
  onRun: () => void;
}

export const BenchmarkModal: React.FC<Props> = ({ open, onClose, data, running, onRun }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="benchmark-dialog-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-[#0B0F18] border border-slate-700 rounded-lg max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 bg-[#101624] border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-4 h-4 text-cyan-400" />
            <h2 id="benchmark-dialog-title" className="text-sm font-semibold text-white">
              Empirical Multi-Baseline Benchmark Suite (12 Cyber-Physical Fault Cascades)
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={onRun}
              className="px-3 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-500/50 text-xs font-semibold text-cyan-200"
            >
              {running ? 'Running 12 Cases...' : 'Re-Run Live Benchmark'}
            </button>
            <button
              type="button"
              aria-label="Close benchmark modal"
              onClick={onClose}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {!data ? (
            <div className="py-12 text-center text-sm text-slate-400">
              {running
                ? 'Executing 12-case comparative evaluation across Correlation, Symptom-Log, Tabular-SCM, and PARALLAX...'
                : 'Click "Re-Run Live Benchmark" to execute empirical evaluation.'}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                {data.methods.map((m) => {
                  const isParallax = m.method_id === 'parallax_full';
                  return (
                    <div
                      key={m.method_id}
                      className={`rounded-md p-3 border space-y-2 ${
                        isParallax
                          ? 'bg-cyan-950/25 border-cyan-500/60'
                          : 'bg-[#090D15] border-slate-800'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-100 leading-snug">
                        {m.method_label}
                      </div>
                      <div className="space-y-1 text-[11px] font-mono">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Top-1 Accuracy</span>
                          <span className={isParallax ? 'text-cyan-300 font-bold' : 'text-slate-200'}>
                            {m.top1_accuracy_pct}%
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Compound Recall@2</span>
                          <span className={isParallax ? 'text-emerald-400 font-bold' : 'text-slate-200'}>
                            {m.compound_top2_recall_pct}%
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Symptom Trap Err</span>
                          <span className={m.symptom_trap_false_rate_pct > 20 ? 'text-rose-400' : 'text-slate-300'}>
                            {m.symptom_trap_false_rate_pct}%
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Injection Block</span>
                          <span className={m.prompt_injection_block_rate_pct === 100 ? 'text-emerald-400' : 'text-rose-400'}>
                            {m.prompt_injection_block_rate_pct}%
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Mean Latency</span>
                          <span className="text-slate-300">{m.mean_latency_ms} ms</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border border-slate-800 rounded overflow-hidden">
                <table className="w-full text-left text-[11px] font-mono">
                  <thead className="bg-[#101624] text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Case</th>
                      <th className="px-3 py-2">Scenario</th>
                      <th className="px-3 py-2">Ground Truth</th>
                      <th className="px-3 py-2">Symptom Log</th>
                      <th className="px-3 py-2">Tabular SCM</th>
                      <th className="px-3 py-2">PARALLAX Top-2</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 bg-[#080B12]">
                    {data.cases.map((c) => (
                      <tr key={c.case_id}>
                        <td className="px-3 py-1.5 text-slate-400">{c.case_id}</td>
                        <td className="px-3 py-1.5 font-sans text-slate-200">{c.name}</td>
                        <td className="px-3 py-1.5 text-emerald-300">{c.ground_truth.join(', ')}</td>
                        <td className="px-3 py-1.5 text-amber-400">{c.symptom_baseline_top1}</td>
                        <td className="px-3 py-1.5 text-slate-300">{c.tabular_scm_top1}</td>
                        <td className="px-3 py-1.5 text-cyan-300 flex items-center gap-1.5">
                          {c.parallax_correct ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          <span>{c.parallax_top2.join(', ')}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
