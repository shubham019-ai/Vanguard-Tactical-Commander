export function formatLocalTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;

    // Format like "Jun 24, 9:00 PM"
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  } catch (e) {
    return isoString;
  }
}

export function getRelativeTimeLabel(isoString: string): { text: string; isOverdue: boolean } {
  try {
    const target = new Date(isoString);
    const now = new Date();
    const diffMs = target.getTime() - now.getTime();
    
    if (isNaN(diffMs)) return { text: "", isOverdue: false };

    const isOverdue = diffMs < 0;
    const absDiffMs = Math.abs(diffMs);
    const diffMins = Math.floor(absDiffMs / (1000 * 60));
    const diffHours = Math.floor(diffMins / 60);
    const remainingMins = diffMins % 60;
    const diffDays = Math.floor(diffHours / 24);

    if (isOverdue) {
      if (diffMins < 1) return { text: "Starting right now", isOverdue: true };
      if (diffMins < 60) return { text: `Overdue by ${diffMins}m`, isOverdue: true };
      if (diffHours < 24) return { text: `Overdue by ${diffHours}h ${remainingMins}m`, isOverdue: true };
      return { text: `Overdue by ${diffDays}d`, isOverdue: true };
    } else {
      if (diffMins < 1) return { text: "Starts in less than a minute", isOverdue: false };
      if (diffMins < 60) return { text: `Starts in ${diffMins} mins`, isOverdue: false };
      if (diffHours < 24) return { text: `Starts in ${diffHours} hrs ${remainingMins} mins`, isOverdue: false };
      return { text: `Starts in ${diffDays} days`, isOverdue: false };
    }
  } catch (e) {
    return { text: "", isOverdue: false };
  }
}

export function getDeadlineUrgencyLabel(finalDueDateStr: string): { label: string; textClass: string; bgClass: string; borderClass: string } {
  try {
    const target = new Date(finalDueDateStr);
    const now = new Date();
    const diffMs = target.getTime() - now.getTime();
    
    if (isNaN(diffMs)) return { label: "SAFE", textClass: "text-zinc-400", bgClass: "bg-zinc-800", borderClass: "border-zinc-700" };

    const diffHours = diffMs / (1000 * 60 * 60);

    if (diffMs < 0) {
      return {
        label: "CRITICAL MISSED",
        textClass: "text-red-500 font-bold animate-pulse",
        bgClass: "bg-red-950/40",
        borderClass: "border-red-800"
      };
    }

    if (diffHours <= 3) {
      return {
        label: "CODE RED • IMMEDIATE ACTION",
        textClass: "text-rose-500 font-bold animate-pulse",
        bgClass: "bg-rose-950/40",
        borderClass: "border-rose-900"
      };
    } else if (diffHours <= 12) {
      return {
        label: "HIGH PANIC • NO REST",
        textClass: "text-amber-500 font-semibold",
        bgClass: "bg-amber-950/40",
        borderClass: "border-amber-900"
      };
    } else if (diffHours <= 36) {
      return {
        label: "PROACTIVE CRUNCH • DO NOT DELAY",
        textClass: "text-yellow-500 font-medium",
        bgClass: "bg-yellow-950/30",
        borderClass: "border-yellow-900"
      };
    } else {
      return {
        label: "CALCULATED EXECUTION",
        textClass: "text-emerald-500 font-medium",
        bgClass: "bg-emerald-950/20",
        borderClass: "border-emerald-900"
      };
    }
  } catch (e) {
    return { label: "CALCULATED", textClass: "text-zinc-500", bgClass: "bg-zinc-900", borderClass: "border-zinc-800" };
  }
}

export const DEADLINE_PRESETS = [
  {
    text: "I have a 5-page business case study due tomorrow night at 9 PM.",
    label: "Case Study 📄"
  },
  {
    text: "My product launch pitch deck needs to be finished in just 4 hours.",
    label: "Pitch Deck 🚀"
  },
  {
    text: "I have a massive coding homework assignment due Monday afternoon at 3 PM.",
    label: "Coding Assignment 💻"
  },
  {
    text: "Need to prepare for a 30-minute client live demonstration in 90 minutes.",
    label: "Client Demo 🎙️"
  }
];

export const PERSONALITIES = [
  {
    id: 'sergeant',
    name: 'Sergeant Steel',
    avatar: '🪖',
    tone: 'Ultra-aggressive, military-style drill instructor. Enforces absolute discipline. No excuses.',
    colorClass: 'text-red-400 bg-red-950/60 border-red-900',
    accentColor: 'rgb(244 63 94)'
  },
  {
    id: 'anxious',
    name: 'Anxious Planner',
    avatar: '😰',
    tone: 'Neurotic and overly concerned about time slipping away. Relatably panicked, highlighting cascading failures.',
    colorClass: 'text-amber-400 bg-amber-950/60 border-amber-900',
    accentColor: 'rgb(245 158 11)'
  },
  {
    id: 'tough_love',
    name: 'No-Nonsense Coach',
    avatar: '🧠',
    tone: 'Direct, focused, and objective. Speaks in pure efficiency metrics and structural cost of procrastination.',
    colorClass: 'text-purple-400 bg-purple-950/60 border-purple-900',
    accentColor: 'rgb(168 85 247)'
  }
];
