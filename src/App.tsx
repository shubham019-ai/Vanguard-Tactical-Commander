import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  Trash2, 
  Archive, 
  CheckSquare, 
  Square, 
  Hourglass, 
  TrendingUp, 
  Play, 
  Sparkles, 
  RotateCcw,
  Compass,
  AlertOctagon,
  Flame,
  Award,
  Zap,
  Target,
  Bell,
  Loader2
} from 'lucide-react';
import DashboardHeader from './components/DashboardHeader';
import DeadlineInput from './components/DeadlineInput';
import PlanTimeline from './components/PlanTimeline';
import SergeantBriefing from './components/SergeantBriefing';
import ProductivityRecommendations from './components/ProductivityRecommendations';
import GoalHabitTracker from './components/GoalHabitTracker';
import ContextReminderModule from './components/ContextReminderModule';
import VoiceAssistant from './components/VoiceAssistant';
import AuthScreen from './components/AuthScreen';
import { DeadlinePlan, Subtask } from './types';

import { PERSONALITIES, formatLocalTime } from './utils';

// Some high-intensity pre-loaded initial state (our simulated database) to give users an immediate playground
const INITIAL_PLANS: DeadlinePlan[] = [
  {
    id: "demo-plan-1",
    deadlineTitle: "5-Page Case Study due at 9:00 PM",
    finalDueDate: new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString(), // 18 hours from now
    originalPrompt: "Draft a 5-page business analysis case study due tomorrow night.",
    createdAt: new Date().toISOString(),
    isArchived: false,
    tasks: [
      {
        id: "task-1-1",
        taskDescription: "Perform deep domain research, pull quantitative market data, and draft structured outline.",
        estimatedMinutes: 60,
        urgency: "HIGH",
        suggestedExecutionTime: new Date(Date.now() + 10 * 60 * 1000).toISOString(), // 10 minutes from now
        completed: false
      },
      {
        id: "task-1-2",
        taskDescription: "Draft core section 1 (Executive Summary) and section 2 (Strategic Analysis Frameworks).",
        estimatedMinutes: 120,
        urgency: "MEDIUM",
        suggestedExecutionTime: new Date(Date.now() + 120 * 60 * 1000).toISOString(),
        completed: false
      },
      {
        id: "task-1-3",
        taskDescription: "Synthesize closing financial strategies, format source bibliography, and run final grammatical audit.",
        estimatedMinutes: 90,
        urgency: "LOW",
        suggestedExecutionTime: new Date(Date.now() + 360 * 60 * 1000).toISOString(),
        completed: false
      }
    ]
  }
];

export default function App() {
  // Authentication states
  const [userToken, setUserToken] = useState<string | null>(() => localStorage.getItem('last_minute_saver_auth_token'));
  const [userId, setUserId] = useState<string | null>(() => localStorage.getItem('last_minute_saver_user_id'));
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isVerifyingSession, setIsVerifyingSession] = useState<boolean>(!!userToken);

  const [plans, setPlans] = useState<DeadlinePlan[]>(() => {
    const saved = localStorage.getItem('last_minute_saver_plans');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Error loading saved goals/plans:', e);
      }
    }
    return [];
  });

  const [activePlanId, setActivePlanId] = useState<string>(() => {
    return plans.length > 0 ? plans[0].id : '';
  });

  const [selectedCoachId, setSelectedCoachId] = useState<string>('sergeant');
  const [activePage, setActivePage] = useState<'interceptor' | 'tracker' | 'reminders'>('interceptor');
  const [isLoadingPlan, setIsLoadingPlan] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [dbSortMode, setDbSortMode] = useState<'input' | 'priority'>('input');

  // Calculates priority details for each deadline plan/objective
  const getPlanPriorityDetails = (p: DeadlinePlan) => {
    const isCompleted = p.tasks.length > 0 && p.tasks.every(t => t.completed);
    if (isCompleted) {
      return {
        score: -100, // Highly deprioritized as it is fully finalized
        level: 'COMPLETED',
        labelColor: 'text-emerald-400 border-emerald-950 bg-emerald-950/20',
        isCompleted: true
      };
    }

    let score = 0;
    const now = new Date();
    const dueDate = new Date(p.finalDueDate);
    const isOverdue = dueDate < now;

    // Proportion 1: Proximity to Deadline (weight 50)
    if (isOverdue) {
      const hasIncomplete = p.tasks.some(t => !t.completed);
      score += hasIncomplete ? 50 : 5; // urgent if incomplete
    } else {
      const msLeft = dueDate.getTime() - now.getTime();
      const hoursLeft = msLeft / (1000 * 60 * 60);
      if (hoursLeft < 3) {
        score += 48;
      } else if (hoursLeft < 12) {
        score += 35;
      } else if (hoursLeft < 24) {
        score += 22;
      } else if (hoursLeft < 72) {
        score += 12;
      } else {
        score += 4;
      }
    }

    // Proportion 2: Unresolved Subtask pressure (weight 25)
    const incompleteTasks = p.tasks.filter(t => !t.completed);
    const hasHighUrgency = p.tasks.some(t => t.urgency === 'HIGH' && !t.completed);
    if (hasHighUrgency) {
      score += 25;
    } else {
      const hasMediumUrgency = p.tasks.some(t => t.urgency === 'MEDIUM' && !t.completed);
      if (hasMediumUrgency) {
        score += 15;
      }
    }

    // Proportion 3: Completion percentage (weight 25)
    if (p.tasks.length > 0) {
      const incompleteRatio = incompleteTasks.length / p.tasks.length;
      score += Math.round(incompleteRatio * 25);
    }

    let level = 'ROUTINE';
    let labelColor = 'text-green-500 border-green-950 bg-green-950/20';
    if (score >= 75) {
      level = 'ALPHA DIRECTIVE';
      labelColor = 'text-rose-400 border-rose-950 bg-rose-500/10 animate-pulse';
    } else if (score >= 50) {
      level = 'BRAVO FORCE';
      labelColor = 'text-amber-450 border-amber-950 bg-amber-500/10';
    } else if (score >= 25) {
      level = 'CHARLIE RADAR';
      labelColor = 'text-yellow-550 border-yellow-950 bg-yellow-500/5';
    }

    return { score, level, labelColor, isCompleted: false };
  };

  // Sync with local storage and select active plan
  useEffect(() => {
    if (plans.length > 0) {
      localStorage.setItem('last_minute_saver_plans', JSON.stringify(plans));
      if (!activePlanId) {
        setActivePlanId(plans[0].id);
      }
    }
  }, [plans, activePlanId]);

  // Verify session on mount
  useEffect(() => {
    const verifySession = async () => {
      if (!userToken) {
        setIsVerifyingSession(false);
        return;
      }

      try {
        const response = await fetch('/api/auth/me', {
          headers: {
            'Authorization': `Bearer ${userToken}`
          }
        });

        if (!response.ok) {
          throw new Error('Invalid session');
        }

        const resData = await response.json();
        setUserId(resData.userId);
        setIsAuthenticated(true);
        
        const { data } = resData;
        if (data) {
          if (data.plans) localStorage.setItem('last_minute_saver_plans', JSON.stringify(data.plans));
          if (data.goals) localStorage.setItem('last_minute_saver_goals', JSON.stringify(data.goals));
          if (data.habits) localStorage.setItem('last_minute_saver_habits', JSON.stringify(data.habits));
          if (data.locationPresets) localStorage.setItem('last_minute_saver_location_presets', JSON.stringify(data.locationPresets));
          if (data.reminders) localStorage.setItem('last_minute_saver_reminders', JSON.stringify(data.reminders));
          if (data.voiceHistory) localStorage.setItem('last_minute_saver_voice_history', JSON.stringify(data.voiceHistory));
          if (data.voiceMuted !== undefined) localStorage.setItem('last_minute_saver_voice_muted', String(data.voiceMuted));
          
          if (data.plans) {
            setPlans(data.plans);
            if (data.plans.length > 0) setActivePlanId(data.plans[0].id);
          }
          if (data.selectedCoachId) setSelectedCoachId(data.selectedCoachId);
          if (data.activePage) setActivePage(data.activePage);
        }

        window.dispatchEvent(new CustomEvent('app-state-updated'));

      } catch (err) {
        console.warn('[Auth] Session verification failed, clearing credentials:', err);
        localStorage.removeItem('last_minute_saver_auth_token');
        localStorage.removeItem('last_minute_saver_user_id');
        setUserToken(null);
        setUserId(null);
        setIsAuthenticated(false);
      } finally {
        setIsVerifyingSession(false);
      }
    };

    verifySession();
  }, []);

  // Handle successful login or registration
  const handleLoginSuccess = (loggedInUserId: string, token: string, data: any) => {
    localStorage.setItem('last_minute_saver_auth_token', token);
    localStorage.setItem('last_minute_saver_user_id', loggedInUserId);
    
    setUserToken(token);
    setUserId(loggedInUserId);
    setIsAuthenticated(true);

    if (data) {
      if (data.plans) localStorage.setItem('last_minute_saver_plans', JSON.stringify(data.plans));
      if (data.goals) localStorage.setItem('last_minute_saver_goals', JSON.stringify(data.goals));
      if (data.habits) localStorage.setItem('last_minute_saver_habits', JSON.stringify(data.habits));
      if (data.locationPresets) localStorage.setItem('last_minute_saver_location_presets', JSON.stringify(data.locationPresets));
      if (data.reminders) localStorage.setItem('last_minute_saver_reminders', JSON.stringify(data.reminders));
      if (data.voiceHistory) localStorage.setItem('last_minute_saver_voice_history', JSON.stringify(data.voiceHistory));
      if (data.voiceMuted !== undefined) localStorage.setItem('last_minute_saver_voice_muted', String(data.voiceMuted));
      
      if (data.plans) {
        setPlans(data.plans);
        if (data.plans.length > 0) setActivePlanId(data.plans[0].id);
      }
      if (data.selectedCoachId) setSelectedCoachId(data.selectedCoachId);
      if (data.activePage) setActivePage(data.activePage);
    }

    window.dispatchEvent(new CustomEvent('app-state-updated'));
  };

  // Terminate user session
  const handleLogout = () => {
    localStorage.removeItem('last_minute_saver_auth_token');
    localStorage.removeItem('last_minute_saver_user_id');
    localStorage.removeItem('last_minute_saver_plans');
    localStorage.removeItem('last_minute_saver_goals');
    localStorage.removeItem('last_minute_saver_habits');
    localStorage.removeItem('last_minute_saver_location_presets');
    localStorage.removeItem('last_minute_saver_reminders');
    localStorage.removeItem('last_minute_saver_voice_history');
    localStorage.removeItem('last_minute_saver_voice_muted');

    setUserToken(null);
    setUserId(null);
    setIsAuthenticated(false);
    setPlans([]);
    setActivePlanId('');

    window.dispatchEvent(new CustomEvent('app-state-updated'));
  };

  // Synchronize dynamic user state changes back to the server
  useEffect(() => {
    if (!isAuthenticated || !userToken) return;

    const syncState = async () => {
      const activeToken = localStorage.getItem('last_minute_saver_auth_token');
      if (!activeToken || activeToken !== userToken) return;

      const goals = JSON.parse(localStorage.getItem('last_minute_saver_goals') || '[]');
      const habits = JSON.parse(localStorage.getItem('last_minute_saver_habits') || '[]');
      const locationPresets = JSON.parse(localStorage.getItem('last_minute_saver_location_presets') || '[]');
      const reminders = JSON.parse(localStorage.getItem('last_minute_saver_reminders') || '[]');
      const voiceMuted = localStorage.getItem('last_minute_saver_voice_muted') === 'true';
      const voiceHistory = JSON.parse(localStorage.getItem('last_minute_saver_voice_history') || '[]');

      try {
        await fetch('/api/auth/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${userToken}`
          },
          body: JSON.stringify({
            plans,
            goals,
            habits,
            locationPresets,
            reminders,
            selectedCoachId,
            activePage,
            voiceMuted,
            voiceHistory
          })
        });
      } catch (err) {
        console.warn('[Sync] Failed to automatically sync user profile to cloud:', err);
      }
    };

    // Auto-save on local modifications with a short debounce to avoid slamming the API
    const timer = setTimeout(syncState, 1000);
    return () => clearTimeout(timer);
  }, [plans, selectedCoachId, activePage, isAuthenticated, userToken]);

  // Synchronize immediately on external mutation events (like voice-assistant updates)
  useEffect(() => {
    if (!isAuthenticated || !userToken) return;

    const handleSyncOnEvent = async () => {
      const activeToken = localStorage.getItem('last_minute_saver_auth_token');
      if (!activeToken || activeToken !== userToken) return;

      const goals = JSON.parse(localStorage.getItem('last_minute_saver_goals') || '[]');
      const habits = JSON.parse(localStorage.getItem('last_minute_saver_habits') || '[]');
      const locationPresets = JSON.parse(localStorage.getItem('last_minute_saver_location_presets') || '[]');
      const reminders = JSON.parse(localStorage.getItem('last_minute_saver_reminders') || '[]');
      const voiceMuted = localStorage.getItem('last_minute_saver_voice_muted') === 'true';
      const voiceHistory = JSON.parse(localStorage.getItem('last_minute_saver_voice_history') || '[]');
      const currentPlans = JSON.parse(localStorage.getItem('last_minute_saver_plans') || '[]');

      try {
        await fetch('/api/auth/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${userToken}`
          },
          body: JSON.stringify({
            plans: currentPlans,
            goals,
            habits,
            locationPresets,
            reminders,
            selectedCoachId,
            activePage,
            voiceMuted,
            voiceHistory
          })
        });
      } catch (err) {
        console.warn('[Sync] Event-driven sync failed:', err);
      }
    };

    const handleUpdate = () => {
      const activeToken = localStorage.getItem('last_minute_saver_auth_token');
      if (!activeToken || activeToken !== userToken) return;

      const saved = localStorage.getItem('last_minute_saver_plans');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          setPlans(parsed);
          if (parsed.length > 0 && !activePlanId) {
            setActivePlanId(parsed[0].id);
          }
        } catch (e) {}
      }
      handleSyncOnEvent();
    };

    window.addEventListener('app-state-updated', handleUpdate);
    return () => window.removeEventListener('app-state-updated', handleUpdate);
  }, [isAuthenticated, userToken, selectedCoachId, activePage, activePlanId]);

  // Handle deadline form submission
  const handleGeneratePlan = async (prompt: string, coachId: string) => {
    setIsLoadingPlan(true);
    setErrorText(null);
    setSelectedCoachId(coachId);

    try {
      let response: Response | null = null;
      const maxRetries = 4;
      let delay = 1000;

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        response = await fetch('/api/generate-plan', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            prompt,
            currentTime: new Date().toISOString()
          }),
        });

        if (response.status === 429 || response.status === 503) {
          if (attempt < maxRetries) {
            console.warn(`Persistent / temporary overload (${response.status}). Attempting retry ${attempt + 1}/${maxRetries} in ${delay}ms...`);
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2;
            continue;
          }
        }
        break;
      }

      if (!response || !response.ok) {
        let errMessage = 'Server returned an error generating timeline.';
        try {
          const errDetails = await response?.json();
          if (errDetails && errDetails.error) {
            errMessage = errDetails.error;
          }
        } catch (e) {
          // parsing failed
        }
        throw new Error(errMessage);
      }

      const rawPlan = await response.json();

      // Formulate complete structured metadata
      const newPlanId = `plan-${Date.now()}`;
      const transformedTasks: Subtask[] = (rawPlan.tasks || []).map((t: any, idx: number) => ({
        id: `task-${newPlanId}-${idx}`,
        taskDescription: t.taskDescription || "Coordinate subtask phase",
        estimatedMinutes: Number(t.estimatedMinutes) || 30,
        urgency: t.urgency || "MEDIUM",
        suggestedExecutionTime: t.suggestedExecutionTime || new Date(Date.now() + idx * 60 * 60 * 1000).toISOString(),
        completed: false
      }));

      const newPlan: DeadlinePlan = {
        id: newPlanId,
        deadlineTitle: rawPlan.deadlineTitle || "Force Intercept Objective",
        finalDueDate: rawPlan.finalDueDate || new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
        originalPrompt: prompt,
        createdAt: new Date().toISOString(),
        isArchived: false,
        tasks: transformedTasks
      };

      setPlans(prev => [newPlan, ...prev]);
      setActivePlanId(newPlanId);

    } catch (err: any) {
      console.error(err);
      setErrorText(err.message || 'Apologies, tactical calculation was interrupted. Please retry.');
    } finally {
      setIsLoadingPlan(false);
    }
  };

  // Toggle checklist subtask complete
  const handleToggleTask = (taskId: string) => {
    setPlans(prevPlans => {
      return prevPlans.map(plan => {
        const refreshedTasks = plan.tasks.map(task => {
          if (task.id === taskId) {
            return {
              ...task,
              completed: !task.completed,
              completedAt: !task.completed ? new Date().toISOString() : undefined
            };
          }
          return task;
        });
        return {
          ...plan,
          tasks: refreshedTasks
        };
      });
    });
  };

  // Update plan tasks directly (e.g. for AI-Powered Rescheduling)
  const handleUpdatePlanTasks = (planId: string, updatedTasks: Subtask[]) => {
    setPlans(prevPlans => {
      return prevPlans.map(p => {
        if (p.id === planId) {
          return {
            ...p,
            tasks: updatedTasks
          };
        }
        return p;
      });
    });
  };

  // Delete/Clear dynamic plan
  const handleDeletePlan = (planId: string) => {
    setPlans(prev => prev.filter(p => p.id !== planId));
    if (activePlanId === planId) {
      const remaining = plans.filter(p => p.id !== planId);
      setActivePlanId(remaining.length > 0 ? remaining[0].id : '');
    }
  };

  // Reset demo plan to default state
  const handleResetToPresets = () => {
    setPlans(INITIAL_PLANS);
    setActivePlanId(INITIAL_PLANS[0].id);
    setErrorText(null);
  };

  // Find current working plan details
  const activePlan = plans.find(p => p.id === activePlanId && !p.isArchived) || plans.find(p => !p.isArchived);
  const currentAdvisor = PERSONALITIES.find(p => p.id === selectedCoachId) || PERSONALITIES[0];

  // Derive active urgent warning task (Next incomplete task chronologically)
  const currentUrgentTask = activePlan?.tasks.find(t => !t.completed);

  if (isVerifyingSession) {
    return (
      <div className="min-h-screen w-full bg-zinc-950 flex flex-col items-center justify-center p-4">
        <Loader2 className="h-10 w-10 text-rose-500 animate-spin mb-4" />
        <p className="text-zinc-400 font-mono text-xs uppercase tracking-widest animate-pulse">
          Verifying Security Credentials...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AuthScreen onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col antialiased">
      <div className="absolute top-0 left-0 right-0 h-[500px] bg-gradient-to-b from-rose-950/20 via-zinc-950 to-transparent pointer-events-none" />

      {/* App wrapper */}
      <main className="relative flex-grow max-w-7xl w-full mx-auto p-4 md:p-8 space-y-6">
        
        {/* Core Header Component */}
        <DashboardHeader activePlanCount={plans.length} userId={userId} onLogout={handleLogout} />

        {/* PAGE NAVIGATION SYSTEM */}
        <div id="tactical-page-navigation" className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 p-2.5 bg-zinc-900/40 border border-zinc-800 rounded-2xl backdrop-blur-md">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActivePage('interceptor')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-mono text-xs font-black tracking-wider uppercase transition-all cursor-pointer ${
                activePage === 'interceptor'
                  ? 'bg-rose-600 text-white shadow-lg shadow-rose-500/15'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50'
              }`}
            >
              <Compass className="h-4 w-4" />
              <span>Tactical Interceptor</span>
              <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                activePage === 'interceptor' ? 'bg-rose-950/65 text-rose-300' : 'bg-zinc-950 text-zinc-600'
              }`}>
                {plans.length} TARGETS
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActivePage('tracker')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-mono text-xs font-black tracking-wider uppercase transition-all cursor-pointer ${
                activePage === 'tracker'
                  ? 'bg-amber-500 text-zinc-950 shadow-lg shadow-amber-500/15'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50'
              }`}
            >
              <Target className="h-4 w-4" />
              <span>Goals & Habits Tracker</span>
              <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                activePage === 'tracker' ? 'bg-amber-950 text-amber-500 font-black' : 'bg-zinc-950 text-zinc-600'
              }`}>
                SECURE
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActivePage('reminders')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl font-mono text-xs font-black tracking-wider uppercase transition-all cursor-pointer ${
                activePage === 'reminders'
                  ? 'bg-rose-600 text-white shadow-lg shadow-rose-500/15'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/50'
              }`}
            >
              <Bell className="h-4 w-4" />
              <span>Context Reminders</span>
              <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded ${
                activePage === 'reminders' ? 'bg-rose-950/65 text-rose-300' : 'bg-zinc-950 text-zinc-600'
              }`}>
                SENSORS ON
              </span>
            </button>
          </div>

          {/* GLOBAL ADVISOR OVERRIDE CONTROL */}
          <div className="flex items-center gap-2.5 justify-between sm:justify-end border-t sm:border-t-0 border-zinc-800/60 pt-2 sm:pt-0">
            <span className="text-[10px] text-zinc-500 font-mono tracking-wider uppercase">ADVISOR FREQ:</span>
            <div className="flex rounded-xl bg-zinc-950 p-1 border border-zinc-850">
              {PERSONALITIES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedCoachId(p.id)}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-all duration-200 flex items-center gap-1 cursor-pointer ${
                    selectedCoachId === p.id
                      ? 'bg-zinc-900 text-zinc-100 ring-1 ring-zinc-800 shadow-md font-extrabold'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                  title={p.tone}
                >
                  <span>{p.avatar}</span>
                  <span className="hidden md:inline">{p.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Global Error Banner */}
        {errorText && (
          <div className="p-4 bg-rose-950/50 border border-rose-800 rounded-xl flex items-start gap-3 text-sm text-rose-200 animate-shake">
            <AlertOctagon className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span className="font-extrabold font-mono tracking-wide uppercase block text-rose-400 mb-1">
                TACTICAL ANARCHY ENCOUNTERED:
              </span>
              <p>{errorText}</p>
            </div>
            <button 
              onClick={() => setErrorText(null)}
              className="text-white hover:text-zinc-300 font-bold px-2 py-1 text-xs bg-zinc-900 border border-zinc-800 rounded cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}

        {activePage === 'interceptor' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Main Action Left/Center Panel */}
          <section className="lg:col-span-8 space-y-6">
            
            {/* FORCE INPUT COMPONENT */}
            <DeadlineInput onSubmit={handleGeneratePlan} isLoading={isLoadingPlan} />

            {/* PRESENT TIMELINE PLANNER CONTAINER */}
            {activePlan ? (
              <PlanTimeline 
                plan={activePlan} 
                onToggleTask={handleToggleTask}
                coachId={selectedCoachId}
                onUpdatePlanTasks={handleUpdatePlanTasks}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/10 p-12 text-center flex flex-col items-center justify-center space-y-4">
                <div className="relative">
                  <div className="animate-ping absolute inset-0 bg-rose-500/10 rounded-full" />
                  <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-zinc-900 border border-zinc-800">
                    <Flame className="h-7 w-7 text-rose-600 animate-pulse" />
                  </div>
                </div>
                <div>
                  <h3 className="text-zinc-200 text-base font-bold font-mono tracking-widest uppercase">
                    Engines Cold • Procrastination Mode Engaged
                  </h3>
                  <p className="text-zinc-500 text-sm max-w-md mx-auto mt-2 leading-relaxed">
                    "Do not wait until the fire reaches your feet. Feed passive deadlines to our active extraction model to claim absolute focus control."
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Right Column: Threat center, tactical parameters, simulated db log */}
          <aside className="lg:col-span-4 space-y-6">

            {/* SERGEANT'S TACTICAL DAILY EVALUATION */}
            <SergeantBriefing plans={plans} />

            {/* ADVISOR THREAT BOX (Contextual Advice Panel) */}
            {activePlan && currentUrgentTask && (
              <div className="rounded-2xl border border-yellow-900 bg-zinc-900/40 p-5 md:p-6 backdrop-blur-md relative overflow-hidden">
                <div className="absolute top-0 right-0 h-20 w-20 bg-yellow-500/5 rounded-full blur-xl pointer-events-none" />
                
                <h4 className="text-xs font-mono font-black text-rose-400 tracking-wider uppercase mb-3 flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 text-rose-500 animate-bounce" />
                  Active Threat Alert
                </h4>

                <div className="space-y-4">
                  <div className="p-3 bg-zinc-950 border border-zinc-800 rounded-xl">
                    <span className="text-[9px] font-mono text-zinc-500 uppercase block mb-1">CURRENTLY EXECUTING:</span>
                    <p className="text-xs font-sans text-zinc-200 font-bold leading-normal">
                      {currentUrgentTask.taskDescription}
                    </p>
                  </div>

                  {/* Coach Aggressive Intervention Speech Bubble */}
                  <div className="relative p-3.5 rounded-xl bg-orange-950/20 border border-orange-900/40 text-xs text-zinc-300 leading-relaxed italic">
                    <span className="absolute -top-2 left-4 text-[18px] leading-none text-orange-900">“</span>
                    <span className="font-bold text-orange-400 font-mono not-italic uppercase tracking-wide block mb-1">
                      {currentAdvisor.name} Direct Order:
                    </span>
                    {selectedCoachId === 'sergeant' && (
                      <p>"Tick-Tock! Draft outlining needs to finish immediately. Put down that telephone and execute this exact block of work right now! Speed guarantees completion!"</p>
                    )}
                    {selectedCoachId === 'anxious' && (
                      <p>"Oh god, if we don't finish this in the next {currentUrgentTask.estimatedMinutes} minutes, the pipeline collapses. It will cascade directly into final execution failure. Please start now!"</p>
                    )}
                    {selectedCoachId === 'tough_love' && (
                      <p>"Let's break the numbers: procrastination has cost you already. Your cognitive load drops by 40% if you simply complete this {crypto.randomUUID ? 'specific' : 'targeted'} phase in the next hour. Eliminate the extra noise."</p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 justify-between">
                    <div>
                      <span className="text-[10px] font-mono text-zinc-500 block uppercase">ALLOCATED</span>
                      <strong className="text-sm font-mono text-zinc-200 font-extrabold">{currentUrgentTask.estimatedMinutes} MINS</strong>
                    </div>

                    <button
                      onClick={() => handleToggleTask(currentUrgentTask.id)}
                      className="px-3.5 py-1.5 bg-orange-600 hover:bg-orange-500 text-white font-mono font-black text-[11px] rounded-lg tracking-wider transition-colors cursor-pointer"
                    >
                      SOLVE NOW
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Simulated MongoDB Collections Manager */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 md:p-6 space-y-4">
              <div className="flex items-center justify-between gap-4 pb-2 border-b border-zinc-850">
                <h4 className="text-xs font-mono font-black text-zinc-400 tracking-wider uppercase flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-zinc-500" />
                  Objective Database Collection
                </h4>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-950 text-emerald-500 border border-emerald-950 font-bold">
                  MONGODB SILT
                </span>
              </div>

              {/* Dynamic Prioritization database switcher */}
              <div className="flex items-center justify-between gap-2 p-1 bg-zinc-950 rounded-xl border border-zinc-850">
                <button
                  type="button"
                  onClick={() => setDbSortMode('input')}
                  className={`flex-1 py-1 text-[10px] font-mono font-bold rounded-lg transition-all cursor-pointer ${
                    dbSortMode === 'input'
                      ? 'bg-zinc-900 text-zinc-300 border border-zinc-800'
                      : 'text-zinc-650 hover:text-zinc-400 border border-transparent'
                  }`}
                >
                  INPUT STORAGE
                </button>
                <button
                  type="button"
                  onClick={() => setDbSortMode('priority')}
                  className={`flex-1 py-1 text-[10px] font-mono font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                    dbSortMode === 'priority'
                      ? 'bg-rose-950/40 text-rose-300 border border-rose-900/50 font-black'
                      : 'text-zinc-550 hover:text-zinc-400 border border-transparent'
                  }`}
                >
                  <Zap className={`h-3 w-3 text-rose-500 ${dbSortMode === 'priority' ? 'animate-bounce' : ''}`} />
                  TACTICAL SCANNER
                </button>
              </div>

              {plans.length === 0 ? (
                <div className="text-center py-4 text-zinc-600 font-mono text-xs">
                  No records persisted in local storage.
                </div>
              ) : (
                <div className="space-y-3">
                  {(() => {
                    const sortedPlans = [...plans];
                    if (dbSortMode === 'priority') {
                      sortedPlans.sort((a, b) => getPlanPriorityDetails(b).score - getPlanPriorityDetails(a).score);
                    }
                    return sortedPlans.map((p) => {
                      const isActive = p.id === activePlanId;
                      const itemsResolved = p.tasks.filter(t => t.completed).length;
                      const priority = getPlanPriorityDetails(p);

                      return (
                        <div 
                          key={p.id}
                          onClick={() => setActivePlanId(p.id)}
                          className={`p-3 rounded-xl border transition-all duration-200 cursor-pointer ${
                            isActive 
                              ? 'bg-zinc-950 border-rose-900/60 ring-1 ring-rose-500/10' 
                              : 'bg-zinc-950/40 border-zinc-900 hover:border-zinc-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1.5 max-w-[80%] flex-1">
                              <div>
                                <span className="text-[9px] font-mono text-zinc-500 block">
                                  DOC_ID: {p.id.slice(0, 11)}...
                                </span>
                                <div className={`text-xs font-bold leading-snug truncate ${
                                  isActive ? 'text-zinc-100' : 'text-zinc-400'
                                }`}>
                                  {p.deadlineTitle}
                                </div>
                              </div>

                              <div className="text-[10px] text-zinc-500 font-mono flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span>Tasks: {itemsResolved}/{p.tasks.length}</span>
                                <span>•</span>
                                <span className="text-[9px] truncate" title={formatLocalTime(p.finalDueDate)}>
                                  Due: {formatLocalTime(p.finalDueDate).split(',')[0]}
                                </span>
                              </div>

                              {/* Priority Info Segment */}
                              <div className="pt-0.5">
                                <span className={`text-[8.5px] font-mono font-bold px-1.5 py-0.5 rounded border inline-block ${priority.labelColor}`}>
                                  {priority.isCompleted ? 'COMPLETED' : `${priority.level} [SCORE: ${priority.score}]`}
                                </span>
                              </div>
                            </div>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeletePlan(p.id);
                              }}
                              title="Delete goal plan"
                              className="p-1 rounded text-zinc-650 hover:text-rose-450 hover:bg-zinc-900 transition-all cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}

              {/* Reset to Default State */}
              <button
                onClick={handleResetToPresets}
                className="w-full py-2 bg-zinc-950 border border-zinc-800 hover:border-zinc-700 hover:bg-zinc-900 text-zinc-400 hover:text-zinc-200 transition-all rounded-xl font-mono text-[10px] uppercase font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                RECONSTRUCT DEMO SYSTEM STATE
              </button>
            </div>

            {/* PERSONALIZED PRODUCTIVITY RECOMMENDATIONS */}
            <ProductivityRecommendations plans={plans} coachId={selectedCoachId} />

            {/* Strategic Execution Tips */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-5 text-xs text-zinc-500 font-mono space-y-3.5">
              <div className="flex items-center gap-1.5 text-zinc-400 font-bold uppercase tracking-wider text-[11px]">
                <Award className="h-4 w-4 text-emerald-500" />
                Survival Best Practices
              </div>
              <ul className="list-disc pl-4 space-y-2 leading-relaxed">
                <li>Vague inputs are bad. Be specific with hour metrics to let Gemini establish correct kronos mappings.</li>
                <li>When executing, target the high-urgency phase immediately. Flow cascades from top to bottom.</li>
                <li>Marking tasks finished directly triggers timeline completion score calculations.</li>
              </ul>
            </div>

          </aside>

        </div>
        ) : activePage === 'tracker' ? (
          <GoalHabitTracker coachId={selectedCoachId} />
        ) : (
          <ContextReminderModule coachId={selectedCoachId} />
        )}
      </main>

      <footer className="border-t border-zinc-900 bg-zinc-950 py-6 text-center text-xs font-mono text-zinc-500 space-y-1">
        <div>VANGUARD TACTICAL COMMANDER &bull; DESIGNED FOR CHRONOLOGICAL DOMINANCE</div>
        <div className="text-[10px] text-zinc-600">Simulated MongoDB Client persistence engine live on client storage</div>
      </footer>

      {/* Persistent Voice Assistant Widget */}
      <VoiceAssistant coachId={selectedCoachId} />
    </div>
  );
}
