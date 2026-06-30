import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  Flame, 
  Award, 
  Plus, 
  Trash2, 
  CheckSquare, 
  Square, 
  Target, 
  TrendingUp, 
  Calendar, 
  UserCheck, 
  Brain,
  AlertTriangle,
  Loader2,
  CalendarDays,
  Zap,
  ArrowRight
} from 'lucide-react';
import { StrategicGoal, Habit } from '../types';

interface GoalHabitTrackerProps {
  coachId: string;
}

interface AIHabitBriefing {
  disciplineScore: number;
  coachQuote: string;
  tacticalAdvice: string;
  assessmentLabel: string;
}

export default function GoalHabitTracker({ coachId }: GoalHabitTrackerProps) {
  // Goals State
  const [goals, setGoals] = useState<StrategicGoal[]>(() => {
    const saved = localStorage.getItem('last_minute_saver_goals');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return [
      {
        id: "g-1",
        title: "Deploy V2 Alpha Codebase",
        timeframe: "WEEKLY" as const,
        targetMetrics: "100% production-ready deployment on Cloud Run",
        category: "CODE",
        completed: false,
        createdAt: new Date().toISOString()
      },
      {
        id: "g-2",
        title: "Maintain Focus Conditioning",
        timeframe: "MONTHLY" as const,
        targetMetrics: "90% habit execution compliance rate",
        category: "MINDSET",
        completed: false,
        createdAt: new Date().toISOString()
      }
    ];
  });

  // Habits State
  const [habits, setHabits] = useState<Habit[]>(() => {
    const saved = localStorage.getItem('last_minute_saver_habits');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    // Pre-populate a couple of demo habits
    const todayStr = new Date().toISOString().split('T')[0];
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    return [
      {
        id: "h-1",
        title: "2-Hour Deep Code Blitz",
        frequency: "DAILY",
        streak: 2,
        completedDays: [yesterdayStr, todayStr],
        createdAt: new Date().toISOString(),
        linkedGoalId: "g-1"
      },
      {
        id: "h-2",
        title: "15-Min Retrospective Briefing",
        frequency: "DAILY",
        streak: 1,
        completedDays: [todayStr],
        createdAt: new Date().toISOString(),
        linkedGoalId: "g-2"
      }
    ];
  });

  // Form states - Goal
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTimeframe, setGoalTimeframe] = useState<'WEEKLY' | 'MONTHLY' | 'QUARTERLY'>('WEEKLY');
  const [goalMetrics, setGoalMetrics] = useState('');
  const [goalCategory, setGoalCategory] = useState('CODE');

  // Form states - Habit
  const [habitTitle, setHabitTitle] = useState('');
  const [habitFrequency, setHabitFrequency] = useState('DAILY');
  const [habitLinkedGoal, setHabitLinkedGoal] = useState('');

  // AI Briefing State
  const [briefing, setBriefing] = useState<AIHabitBriefing | null>(() => {
    const cached = localStorage.getItem(`habit_briefing_${coachId}`);
    if (cached) {
      try { return JSON.parse(cached); } catch (e) {}
    }
    return null;
  });
  const [isLoadingBriefing, setIsLoadingBriefing] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  // Sync state with LocalStorage
  useEffect(() => {
    localStorage.setItem('last_minute_saver_goals', JSON.stringify(goals));
  }, [goals]);

  useEffect(() => {
    localStorage.setItem('last_minute_saver_habits', JSON.stringify(habits));
  }, [habits]);

  // Reactive listener for voice mutations
  useEffect(() => {
    const handleUpdate = () => {
      const savedGoals = localStorage.getItem('last_minute_saver_goals');
      if (savedGoals) {
        try { setGoals(JSON.parse(savedGoals)); } catch (e) {}
      }
      const savedHabits = localStorage.getItem('last_minute_saver_habits');
      if (savedHabits) {
        try { setHabits(JSON.parse(savedHabits)); } catch (e) {}
      }
    };
    window.addEventListener('app-state-updated', handleUpdate);
    return () => window.removeEventListener('app-state-updated', handleUpdate);
  }, []);

  // Recalculate streak whenever completedDays list is modified
  const calculateStreak = (completedDays: string[]): number => {
    if (!completedDays || completedDays.length === 0) return 0;
    
    // Convert to unique sorted list of date strings descending
    const sortedDates = [...new Set(completedDays)].sort((a, b) => b.localeCompare(a));
    
    const todayStr = new Date().toISOString().split('T')[0];
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    // If today or yesterday is completed, we have an active streak. Otherwise, streak is 0.
    const hasToday = sortedDates.includes(todayStr);
    const hasYesterday = sortedDates.includes(yesterdayStr);

    if (!hasToday && !hasYesterday) return 0;

    let currentStreak = 0;
    let checkDate = hasToday ? new Date() : yesterday;

    while (true) {
      const checkStr = checkDate.toISOString().split('T')[0];
      if (sortedDates.includes(checkStr)) {
        currentStreak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }

    return currentStreak;
  };

  // Generate date list for the last 7 days to display the check grid
  const getLast7Days = () => {
    const list = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      list.push({
        dateStr: d.toISOString().split('T')[0],
        dayName: d.toLocaleDateString('en-US', { weekday: 'narrow' }),
        dayNum: d.getDate(),
        isToday: i === 0
      });
    }
    return list;
  };

  const daysList = getLast7Days();

  // Create Goal
  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;

    const newGoal: StrategicGoal = {
      id: `g-${Date.now()}`,
      title: goalTitle,
      timeframe: goalTimeframe,
      targetMetrics: goalMetrics || "N/A",
      category: goalCategory,
      completed: false,
      createdAt: new Date().toISOString()
    };

    setGoals([...goals, newGoal]);
    setGoalTitle('');
    setGoalMetrics('');
  };

  // Toggle Goal completed
  const handleToggleGoal = (id: string) => {
    setGoals(prev => prev.map(g => {
      if (g.id === id) {
        return { ...g, completed: !g.completed };
      }
      return g;
    }));
  };

  // Delete Goal
  const handleDeleteGoal = (id: string) => {
    setGoals(prev => prev.filter(g => g.id !== id));
    // Unlink any habits linked to this goal
    setHabits(prev => prev.map(h => {
      if (h.linkedGoalId === id) {
        return { ...h, linkedGoalId: undefined };
      }
      return h;
    }));
  };

  // Create Habit
  const handleCreateHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitTitle.trim()) return;

    const newHabit: Habit = {
      id: `h-${Date.now()}`,
      title: habitTitle,
      frequency: habitFrequency,
      streak: 0,
      completedDays: [],
      createdAt: new Date().toISOString(),
      linkedGoalId: habitLinkedGoal || undefined
    };

    setHabits([...habits, newHabit]);
    setHabitTitle('');
    setHabitLinkedGoal('');
  };

  // Toggle custom date in completedDays for a Habit
  const handleToggleHabitDay = (habitId: string, dateStr: string) => {
    setHabits(prev => prev.map(h => {
      if (h.id === habitId) {
        let updatedDays = [...h.completedDays];
        if (updatedDays.includes(dateStr)) {
          updatedDays = updatedDays.filter(d => d !== dateStr);
        } else {
          updatedDays.push(dateStr);
        }
        const newStreak = calculateStreak(updatedDays);
        return {
          ...h,
          completedDays: updatedDays,
          streak: newStreak
        };
      }
      return h;
    }));
  };

  // Delete Habit
  const handleDeleteHabit = (id: string) => {
    setHabits(prev => prev.filter(h => h.id !== id));
  };

  // Request AI Habit Briefing Advice
  const fetchHabitBriefing = async () => {
    setIsLoadingBriefing(true);
    setBriefingError(null);

    try {
      const response = await fetch('/api/habit-feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          goals,
          habits,
          coachId
        })
      });

      if (!response.ok) {
        let errStr = "Failed to communicate with advisor protocol.";
        try {
          const detail = await response.json();
          if (detail && detail.error) errStr = detail.error;
        } catch (e) {}
        throw new Error(errStr);
      }

      const data: AIHabitBriefing = await response.json();
      setBriefing(data);
      localStorage.setItem(`habit_briefing_${coachId}`, JSON.stringify(data));
    } catch (err: any) {
      console.error(err);
      setBriefingError(err.message || "Inter-system sync error.");
    } finally {
      setIsLoadingBriefing(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Upper AI Tactical Alignment / Motivation banner */}
      <div id="ai-habit-tactical-banner" className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 md:p-6 backdrop-blur-md relative overflow-hidden">
        <div className="absolute top-0 right-0 h-32 w-32 bg-rose-500/5 rounded-full blur-2xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-zinc-850 pb-4 mb-4">
          <div>
            <span className="text-[10px] font-mono font-black text-rose-500 uppercase tracking-widest flex items-center gap-1.5 mb-1">
              <Brain className="h-3.5 w-3.5 animate-pulse" />
              Strategic Alignment Core
            </span>
            <h3 className="text-lg font-bold text-zinc-100">
              Personalized Strategic Performance Diagnostic
            </h3>
            <p className="text-xs text-zinc-400">
              Analyze long-term goals and daily habit loops using active AI coaching algorithms.
            </p>
          </div>
          
          <button
            type="button"
            onClick={fetchHabitBriefing}
            disabled={isLoadingBriefing}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-900 disabled:text-zinc-600 border border-transparent disabled:border-zinc-800 text-zinc-950 font-mono font-black text-xs rounded-xl tracking-wider uppercase transition-all flex items-center gap-1.5 shrink-0 shadow-lg shadow-amber-500/5 cursor-pointer"
          >
            {isLoadingBriefing ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>DIAGNOSING STREAKS...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3 w-3" />
                <span>GENERATE STRATEGIC BRIEFING</span>
              </>
            )}
          </button>
        </div>

        {/* AI Briefing Results */}
        {isLoadingBriefing && (
          <div className="py-6 flex flex-col items-center justify-center space-y-2 text-xs font-mono text-amber-500 uppercase tracking-widest animate-pulse">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>CALCULATING COGNITIVE MOMENTUM...</span>
          </div>
        )}

        {briefingError && (
          <div className="p-4 bg-red-950/20 border border-red-900 rounded-xl flex items-start gap-3 text-xs text-red-400 font-mono">
            <AlertTriangle className="h-4 w-4 mt-0.5" />
            <div>
              <span className="font-bold">ADVISOR CONNECTION DOWN:</span>
              <p className="text-red-300 mt-1">{briefingError}</p>
            </div>
          </div>
        )}

        {briefing && !isLoadingBriefing && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch animate-fadeIn">
            {/* Discipline Score Bar */}
            <div className="md:col-span-4 p-4 bg-zinc-950 border border-zinc-850 rounded-xl flex flex-col justify-between space-y-4">
              <div>
                <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest block mb-1">
                  TACTICAL COMPLIANCE SCORE
                </span>
                <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border inline-block uppercase ${
                  briefing.disciplineScore >= 8 
                    ? 'text-emerald-450 bg-emerald-950/20 border-emerald-950' 
                    : briefing.disciplineScore >= 5
                    ? 'text-amber-450 bg-amber-950/20 border-amber-950'
                    : 'text-rose-450 bg-rose-950/20 border-rose-950 animate-pulse'
                }`}>
                  {briefing.assessmentLabel}
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-baseline font-mono text-xs text-zinc-300 font-bold">
                  <span>DISCIPLINE LEVEL</span>
                  <span className="text-lg text-amber-500 font-black">{briefing.disciplineScore} / 10</span>
                </div>
                <div className="h-2 w-full bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
                  <div 
                    className={`h-full rounded-full transition-all duration-500 ${
                      briefing.disciplineScore >= 8 ? 'bg-emerald-500' : briefing.disciplineScore >= 5 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                    style={{ width: `${briefing.disciplineScore * 10}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Coach Quote & Advice */}
            <div className="md:col-span-8 flex flex-col justify-between space-y-4">
              <div className="relative p-4 bg-zinc-950 border border-zinc-850 rounded-xl">
                <span className="absolute -top-3 left-3 text-[42px] font-serif leading-none text-zinc-800 select-none">“</span>
                <p className="text-xs text-zinc-200 italic leading-relaxed relative z-10 pl-2">
                  {briefing.coachQuote}
                </p>
              </div>

              <div className="p-3 bg-zinc-900/80 border border-zinc-850 rounded-xl flex items-start gap-2.5">
                <Zap className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5 animate-pulse" />
                <div className="space-y-0.5">
                  <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest block">TACTICAL RE-ROUTE ORDER</span>
                  <p className="text-[11px] text-zinc-300 font-mono leading-relaxed">{briefing.tacticalAdvice}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {!briefing && !isLoadingBriefing && (
          <div className="p-6 bg-zinc-950/40 border border-dashed border-zinc-800 rounded-xl text-center space-y-2">
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              Analyze your current strategic alignment. The selected coach will analyze compliance rates, active streaks, and goal statuses to output a live critique.
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left column: Strategic Goals Page Section */}
        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 md:p-6 space-y-4">
            
            <div className="flex items-center justify-between border-b border-zinc-850 pb-3">
              <h4 className="text-xs font-mono font-black text-zinc-300 tracking-wider uppercase flex items-center gap-1.5">
                <Target className="h-4 w-4 text-rose-500" />
                Strategic Objectives
              </h4>
              <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-zinc-950 text-rose-400 border border-rose-950 font-black">
                LONG-TERM TARGETS
              </span>
            </div>

            {/* Create Goal Form */}
            <form onSubmit={handleCreateGoal} className="p-4 bg-zinc-950 rounded-xl border border-zinc-850 space-y-3">
              <span className="text-[9px] font-mono font-bold text-zinc-500 uppercase tracking-widest block">
                COMMISSION NEW OBJECTIVE
              </span>

              <div className="space-y-2">
                <input
                  type="text"
                  required
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Objective (e.g. Finish research dissertation, Learn Rust syntax)"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-rose-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="text-[8px] font-mono text-zinc-500 uppercase tracking-widest block mb-1">Timeframe</label>
                  <select
                    value={goalTimeframe}
                    onChange={(e: any) => setGoalTimeframe(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-300 focus:outline-none"
                  >
                    <option value="WEEKLY">WEEKLY</option>
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="QUARTERLY">QUARTERLY</option>
                  </select>
                </div>

                <div>
                  <label className="text-[8px] font-mono text-zinc-500 uppercase tracking-widest block mb-1">Sector Category</label>
                  <select
                    value={goalCategory}
                    onChange={(e) => setGoalCategory(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-300 focus:outline-none"
                  >
                    <option value="CODE">CODE</option>
                    <option value="FITNESS">FITNESS</option>
                    <option value="ACADEMIC">ACADEMIC</option>
                    <option value="MINDSET">MINDSET</option>
                    <option value="CAREER">CAREER</option>
                  </select>
                </div>

                <div className="sm:col-span-1 flex items-end">
                  <button
                    type="submit"
                    className="w-full py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-mono font-black text-xs rounded-lg tracking-wider uppercase transition-colors cursor-pointer flex items-center justify-center gap-1"
                  >
                    <Plus className="h-3 w-3" />
                    <span>LAUNCH</span>
                  </button>
                </div>
              </div>

              <div>
                <input
                  type="text"
                  value={goalMetrics}
                  onChange={(e) => setGoalMetrics(e.target.value)}
                  placeholder="Target Metrics (e.g. Write 5,000 words, hit 15 deep focus hours)"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-rose-900"
                />
              </div>
            </form>

            {/* List Goals */}
            <div className="space-y-2.5">
              {goals.length === 0 ? (
                <p className="text-center py-4 font-mono text-xs text-zinc-600">
                  No active objectives in current database sector.
                </p>
              ) : (
                goals.map(goal => {
                  const linkedHabitsCount = habits.filter(h => h.linkedGoalId === goal.id).length;
                  return (
                    <div 
                      key={goal.id}
                      className={`p-3.5 rounded-xl border transition-all ${
                        goal.completed 
                          ? 'bg-zinc-950/20 border-emerald-950/40 opacity-70' 
                          : 'bg-zinc-950 border-zinc-850'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => handleToggleGoal(goal.id)}
                            className="p-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-emerald-400 transition-colors mt-0.5 cursor-pointer"
                          >
                            {goal.completed ? (
                              <CheckSquare className="h-4 w-4 text-emerald-500" />
                            ) : (
                              <Square className="h-4 w-4 text-zinc-600" />
                            )}
                          </button>
                          
                          <div>
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <span className="text-[9px] font-mono text-zinc-500">ID: {goal.id}</span>
                              <span className="text-[9px] font-mono px-1.5 py-0.2 rounded border border-zinc-800 bg-zinc-900 text-zinc-400">
                                {goal.timeframe}
                              </span>
                              <span className="text-[9px] font-mono px-1.5 py-0.2 rounded border border-rose-950/40 bg-rose-950/10 text-rose-400">
                                {goal.category}
                              </span>
                            </div>

                            <p className={`text-xs font-bold leading-snug font-sans ${goal.completed ? 'line-through text-zinc-650' : 'text-zinc-200'}`}>
                              {goal.title}
                            </p>
                            
                            <p className="text-[10px] text-zinc-500 font-mono mt-1 flex items-center gap-1.5">
                              <TrendingUp className="h-3 w-3 text-amber-500" />
                              <span>METRICS: {goal.targetMetrics}</span>
                            </p>
                            
                            <span className="text-[9px] font-mono text-zinc-500 block mt-1.5">
                              Linked battle drills: <strong className="text-zinc-300">{linkedHabitsCount} active</strong>
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteGoal(goal.id)}
                          className="p-1.5 rounded text-zinc-600 hover:text-rose-450 hover:bg-zinc-900 transition-colors cursor-pointer shrink-0"
                          title="Delete objective"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

          </div>
        </div>

        {/* Right column: Daily Habits Page Section */}
        <div className="lg:col-span-6 space-y-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 md:p-6 space-y-4">
            
            <div className="flex items-center justify-between border-b border-zinc-850 pb-3">
              <h4 className="text-xs font-mono font-black text-zinc-300 tracking-wider uppercase flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-amber-500" />
                Habit Conditioning
              </h4>
              <span className="text-[9px] font-mono px-2 py-0.5 rounded bg-zinc-950 text-amber-400 border border-amber-950 font-black">
                RECURRING DRILLS
              </span>
            </div>

            {/* Create Habit Form */}
            <form onSubmit={handleCreateHabit} className="p-4 bg-zinc-950 rounded-xl border border-zinc-850 space-y-3">
              <span className="text-[9px] font-mono font-bold text-zinc-500 uppercase tracking-widest block">
                COMMISSION HABIT TRAINING
              </span>

              <div className="space-y-2">
                <input
                  type="text"
                  required
                  value={habitTitle}
                  onChange={(e) => setHabitTitle(e.target.value)}
                  placeholder="Habit Name (e.g. Write code daily, Gym work)"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-amber-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="text-[8px] font-mono text-zinc-500 uppercase tracking-widest block mb-1">Target</label>
                  <select
                    value={habitFrequency}
                    onChange={(e) => setHabitFrequency(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-300 focus:outline-none"
                  >
                    <option value="DAILY">DAILY</option>
                    <option value="3X_WEEK">3X / WEEK</option>
                    <option value="5X_WEEK">5X / WEEK</option>
                    <option value="WEEKENDS">WEEKENDS</option>
                  </select>
                </div>

                <div>
                  <label className="text-[8px] font-mono text-zinc-500 uppercase tracking-widest block mb-1">Link to Goal</label>
                  <select
                    value={habitLinkedGoal}
                    onChange={(e) => setHabitLinkedGoal(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-xs text-zinc-300 focus:outline-none"
                  >
                    <option value="">(UNLINKED)</option>
                    {goals.map(g => (
                      <option key={g.id} value={g.id}>{g.title.slice(0, 20)}...</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full py-1.5 bg-amber-600 hover:bg-amber-500 text-zinc-950 font-mono font-black text-xs rounded-lg tracking-wider uppercase transition-colors cursor-pointer flex items-center justify-center gap-1"
                  >
                    <Plus className="h-3 w-3 text-zinc-950" />
                    <span>DRILL</span>
                  </button>
                </div>
              </div>
            </form>

            {/* List Habits with 7-Day Matrix */}
            <div className="space-y-3.5">
              {habits.length === 0 ? (
                <p className="text-center py-4 font-mono text-xs text-zinc-600">
                  No active training loops established.
                </p>
              ) : (
                habits.map(habit => {
                  const linkedGoal = goals.find(g => g.id === habit.linkedGoalId);
                  
                  return (
                    <div 
                      key={habit.id}
                      className="p-4 rounded-xl border border-zinc-850 bg-zinc-950/80 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-xs font-extrabold text-zinc-100 font-sans flex items-center gap-1.5 flex-wrap">
                            {habit.title}
                            {habit.streak > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[9.5px] font-mono font-black text-orange-400 bg-orange-950/30 px-1.5 py-0.2 rounded border border-orange-950/80 animate-pulse">
                                <Flame className="h-3 w-3 text-orange-500 fill-orange-500" />
                                {habit.streak} DAY STREAK
                              </span>
                            )}
                          </p>
                          
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[9px] font-mono text-zinc-500">FREQ: {habit.frequency}</span>
                            {linkedGoal && (
                              <span className="text-[9px] font-mono text-zinc-550 flex items-center gap-0.5">
                                <Target className="h-2.5 w-2.5 text-rose-500" />
                                LINKED: {linkedGoal.title.slice(0, 18)}...
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteHabit(habit.id)}
                          className="p-1 rounded text-zinc-600 hover:text-rose-450 hover:bg-zinc-900 transition-colors cursor-pointer shrink-0"
                          title="Delete habit"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {/* 7-Day Completion Grid Block */}
                      <div className="bg-zinc-950 border border-zinc-900 p-2.5 rounded-xl">
                        <span className="text-[8px] font-mono font-bold text-zinc-600 uppercase tracking-widest block mb-2">
                          7-DAY RETROSPECTIVE COMPLIANCE GRID
                        </span>

                        <div className="grid grid-cols-7 gap-1">
                          {daysList.map((day) => {
                            const isCompleted = habit.completedDays.includes(day.dateStr);
                            return (
                              <button
                                key={day.dateStr}
                                type="button"
                                onClick={() => handleToggleHabitDay(habit.id, day.dateStr)}
                                className={`flex flex-col items-center p-1.5 rounded-lg border transition-all cursor-pointer ${
                                  isCompleted 
                                    ? 'bg-amber-950/30 border-amber-800 text-amber-300' 
                                    : 'bg-zinc-900/40 border-zinc-900 hover:border-zinc-800 text-zinc-500'
                                }`}
                              >
                                <span className="text-[8px] font-mono font-bold uppercase block">{day.dayName}</span>
                                <span className="text-[10px] font-mono font-black block mt-0.5">{day.dayNum}</span>
                                <div className={`h-1 w-1 rounded-full mt-1.5 ${
                                  isCompleted ? 'bg-amber-500 animate-pulse' : 'bg-transparent'
                                }`} />
                              </button>
                            );
                          })}
                        </div>
                      </div>

                    </div>
                  );
                })
              )}
            </div>

          </div>
        </div>

      </div>

    </div>
  );
}
