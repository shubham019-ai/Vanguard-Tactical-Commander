import React, { useState, useEffect } from 'react';
import { 
  CheckCircle2, 
  Circle, 
  Clock, 
  AlertOctagon, 
  ShieldAlert, 
  CalendarDays, 
  Activity, 
  Kanban,  
  ListOrdered,
  Calendar,
  Zap,
  Target,
  Sparkles,
  AlertTriangle,
  ArrowRight
} from 'lucide-react';
import { DeadlinePlan, Subtask, UrgencyType } from '../types';
import { formatLocalTime, getRelativeTimeLabel, getDeadlineUrgencyLabel } from '../utils';

interface PlanTimelineProps {
  plan: DeadlinePlan;
  onToggleTask: (taskId: string) => void;
  coachId: string;
  onUpdatePlanTasks?: (planId: string, updatedTasks: Subtask[]) => void;
}

export default function PlanTimeline({ plan, onToggleTask, coachId, onUpdatePlanTasks }: PlanTimelineProps) {
  const [viewType, setViewType] = useState<'timeline' | 'kanban'>('timeline');
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [sortPriority, setSortPriority] = useState<boolean>(false);

  // Scheduling Assistant States
  const [isRescheduling, setIsRescheduling] = useState<boolean>(false);
  const [customInstruction, setCustomInstruction] = useState<string>('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [briefing, setBriefing] = useState<{ strategy: string; text: string } | null>(null);
  const [showSchedulingUnit, setShowSchedulingUnit] = useState<boolean>(false);

  // Reset briefing if active plan changes
  useEffect(() => {
    setBriefing(null);
    setRescheduleError(null);
  }, [plan.id]);

  const handleAIMicroReschedule = async (instructionText: string) => {
    if (!onUpdatePlanTasks || isRescheduling) return;
    setIsRescheduling(true);
    setRescheduleError(null);

    try {
      const response = await fetch('/api/reschedule-plan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          plan,
          instruction: instructionText,
          currentTime: new Date().toISOString(),
          coachId
        }),
      });

      if (!response.ok) {
        let errMessage = 'Scheduling request failed.';
        try {
          const errDetails = await response.json();
          if (errDetails && errDetails.error) {
            errMessage = errDetails.error;
          }
        } catch (e) {}
        throw new Error(errMessage);
      }

      const data = await response.json();
      
      // Update tasks inside the plan
      const updatedTasks = plan.tasks.map(task => {
        const foundUpdate = data.tasks.find((t: any) => t.id === task.id);
        if (foundUpdate) {
          return {
            ...task,
            suggestedExecutionTime: foundUpdate.suggestedExecutionTime,
            urgency: foundUpdate.urgency as UrgencyType
          };
        }
        return task;
      });

      onUpdatePlanTasks(plan.id, updatedTasks);
      setBriefing({
        strategy: data.strategyApplied || "TACTICAL OPTIMIZATION",
        text: data.explanation || "The timetable has been restructured to clear modern blockers."
      });
      setCustomInstruction('');
    } catch (err: any) {
      console.error(err);
      setRescheduleError(err.message || "Advisor uplink interrupted. Please retry.");
    } finally {
      setIsRescheduling(false);
    }
  };

  // Keep a ticking clock to update relative execution status real-time!
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 10000); // update every 10s is sufficient
    return () => clearInterval(timer);
  }, []);

  const totalMinutes = plan.tasks.reduce((sum, t) => sum + t.estimatedMinutes, 0);
  const completedTasksCount = plan.tasks.filter(t => t.completed).length;
  const progressPercent = plan.tasks.length > 0 
    ? Math.round((completedTasksCount / plan.tasks.length) * 100) 
    : 0;

  const deadlineUrgency = getDeadlineUrgencyLabel(plan.finalDueDate);

  const getUrgencyClasses = (urgency: UrgencyType) => {
    const u = urgency.toUpperCase();
    if (u === 'HIGH') {
      return {
        bg: 'bg-rose-950/30',
        border: 'border-rose-900/85',
        text: 'text-rose-400',
        badge: 'bg-rose-500/20 text-rose-300 border-rose-800'
      };
    } else if (u === 'MEDIUM') {
      return {
        bg: 'bg-amber-950/20',
        border: 'border-amber-900/60',
        text: 'text-amber-400',
        badge: 'bg-amber-500/20 text-amber-300 border-amber-800'
      };
    } else {
      return {
        bg: 'bg-emerald-950/10',
        border: 'border-emerald-900/50',
        text: 'text-emerald-400',
        badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-800'
      };
    }
  };

  const calculateTaskScore = (task: Subtask) => {
    let score = 0;
    
    // Factor 1: Baseline Urgency (max 50)
    if (task.urgency === 'HIGH') score += 50;
    else if (task.urgency === 'MEDIUM') score += 30;
    else score += 10;

    // Factor 2: Clock Proximity (max 40)
    const execTime = new Date(task.suggestedExecutionTime);
    const isOverdue = execTime < currentTime;
    let proximityFactor = 15;
    if (isOverdue) {
      score += 40;
      proximityFactor = 40;
    } else {
      const msRemaining = execTime.getTime() - currentTime.getTime();
      const hoursRemaining = msRemaining / (1000 * 60 * 60);
      if (hoursRemaining < 2) {
        score += 25;
        proximityFactor = 25;
      } else if (hoursRemaining < 8) {
        score += 15;
        proximityFactor = 15;
      } else {
        score += 5;
        proximityFactor = 5;
      }
    }

    // Factor 3: Estimated Work Length Effort Weight (max 10)
    let effortFactor = 5;
    if (task.estimatedMinutes > 60) {
      score += 10;
      effortFactor = 10;
    } else if (task.estimatedMinutes > 30) {
      score += 7;
      effortFactor = 7;
    } else {
      score += 4;
      effortFactor = 4;
    }

    // Determine descriptive rank
    let rank = 'DELTA [LOW]';
    let rankColor = 'text-zinc-400 bg-zinc-950 border-zinc-850';
    if (score >= 80) {
      rank = 'ALPHA [CRITICAL]';
      rankColor = 'text-rose-400 bg-rose-500/10 border-rose-900/40 animate-pulse';
    } else if (score >= 50) {
      rank = 'BRAVO [HIGH]';
      rankColor = 'text-amber-400 bg-amber-500/10 border-amber-900/40';
    } else if (score >= 30) {
      rank = 'CHARLIE [MEDIUM]';
      rankColor = 'text-yellow-500/90 bg-yellow-500/5 border-yellow-900/30';
    }

    return {
      score,
      isOverdue,
      rank,
      rankColor,
      factors: {
        urgency: task.urgency === 'HIGH' ? 50 : task.urgency === 'MEDIUM' ? 30 : 10,
        proximity: proximityFactor,
        effort: effortFactor
      }
    };
  };

  // Organize tasks automatically into Kanban operational board columns
  const kanbanColumns = {
    backlog: {
      title: 'Operational Pipeline',
      icon: <ListOrdered className="h-4 w-4 text-zinc-500" />,
      tasks: [] as Subtask[],
      color: 'border-t-zinc-700 bg-zinc-900/10'
    },
    inprogress: {
      title: 'Active Execution',
      icon: <Activity className="h-4 w-4 text-amber-500 animate-pulse" />,
      tasks: [] as Subtask[],
      color: 'border-t-amber-700 bg-amber-950/10'
    },
    completed: {
      title: 'Mission Accomplished',
      icon: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
      tasks: [] as Subtask[],
      color: 'border-t-emerald-700 bg-emerald-950/10'
    }
  };

  // Sort tasks chronologically or assign columns
  let nextActiveAssigned = false;
  
  // Assign columns based on completion and active pointer
  plan.tasks.forEach(task => {
    if (task.completed) {
      kanbanColumns.completed.tasks.push(task);
    } else {
      // The first uncompleted temporal task will be classed "Active Execution"
      if (!nextActiveAssigned) {
        kanbanColumns.inprogress.tasks.push(task);
        nextActiveAssigned = true;
      } else {
        kanbanColumns.backlog.tasks.push(task);
      }
    }
  });

  // Sort Kanban columns internally by Priority score if sortPriority is checked
  if (sortPriority) {
    kanbanColumns.backlog.tasks.sort((a, b) => calculateTaskScore(b).score - calculateTaskScore(a).score);
    kanbanColumns.inprogress.tasks.sort((a, b) => calculateTaskScore(b).score - calculateTaskScore(a).score);
  }

  return (
    <div className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-5 md:p-6 mb-6">
      
      {/* Plan Header Info */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 pb-5 mb-6 border-b border-zinc-800">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-wider font-extrabold px-2 py-0.5 rounded-full bg-zinc-950 border border-zinc-800 text-zinc-400">
              PLAN DETAILS
            </span>
            <div className={`text-xs font-mono px-2 py-0.5 rounded-full border ${deadlineUrgency.textClass} ${deadlineUrgency.bgClass} ${deadlineUrgency.borderClass}`}>
              {deadlineUrgency.label}
            </div>
          </div>
          <h3 className="text-xl md:text-2xl font-black text-white tracking-tight flex items-center gap-2">
            <Target className="h-5 w-5 text-rose-500 shrink-0" />
            {plan.deadlineTitle}
          </h3>
          <p className="text-xs text-zinc-500 font-mono mt-1 italic">
            "{plan.originalPrompt}"
          </p>
        </div>

        {/* Tactical stats block */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 w-full lg:w-auto font-mono text-xs">
          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
            <div className="text-zinc-500 text-[9px] uppercase">DEADLINE</div>
            <div className="text-rose-400 font-bold mt-1 text-[11px] truncate" title={formatLocalTime(plan.finalDueDate)}>
              {formatLocalTime(plan.finalDueDate)}
            </div>
          </div>
          
          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
            <div className="text-zinc-500 text-[9px] uppercase">TOTAL ESTIMATED</div>
            <div className="text-zinc-100 font-bold mt-1">
              {totalMinutes} mins <span className="text-zinc-500 font-normal">({(totalMinutes/60).toFixed(1)}h)</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 col-span-2 sm:col-span-1 flex flex-col justify-between">
            <div className="text-zinc-500 text-[9px] uppercase flex justify-between">
              <span>PROGRESS</span>
              <span className="text-rose-500">{progressPercent}%</span>
            </div>
            <div className="w-full bg-zinc-900 rounded-full h-1.5 mt-2 overflow-hidden border border-zinc-800">
              <div 
                className="bg-gradient-to-r from-amber-500 to-rose-600 h-1.5 rounded-full transition-all duration-500" 
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* AI-POWERED SCHEDULING ASSISTANCE */}
      <div className="mb-6 rounded-xl border border-zinc-800 bg-zinc-950/40 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSchedulingUnit(!showSchedulingUnit)}
          className="w-full flex items-center justify-between p-4 bg-zinc-950 hover:bg-zinc-900/60 transition-all font-mono text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <div className="relative">
              <span className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping" />
              <div className="relative h-2 w-2 rounded-full bg-emerald-500" />
            </div>
            <div>
              <span className="text-xs font-black tracking-wider text-zinc-300 uppercase flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                AI TACTICAL SCHEDULING UNIT
              </span>
              <p className="text-[10px] text-zinc-500 font-normal">
                Optimize execution slots, distribute workloads, or custom shift milestones in real-time.
              </p>
            </div>
          </div>
          <div className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-bold text-rose-500 hover:text-rose-400">
            {showSchedulingUnit ? "COLLAPSE UNIT" : "INITIALIZE UNIT"}
          </div>
        </button>

        {showSchedulingUnit && (
          <div className="p-4 md:p-5 border-t border-zinc-900 space-y-4 bg-zinc-950/20 animate-fadeIn">
            {/* Strategy Micro Preset Presets */}
            <div>
              <span className="text-[9px] font-mono font-bold text-zinc-500 uppercase tracking-widest block mb-2">
                RAPID STRATEGY MODULES
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={isRescheduling}
                  onClick={() => handleAIMicroReschedule("Reschedule all overdue incomplete tasks to start chronologically from now, fitting tightly before the final deadline.")}
                  className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-850 hover:border-amber-900 hover:bg-zinc-900/60 transition-all text-left text-[11px] font-mono text-zinc-300 hover:text-amber-400 flex flex-col justify-between h-14 cursor-pointer disabled:opacity-50"
                >
                  <span className="font-bold">⏰ AUTO-ALIGN OVERDUE</span>
                  <span className="text-[9px] text-zinc-500">Shift overdue work forward</span>
                </button>

                <button
                  type="button"
                  disabled={isRescheduling}
                  onClick={() => handleAIMicroReschedule("Tighten up the entire schedule. Compress timing so tasks are scheduled sequentially back-to-back with zero gaps between them.")}
                  className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-850 hover:border-rose-900 hover:bg-zinc-900/60 transition-all text-left text-[11px] font-mono text-zinc-300 hover:text-rose-400 flex flex-col justify-between h-14 cursor-pointer disabled:opacity-50"
                >
                  <span className="font-bold">⚡ COMPRESS CHRONOLOGY</span>
                  <span className="text-[9px] text-zinc-500">Eliminate empty wait slots</span>
                </button>

                <button
                  type="button"
                  disabled={isRescheduling}
                  onClick={() => handleAIMicroReschedule("Evenly distribute all incomplete tasks between the current time and the final deadline, allocating healthy buffer periods.")}
                  className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-850 hover:border-emerald-900 hover:bg-zinc-900/60 transition-all text-left text-[11px] font-mono text-zinc-300 hover:text-emerald-400 flex flex-col justify-between h-14 cursor-pointer disabled:opacity-50"
                >
                  <span className="font-bold">⚖️ EQUAL TIME SPREAD</span>
                  <span className="text-[9px] text-zinc-500">Balance out the execution load</span>
                </button>

                <button
                  type="button"
                  disabled={isRescheduling}
                  onClick={() => handleAIMicroReschedule("Reschedule the most high-urgency and critical tasks to start immediately first, spacing out lower-urgency items afterward.")}
                  className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-850 hover:border-purple-900 hover:bg-zinc-900/60 transition-all text-left text-[11px] font-mono text-zinc-300 hover:text-purple-400 flex flex-col justify-between h-14 cursor-pointer disabled:opacity-50"
                >
                  <span className="font-bold">🔥 HEAVY LOAD FIRST</span>
                  <span className="text-[9px] text-zinc-500">Settle high urgency phases up front</span>
                </button>
              </div>
            </div>

            {/* Manual directive override */}
            <div className="space-y-2">
              <label className="text-[9px] font-mono font-bold text-zinc-500 uppercase tracking-widest block">
                CUSTOM SCHEDULING DIRECTIVE
              </label>
              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  if (customInstruction.trim()) {
                    handleAIMicroReschedule(customInstruction);
                  }
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={customInstruction}
                  onChange={(e) => setCustomInstruction(e.target.value)}
                  placeholder="e.g., 'Reschedule tasks to start after 2:30 PM' or 'Insert 15m intervals between milestones'"
                  className="flex-1 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2 text-xs text-zinc-200 placeholder-zinc-650 focus:outline-none focus:border-rose-900 focus:ring-1 focus:ring-rose-900"
                  disabled={isRescheduling}
                />
                <button
                  type="submit"
                  disabled={isRescheduling || !customInstruction.trim()}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-500 disabled:bg-zinc-900 disabled:text-zinc-600 border border-transparent disabled:border-zinc-850 text-white font-mono font-bold text-xs rounded-xl tracking-wider uppercase transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                >
                  {isRescheduling ? (
                    <span className="animate-pulse">RECALCULATING...</span>
                  ) : (
                    <>
                      <span>APPLY</span>
                      <ArrowRight className="h-3 w-3" />
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Loading Indicator */}
            {isRescheduling && (
              <div className="p-4 bg-zinc-950/80 border border-zinc-850 rounded-xl text-center space-y-2">
                <div className="flex justify-center items-center gap-2">
                  <div className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-bounce [animation-delay:-0.3s]" />
                  <div className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-bounce [animation-delay:-0.15s]" />
                  <div className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-bounce" />
                </div>
                <div className="text-[10px] font-mono text-zinc-400 tracking-wider uppercase animate-pulse">
                  RE-ANCHORING CHRONOLOGICAL COORDINATES &bull; SYNCING ADVISOR PROTOCOLS
                </div>
              </div>
            )}

            {/* Error Output */}
            {rescheduleError && (
              <div className="p-3 bg-red-950/20 border border-red-900 rounded-xl flex items-center gap-2 text-xs text-red-400 font-mono">
                <AlertOctagon className="h-4 w-4 shrink-0" />
                <span>TACTICAL RECALCULATION TIMED OUT: {rescheduleError}</span>
              </div>
            )}

            {/* Coach Scheduling Briefing */}
            {briefing && (
              <div className={`p-4 rounded-xl border relative overflow-hidden backdrop-blur-sm ${
                coachId === 'sergeant' 
                  ? 'bg-rose-950/10 border-rose-900/60 text-zinc-300' 
                  : coachId === 'anxious'
                  ? 'bg-amber-950/10 border-amber-900/60 text-zinc-300'
                  : 'bg-purple-950/10 border-purple-900/60 text-zinc-300'
              }`}>
                <div className="flex items-center justify-between border-b border-zinc-900 pb-2 mb-2">
                  <span className="text-[9px] font-mono text-zinc-500 uppercase block">
                    SCHEDULING OUTCOME &bull; {briefing.strategy}
                  </span>
                  <span className={`text-[8px] font-mono font-bold px-1.5 py-0.5 rounded uppercase ${
                    coachId === 'sergeant'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-800'
                      : coachId === 'anxious'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-800'
                      : 'bg-purple-500/20 text-purple-300 border border-purple-800'
                  }`}>
                    {coachId === 'sergeant' ? 'Sergeant override' : coachId === 'anxious' ? 'Panic check' : 'Metric optimal'}
                  </span>
                </div>
                <p className="text-xs italic font-medium leading-relaxed font-sans">
                  "{briefing.text}"
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* View Switcher and Legend */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          {/* Active state switcher */}
          <div className="flex rounded-lg bg-zinc-950 p-1 border border-zinc-800">
            <button
              onClick={() => setViewType('timeline')}
              className={`px-3 py-1.5 text-xs font-mono font-bold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                viewType === 'timeline'
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-950/20'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <ListOrdered className="h-3.5 w-3.5" />
              CHRONO TIMELINE
            </button>
            <button
              onClick={() => setViewType('kanban')}
              className={`px-3 py-1.5 text-xs font-mono font-bold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                viewType === 'kanban'
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-950/20'
                  : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              KANBAN PIPELINE
            </button>
          </div>

          {/* Tactical Prioritization Switcher Button */}
          <button
            onClick={() => setSortPriority(!sortPriority)}
            className={`px-3 py-1.5 text-xs font-mono font-bold rounded-lg flex items-center gap-1.5 transition-all cursor-pointer border ${
              sortPriority
                ? 'bg-rose-950/50 border-rose-700 text-rose-300 font-extrabold shadow-lg shadow-rose-950/40 ring-1 ring-rose-500/20'
                : 'bg-zinc-950 border-zinc-800 text-zinc-500 hover:text-zinc-300 hover:border-zinc-700'
            }`}
            title="Sort tasks dynamically by calculated tactical priority weight (Urgency, Proximity, and Workload)"
          >
            <Zap className={`h-3.5 w-3.5 text-rose-500 ${sortPriority ? 'animate-bounce' : ''}`} />
            <span>{sortPriority ? 'TACTICAL RADAR: ACTIVE' : 'TACTICAL PRIORITIZATION'}</span>
          </button>
        </div>
        
        {/* Status indicator */}
        <div className="text-[11px] font-mono text-zinc-500 flex items-center gap-2">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-rose-500 animate-ping" />
          SYSTEM STATUS: PROXIMITY WARPING LIVE
        </div>
      </div>

      {/* Render selected view */}
      <div>
        {viewType === 'timeline' ? (
          <div
            className="relative pl-6 md:pl-8 border-l border-zinc-800 space-y-6"
          >
            {/* Ambient indicator line */}
            <div className="absolute top-0 bottom-0 left-[23px] w-px bg-gradient-to-b from-rose-500 via-amber-500 to-zinc-800 pointer-events-none" />

            {(() => {
              // Prepare tasks with original index preserved
              const timelineTasks = [...plan.tasks].map((task, originalIdx) => ({
                ...task,
                originalIdx
              }));

              if (sortPriority) {
                // Primary sorting parameter is priority score
                timelineTasks.sort((a, b) => {
                  if (a.completed && !b.completed) return 1;
                  if (!a.completed && b.completed) return -1;
                  return calculateTaskScore(b).score - calculateTaskScore(a).score;
                });
              }

              return timelineTasks.map((task) => {
                const style = getUrgencyClasses(task.urgency);
                const relativeTime = getRelativeTimeLabel(task.suggestedExecutionTime);
                const calc = calculateTaskScore(task);

                return (
                  <div
                    key={task.id}
                    className={`relative p-4 md:p-5 rounded-2xl border transition-all duration-300 ${
                      task.completed 
                        ? 'bg-zinc-950/40 border-zinc-900 text-zinc-500' 
                        : `${style.bg} ${style.border} hover:scale-[1.005] hover:shadow-xl`
                    }`}
                  >
                    {/* Absolute Timeline Bullet */}
                    <div className="absolute -left-[35px] md:-left-[43px] top-[22px] z-10">
                      <button
                        onClick={() => onToggleTask(task.id)}
                        className={`flex h-6 w-6 md:h-7 md:w-7 items-center justify-center rounded-full border transition-all duration-200 cursor-pointer ${
                          task.completed
                            ? 'bg-emerald-950 border-emerald-500 text-emerald-400'
                            : 'bg-zinc-950 border-zinc-700 text-zinc-400 hover:border-rose-500 hover:text-rose-400'
                        }`}
                      >
                        {task.completed ? (
                          <CheckCircle2 className="h-4 w-4 md:h-5 md:w-5" />
                        ) : (
                          <Circle className="h-4 w-4 md:h-5 md:w-5" />
                        )}
                      </button>
                    </div>

                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1 flex-1">
                        {/* Urgency and Time Badges */}
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                          <span className="text-zinc-500 font-extrabold uppercase">
                            PHASE {task.originalIdx + 1}
                          </span>
                          
                          <span className={`px-2 py-0.5 rounded border ${style.badge} font-bold text-[9px]`}>
                            {task.urgency}
                          </span>

                          <span className="flex items-center gap-1 text-zinc-400">
                            <Clock className="h-3 w-3 text-amber-500" />
                            Starts: {formatLocalTime(task.suggestedExecutionTime)}
                          </span>
                        </div>

                        {/* Description */}
                        <p className={`text-sm md:text-base font-medium leading-relaxed font-sans mt-1.5 cursor-pointer ${
                          task.completed ? 'line-through text-zinc-600 decoration-zinc-800' : 'text-zinc-100'
                        }`}
                        onClick={() => onToggleTask(task.id)}
                        >
                          {task.taskDescription}
                        </p>

                        {/* Tactical Priority Information Box */}
                        {!task.completed && (
                          <div className={`mt-2 px-3 py-1.5 rounded-lg border font-mono text-[9px] flex flex-wrap items-center gap-x-3 gap-y-1 ${calc.rankColor}`}>
                            <span className="flex items-center gap-1 font-extrabold uppercase text-amber-400">
                              <Zap className="h-3 w-3 animate-pulse text-yellow-500" />
                              Intel Prioritization Score: {calc.score} [{calc.rank}]
                            </span>
                            <span className="text-zinc-500 font-semibold">•</span>
                            <span className="text-zinc-400">
                              Urg: {calc.factors.urgency} | Clock Prox: {calc.factors.proximity} | Est Effort: {calc.factors.effort}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Operational Countdown Stats */}
                      <div className="flex items-center gap-4 border-t md:border-t-0 border-zinc-850 pt-2.5 md:pt-0 shrink-0 justify-between md:justify-end">
                        <div className="text-left md:text-right font-mono">
                          <div className="text-[9px] text-zinc-500 uppercase">DURATION</div>
                          <div className="text-zinc-200 font-bold text-xs">{task.estimatedMinutes} MINUTES</div>
                        </div>

                        <div className="h-8 w-px bg-zinc-800 hidden md:block" />

                        <div className="font-mono text-left md:text-right">
                          <div className="text-[9px] text-zinc-500 uppercase">SUBSTAGE DISPATCH</div>
                          <div className={`text-xs font-semibold ${relativeTime.isOverdue && !task.completed ? 'text-rose-500 animate-pulse' : 'text-orange-400'}`}>
                            {task.completed ? 'SOLVED' : relativeTime.text}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        ) : (
          /* Kanban state view */
          <div
            className="grid grid-cols-1 md:grid-cols-3 gap-5"
          >
            {Object.entries(kanbanColumns).map(([key, col]) => (
              <div 
                key={key} 
                className={`rounded-2xl border border-zinc-800 p-4 border-t-2 ${col.color} flex flex-col h-full min-h-[300px]`}
              >
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-zinc-850">
                  <div className="flex items-center gap-2 font-mono text-xs font-black text-zinc-300 uppercase">
                    {col.icon}
                    <span>{col.title}</span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-950 text-zinc-500 border border-zinc-900 font-bold">
                    {col.tasks.length}
                  </span>
                </div>

                <div className="space-y-3 flex-1 overflow-y-auto">
                  {col.tasks.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-6 text-zinc-600 border border-dashed border-zinc-850 rounded-xl">
                      <Zap className="h-6 w-6 text-zinc-800 mb-2" />
                      <div className="text-[10px] font-mono uppercase">Column Cleared</div>
                    </div>
                  ) : (
                    col.tasks.map((task) => {
                      const style = getUrgencyClasses(task.urgency);
                      const relativeTime = getRelativeTimeLabel(task.suggestedExecutionTime);
                      const calc = calculateTaskScore(task);

                      return (
                        <div
                          key={task.id}
                          className={`p-3.5 rounded-xl border bg-zinc-950 font-mono text-xs space-y-3 transition-all duration-200 hover:border-zinc-700 ${
                            task.completed ? 'opacity-65 text-zinc-600' : ''
                          }`}
                        >
                          <div className="flex justify-between items-start gap-2">
                            <span className={`px-1.5 py-0.5 rounded text-[9px] border ${style.badge}`}>
                              {task.urgency}
                            </span>
                            <span className="text-zinc-500 text-[10px]">
                              ⏱️ {task.estimatedMinutes}m
                            </span>
                          </div>

                          <p className={`text-xs font-sans font-medium text-zinc-200 leading-relaxed cursor-pointer ${
                            task.completed ? 'line-through text-zinc-650' : ''
                          }`}
                          onClick={() => onToggleTask(task.id)}
                          >
                            {task.taskDescription}
                          </p>

                          {/* Tactical Prioritization badge for Kanban card */}
                          {!task.completed && (
                            <div className={`p-1.5 rounded border text-[8px] leading-tight font-mono ${calc.rankColor}`}>
                              <div className="font-extrabold uppercase text-[7px] text-amber-400">PRIORITY {calc.rank} (Score: {calc.score})</div>
                              <div className="text-zinc-500 text-[6.5px]">Prox: {calc.factors.proximity} | Workload: {calc.factors.effort}</div>
                            </div>
                          )}

                          <div className="pt-2 border-t border-zinc-900 flex justify-between items-center text-[9px] text-zinc-500">
                            <div>
                              DISPATCH: {formatLocalTime(task.suggestedExecutionTime)}
                            </div>
                            <button
                              onClick={() => onToggleTask(task.id)}
                              className={`px-2 py-0.5 rounded border transition-colors cursor-pointer text-[8px] font-bold ${
                                task.completed
                                  ? 'bg-emerald-950 text-emerald-400 border-emerald-900'
                                  : 'bg-zinc-900 text-rose-400 border-zinc-800 hover:border-rose-800'
                              }`}
                            >
                              {task.completed ? 'COMPLETED' : 'RESOLVE'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
