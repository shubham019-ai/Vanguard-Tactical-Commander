import React, { useState, useEffect } from 'react';
import { Sparkles, Brain, Lightbulb, Zap, Loader2, AlertTriangle, ArrowRight, CheckSquare } from 'lucide-react';
import { DeadlinePlan } from '../types';

interface ProductivityRecommendationsProps {
  plans: DeadlinePlan[];
  coachId: string;
}

interface RecommendationItem {
  category: string;
  advice: string;
  impact: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  actionableStep: string;
}

interface RecommendationsData {
  recommendations: RecommendationItem[];
  coachQuote: string;
  summary: string;
}

export default function ProductivityRecommendations({ plans, coachId }: ProductivityRecommendationsProps) {
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<RecommendationsData | null>(null);

  // Load initial recommendations from cache if available for the specific coach/plans set
  useEffect(() => {
    const cached = localStorage.getItem(`productivity_recs_${coachId}`);
    if (cached) {
      try {
        setData(JSON.parse(cached));
      } catch (e) {
        localStorage.removeItem(`productivity_recs_${coachId}`);
      }
    }
  }, [coachId]);

  const fetchRecommendations = async () => {
    if (plans.length === 0) {
      setError("Please add at least one tactical goal/deadline to analyze your productivity patterns.");
      return;
    }
    
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/productivity-recommendations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          plans,
          coachId,
          currentTime: new Date().toISOString()
        }),
      });

      if (!response.ok) {
        let errMsg = "Uplink to analysis network failed.";
        try {
          const detail = await response.json();
          if (detail && detail.error) errMsg = detail.error;
        } catch (e) {}
        throw new Error(errMsg);
      }

      const result: RecommendationsData = await response.json();
      setData(result);
      localStorage.setItem(`productivity_recs_${coachId}`, JSON.stringify(result));
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An unexpected error occurred while running diagnostics.");
    } finally {
      setLoading(false);
    }
  };

  const getImpactBadgeStyle = (impact: 'CRITICAL' | 'HIGH' | 'MEDIUM') => {
    switch (impact) {
      case 'CRITICAL':
        return 'text-rose-400 bg-rose-500/10 border-rose-950/60 animate-pulse';
      case 'HIGH':
        return 'text-amber-400 bg-amber-500/10 border-amber-950/60';
      case 'MEDIUM':
        return 'text-purple-400 bg-purple-500/10 border-purple-950/60';
      default:
        return 'text-zinc-400 bg-zinc-900 border-zinc-800';
    }
  };

  return (
    <div id="productivity-recommendations-panel" className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 md:p-6 backdrop-blur-md relative overflow-hidden space-y-4">
      <div className="absolute top-0 right-0 h-32 w-32 bg-amber-500/5 rounded-full blur-2xl pointer-events-none" />
      
      {/* Header section */}
      <div className="flex items-center justify-between gap-4 pb-2 border-b border-zinc-850">
        <h4 className="text-xs font-mono font-black text-zinc-300 tracking-wider uppercase flex items-center gap-1.5">
          <Brain className="h-4 w-4 text-amber-500" />
          Productivity Diagnostics
        </h4>
        <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-zinc-950 text-amber-500 border border-amber-950 font-bold uppercase tracking-widest">
          AI RECOMMENDATIONS
        </span>
      </div>

      {plans.length === 0 ? (
        <div className="text-center py-6 space-y-2">
          <p className="text-xs text-zinc-500 font-mono">
            No live data targets to diagnose.
          </p>
          <p className="text-[10px] text-zinc-600 max-w-[250px] mx-auto leading-relaxed">
            Configure an active deadline above, and the advisor will generate custom execution diagnostics.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Diagnostic overview status */}
          {!data && !loading && (
            <div className="p-4 rounded-xl border border-dashed border-zinc-800 bg-zinc-950/20 text-center space-y-3">
              <p className="text-xs text-zinc-400 leading-relaxed max-w-sm mx-auto">
                Evaluate your active tasks, overdue weights, and deadline horizons for personalized performance improvements.
              </p>
              <button
                type="button"
                onClick={fetchRecommendations}
                className="mx-auto px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-mono font-black text-[10px] rounded-xl tracking-wider uppercase transition-all flex items-center gap-1.5 cursor-pointer shadow-lg shadow-amber-500/10"
              >
                <Sparkles className="h-3.5 w-3.5" />
                RUN PERFORMANCE DIAGNOSTIC
              </button>
            </div>
          )}

          {/* Loading state */}
          {loading && (
            <div className="py-6 space-y-4">
              <div className="flex items-center justify-center gap-2 text-xs font-mono text-amber-400 animate-pulse uppercase tracking-wider">
                <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
                Processing Kronos Flow Dynamics...
              </div>
              <div className="space-y-2">
                <div className="h-4 bg-zinc-900 border border-zinc-850 rounded-lg w-full animate-pulse" />
                <div className="h-16 bg-zinc-900/50 border border-zinc-850/40 rounded-xl w-full animate-pulse" />
                <div className="h-16 bg-zinc-900/50 border border-zinc-850/40 rounded-xl w-full animate-pulse" />
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="p-3 bg-red-950/20 border border-red-900 rounded-xl flex items-start gap-2.5 text-xs text-red-400 font-mono">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-bold block text-red-400">DIAGNOSTIC BLOCK:</span>
                <p className="leading-relaxed text-red-300">{error}</p>
                <button
                  onClick={fetchRecommendations}
                  className="text-[9px] font-black underline hover:text-white cursor-pointer mt-1"
                >
                  RETRY UPLINK
                </button>
              </div>
            </div>
          )}

          {/* Render parsed diagnostic results */}
          {data && !loading && (
            <div className="space-y-4 animate-fadeIn">
              
              {/* Dynamic coach quote panel */}
              <div className="p-4 bg-zinc-950 border border-zinc-850 rounded-xl space-y-2 relative overflow-hidden">
                <span className="absolute -top-3 left-4 text-[42px] font-serif leading-none text-zinc-850 select-none">“</span>
                <span className="text-[8px] font-mono text-zinc-500 uppercase tracking-widest block">
                  Advisor Tactical Briefing
                </span>
                <p className="text-xs text-zinc-300 italic leading-relaxed relative z-10 pl-2">
                  {data.coachQuote}
                </p>
                <p className="text-[10px] text-zinc-500 font-sans leading-relaxed pt-1.5 border-t border-zinc-900">
                  {data.summary}
                </p>
              </div>

              {/* Recommendations items */}
              <div className="space-y-3">
                <span className="text-[9px] font-mono font-bold text-zinc-500 uppercase tracking-widest block">
                  TACTICAL INTERVENTIONS
                </span>
                {data.recommendations.map((rec, idx) => (
                  <div 
                    key={idx} 
                    className="p-3.5 bg-zinc-950/60 border border-zinc-900 hover:border-zinc-800 transition-all rounded-xl space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] font-mono font-black text-amber-500 uppercase tracking-wider">
                        {rec.category}
                      </span>
                      <span className={`text-[8px] font-mono font-extrabold px-1.5 py-0.5 rounded border uppercase tracking-wider ${getImpactBadgeStyle(rec.impact)}`}>
                        {rec.impact} IMPACT
                      </span>
                    </div>

                    <p className="text-xs text-zinc-400 font-sans leading-relaxed">
                      {rec.advice}
                    </p>

                    <div className="pt-1 bg-zinc-950 rounded-lg p-2 border border-zinc-900 flex items-start gap-2">
                      <CheckSquare className="h-3 w-3 text-emerald-500 mt-0.5 shrink-0" />
                      <div className="space-y-0.5">
                        <span className="text-[8.5px] font-mono text-zinc-500 uppercase tracking-widest block">
                          IMMEDIATE ACTION STEP
                        </span>
                        <p className="text-[11px] text-zinc-300 font-mono font-medium leading-tight">
                          {rec.actionableStep}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Trigger Refresh */}
              <button
                type="button"
                onClick={fetchRecommendations}
                className="w-full py-2 bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-zinc-200 font-mono text-[9px] uppercase font-bold tracking-wider rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="h-3 w-3 text-amber-500" />
                REFRESH REAL-TIME INSIGHTS
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
