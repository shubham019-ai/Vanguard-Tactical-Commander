import React, { useState, useEffect, useRef } from 'react';
import { Volume2, VolumeX, ShieldAlert, Award, Compass, RotateCcw, AlertTriangle, ShieldCheck } from 'lucide-react';
import { DeadlinePlan } from '../types';

interface SergeantBriefingProps {
  plans: DeadlinePlan[];
}

export default function SergeantBriefing({ plans }: SergeantBriefingProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Derive task history counts
  const allTasks = plans.flatMap(p => p.tasks);
  const totalCompleted = allTasks.filter(t => t.completed).length;
  
  // A task is overdue if suggestedExecutionTime is in the past and it isn't completed.
  const now = new Date();
  const overdueTasks = allTasks.filter(t => !t.completed && new Date(t.suggestedExecutionTime) < now);
  const pendingFutureTasks = allTasks.filter(t => !t.completed && new Date(t.suggestedExecutionTime) >= now);
  
  const overdueCount = overdueTasks.length;

  // Generate dynamic briefing text base on state
  let briefingText = "";
  let evaluationStatus = "";
  let statusColor = "";
  
  if (plans.length === 0) {
    briefingText = "WARNING: NO ACTIVE PLANS DETECTED! You are sitting idle in the barracks while the clock is ticking! Procrastination thrives in quiet climates. Soldier, capture a deadline intent right now and let me reconstruct a timeline before you panic. Attack your objectives!";
    evaluationStatus = "IDLE BARRACKS";
    statusColor = "text-zinc-500 border-zinc-800 bg-zinc-900/40";
  } else if (overdueCount > 0) {
    briefingText = `LISTEN UP, SOLDIER! We have absolute tactical failure incoming! You have ${overdueCount} overdue task(s) rotting on your Chronoline right now! Your current execution speed is slipping. Put down the distraction devices, lock in your sights, and clear those blockages immediately! Speed and focus are your armor. Move, move, move!`;
    evaluationStatus = "CRITICAL CHRONOLOCK";
    statusColor = "text-rose-500 border-rose-950 bg-rose-950/20";
  } else {
    briefingText = `NOT BAD, SOLDIER! All ${totalCompleted} tasks are fully cleared, and zero blockages detected on the current radar tracking. However, complacency is the mother of all last-minute disasters. The remaining ${pendingFutureTasks.length} objectives are already creeping up. Maintain high alertness or get run over by the timeline! Stay aggressive!`;
    evaluationStatus = "TACTICAL STABLE";
    statusColor = "text-emerald-500 border-emerald-950 bg-emerald-950/20";
  }

  // Handle SpeechSynthesis audio trigger
  const handleToggleSpeak = () => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      alert("Text-to-speech API is not supported on this browser context.");
      return;
    }

    if (isPlaying) {
      window.speechSynthesis.cancel();
      setIsPlaying(false);
      return;
    }

    // Clear previous queued speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(briefingText);
    utteranceRef.current = utterance;

    // Apply high-intensity sergeant voice params
    utterance.rate = 1.05; // Slightly faster, commanding pace
    utterance.pitch = 0.85; // Deep authoritative tone

    // Attempt to locate a solid commanding/male English voice if available
    const voices = window.speechSynthesis.getVoices();
    const desiredVoice = voices.find(v => 
      v.lang.startsWith('en') && 
      (v.name.toLowerCase().includes('male') || 
       v.name.toLowerCase().includes('google') || 
       v.name.toLowerCase().includes('natural'))
    ) || voices.find(v => v.lang.startsWith('en')) || voices[0];

    if (desiredVoice) {
      utterance.voice = desiredVoice;
    }

    utterance.onend = () => {
      setIsPlaying(false);
    };

    utterance.onerror = (e) => {
      console.error("Speech synthesis failure:", e);
      setIsPlaying(false);
    };

    setIsPlaying(true);
    window.speechSynthesis.speak(utterance);
  };

  // Safe release on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 md:p-6 space-y-4 shadow-xl relative overflow-hidden">
      {/* Decorative military crosshairs/scanner graphic */}
      <div className="absolute top-2 right-2 h-10 w-10 border border-zinc-850/50 border-r-0 border-b-0 pointer-events-none" />
      <div className="absolute bottom-2 left-2 h-10 w-10 border border-zinc-850/50 border-l-0 border-t-0 pointer-events-none" />

      <div className="flex items-center justify-between gap-4 pb-2 border-b border-zinc-800">
        <h4 className="text-xs font-mono font-black text-rose-500 tracking-wider uppercase flex items-center gap-1.5">
          <ShieldAlert className="h-4 w-4 animate-pulse text-rose-500" />
          SERGEANT'S TACTICAL EVALUATION
        </h4>
        <span className={`text-[9px] font-mono px-2 py-0.5 rounded border font-semibold ${statusColor}`}>
          STATUS: {evaluationStatus}
        </span>
      </div>

      <div className="space-y-4">
        {/* Statistics Row Grid */}
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="p-2 bg-zinc-950 border border-zinc-800/80 rounded-xl">
            <span className="text-[9px] font-mono text-zinc-500 block uppercase">COMPLETED</span>
            <strong className="text-sm font-mono text-zinc-200 font-extrabold">{totalCompleted}</strong>
          </div>
          <div className={`p-2 bg-zinc-950 border rounded-xl transition-colors duration-300 ${
            overdueCount > 0 ? 'border-rose-950 ring-1 ring-rose-950/20' : 'border-zinc-800/80'
          }`}>
            <span className="text-[9px] font-mono text-zinc-500 block uppercase">OVERDUE</span>
            <strong className={`text-sm font-mono font-extrabold ${overdueCount > 0 ? 'text-rose-500 animate-pulse' : 'text-zinc-200'}`}>
              {overdueCount}
            </strong>
          </div>
          <div className="p-2 bg-zinc-950 border border-zinc-800/80 rounded-xl">
            <span className="text-[9px] font-mono text-zinc-500 block uppercase">AWAITING</span>
            <strong className="text-sm font-mono text-zinc-200 font-extrabold">{pendingFutureTasks.length}</strong>
          </div>
        </div>

        {/* Written Evaluation Statement */}
        <div className="p-4 rounded-xl bg-zinc-950/80 border border-zinc-850 text-xs leading-relaxed text-zinc-300 relative">
          <p className="italic relative z-10">"{briefingText}"</p>
          <div className="text-[8px] font-mono text-zinc-600 mt-2 text-right tracking-tight font-bold">
            CHRONO-TACTICAL UNIT ADVISOR INTEL • SECURE LINK
          </div>
        </div>

        {/* Voice Audio Action Button */}
        <button
          onClick={handleToggleSpeak}
          className={`w-full py-2.5 rounded-xl font-mono text-xs font-bold tracking-wider flex items-center justify-center gap-2 border transition-all duration-300 cursor-pointer ${
            isPlaying 
              ? 'bg-rose-950/40 border-rose-800 text-rose-300 animate-pulse' 
              : 'bg-zinc-950 border-zinc-800 hover:border-rose-900/60 text-zinc-400 hover:text-rose-400 hover:bg-zinc-900'
          }`}
          title="Toggle Tactical Vocal Briefing"
        >
          {isPlaying ? (
            <>
              <VolumeX className="h-4 w-4 text-rose-500" />
              <span>TERMINATE AUDIO BRIEFING</span>
            </>
          ) : (
            <>
              <Volume2 className="h-4 w-4 text-rose-500 animate-bounce" />
              <span>PLAY AUDIO BRIEFING</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
