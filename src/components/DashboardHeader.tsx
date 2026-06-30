import React, { useState, useEffect } from 'react';
import { ShieldAlert, Zap, Clock, UserCheck, LogOut } from 'lucide-react';

interface DashboardHeaderProps {
  activePlanCount: number;
  userId?: string | null;
  onLogout?: () => void;
}

export default function DashboardHeader({ activePlanCount, userId, onLogout }: DashboardHeaderProps) {
  const [time, setTime] = useState<Date>(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedTime = time.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

  const formattedDate = time.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  return (
    <header className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 md:p-8 backdrop-blur-xl mb-6">
      <div className="absolute top-0 right-0 h-48 w-48 bg-rose-500/10 blur-3xl rounded-full -mr-12 -mt-12 pointer-events-none" />
      <div className="absolute bottom-0 left-0 h-48 w-48 bg-amber-500/5 blur-3xl rounded-full -ml-12 -mb-12 pointer-events-none" />
      
      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600"></span>
            </span>
            <div className="flex items-center gap-1.5 text-xs font-mono tracking-widest text-rose-500 uppercase font-bold">
              <ShieldAlert className="h-3 w-3" />
              Active Target Interception System
            </div>
            {userId && (
              <>
                <span className="text-zinc-700 font-mono text-xs hidden md:inline">|</span>
                <div className="flex items-center gap-1 py-0.5 px-2 bg-zinc-950/80 border border-zinc-800 rounded text-[10px] font-mono font-black text-emerald-400 uppercase">
                  <UserCheck className="h-3 w-3 text-emerald-500" />
                  ID: {userId}
                </div>
              </>
            )}
          </div>
          
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-zinc-100 flex items-center gap-3">
            Vanguard Tactical Commander
            <span className="text-sm px-2.5 py-1 rounded-md bg-rose-950/60 text-rose-400 border border-rose-950 font-mono tracking-normal font-medium">
              V2.5 PROACTIVE
            </span>
          </h1>
          
          <p className="mt-2 text-zinc-400 max-w-xl text-sm leading-relaxed">
            An aggressive, proactive AI project manager that breaks down vague deadlines into structured, chronological action plans to guarantee success before time runs out.
          </p>
        </div>

        <div className="flex flex-row md:flex-col items-start md:items-end gap-x-6 gap-y-2 py-3 px-4 rounded-xl bg-zinc-950/80 border border-zinc-800 font-mono text-xs w-full md:w-auto justify-between">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-500" />
            <div>
              <div className="text-zinc-500 text-[10px] uppercase">Interception Clock</div>
              <div className="text-zinc-200 font-bold tracking-wider">{formattedTime}</div>
            </div>
          </div>
          
          <div className="h-px w-full bg-zinc-800 hidden md:block" />

          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-rose-500" />
            <div>
              <div className="text-zinc-500 text-[10px] uppercase">Internal Date</div>
              <div className="text-zinc-300 font-medium">{formattedDate}</div>
            </div>
          </div>

          {onLogout && (
            <>
              <div className="h-px w-full bg-zinc-800 hidden md:block" />
              <button
                type="button"
                onClick={onLogout}
                className="flex items-center gap-1.5 text-zinc-500 hover:text-rose-400 transition-colors uppercase font-mono tracking-wider font-extrabold text-[9px] self-end md:self-auto cursor-pointer"
                title="Log out of current security ID session"
              >
                <LogOut className="h-3 w-3 shrink-0" />
                Disconnect Session
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
