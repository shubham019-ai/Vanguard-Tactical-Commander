import React, { useState, useEffect, useRef } from 'react';
import { 
  Mic, 
  MicOff, 
  Volume2, 
  VolumeX, 
  Sparkles, 
  X, 
  Bot, 
  ChevronUp, 
  ChevronDown, 
  Trash2, 
  Loader2,
  HelpCircle
} from 'lucide-react';

interface VoiceAssistantProps {
  coachId: string;
}

// Browser API Type Declarations
interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  readonly length: number;
  [index: number]: SpeechRecognitionAlternative;
  isFinal: boolean;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance;
}

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

interface ConversationTurn {
  id: string;
  timestamp: string;
  userText: string;
  coachResponse: string;
  actionDetected: string;
  success: boolean;
}

// Helper to intelligently merge transcripts to avoid Android Chrome word replication bug
function mergeTranscripts(s1: string, s2: string): string {
  s1 = s1.trim();
  s2 = s2.trim();
  if (!s1) return s2;
  if (!s2) return s1;

  // Substring checks to absorb growing chunks
  if (s1.toLowerCase().includes(s2.toLowerCase())) {
    return s1;
  }
  if (s2.toLowerCase().includes(s1.toLowerCase())) {
    return s2;
  }

  const words1 = s1.split(/\s+/);
  const words2 = s2.split(/\s+/);

  // Find overlapping words
  let maxOverlap = 0;
  const maxCheck = Math.min(words1.length, words2.length);
  for (let len = 1; len <= maxCheck; len++) {
    const end1 = words1.slice(words1.length - len).join(' ').toLowerCase();
    const start2 = words2.slice(0, len).join(' ').toLowerCase();
    if (end1 === start2) {
      maxOverlap = len;
    }
  }

  if (maxOverlap > 0) {
    return [...words1, ...words2.slice(maxOverlap)].join(' ');
  }

  // Character level fallback
  let charOverlap = 0;
  const maxCharCheck = Math.min(s1.length, s2.length);
  for (let len = 1; len <= maxCharCheck; len++) {
    const end1 = s1.slice(s1.length - len).toLowerCase();
    const start2 = s2.slice(0, len).toLowerCase();
    if (end1 === start2) {
      charOverlap = len;
    }
  }

  if (charOverlap > 0) {
    return s1 + s2.slice(charOverlap);
  }

  return s1 + ' ' + s2;
}

export default function VoiceAssistant({ coachId }: VoiceAssistantProps) {
  const [isSupported, setIsSupported] = useState<boolean>(true);
  const [isBackgroundListening, setIsBackgroundListening] = useState<boolean>(false);
  const [isListeningCommand, setIsListeningCommand] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [speechMuted, setSpeechMuted] = useState<boolean>(() => {
    return localStorage.getItem('last_minute_saver_voice_muted') === 'true';
  });
  
  const [transcriptText, setTranscriptText] = useState<string>('');
  const [coachSpeechText, setCoachSpeechText] = useState<string>('');
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [history, setHistory] = useState<ConversationTurn[]>(() => {
    const saved = localStorage.getItem('last_minute_saver_voice_history');
    return saved ? JSON.parse(saved) : [];
  });

  const [wakeWordMatchText, setWakeWordMatchText] = useState<string>('');
  const [permissionError, setPermissionError] = useState<boolean>(false);

  const isListeningCommandRef = useRef<boolean>(false);
  const isBackgroundListeningRef = useRef<boolean>(false);
  const coachIdRef = useRef<string>(coachId);
  const commandStartIndexRef = useRef<number>(-1);
  const wakeWordStartIndexRef = useRef<number>(0);
  const latestResultsLengthRef = useRef<number>(0);
  const permissionErrorRef = useRef<boolean>(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const silenceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isInternalStopRef = useRef<boolean>(false);

  const requestMicrophonePermission = async () => {
    try {
      console.log("[Voice Assistant] Explicitly requesting microphone permission via getUserMedia...");
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      
      console.log("[Voice Assistant] Microphone permission granted.");
      setPermissionError(false);
      permissionErrorRef.current = false;
      isInternalStopRef.current = false;
      
      if (recognitionRef.current && isBackgroundListeningRef.current) {
        try {
          recognitionRef.current.start();
        } catch (e) {
          console.warn("[Voice Assistant] Error restarting after granting permission:", e);
        }
      }
    } catch (err) {
      console.error("[Voice Assistant] Permission denied or failed:", err);
      setPermissionError(true);
      permissionErrorRef.current = true;
    }
  };

  // Sync state to refs
  useEffect(() => {
    isListeningCommandRef.current = isListeningCommand;
  }, [isListeningCommand]);



  useEffect(() => {
    coachIdRef.current = coachId;
  }, [coachId]);

  // Sync speech state
  useEffect(() => {
    localStorage.setItem('last_minute_saver_voice_muted', String(speechMuted));
  }, [speechMuted]);

  // Sync history state
  useEffect(() => {
    localStorage.setItem('last_minute_saver_voice_history', JSON.stringify(history));
  }, [history]);

  // Wake-word list representing the high intensity coach and assistants
  const WAKE_WORDS = ["sergeant", "vanguard", "coach", "assistant", "buddy", "attention", "jarvis"];

  // Initialize Speech Recognition
  useEffect(() => {
    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionAPI) {
      setIsSupported(false);
      return;
    }

    const rec = new SpeechRecognitionAPI();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';

    rec.onstart = () => {
      console.log("[Voice Assistant] Recognition Engine Online.");
      wakeWordStartIndexRef.current = 0;
      commandStartIndexRef.current = -1;
      latestResultsLengthRef.current = 0;
    };

    rec.onerror = (event: SpeechRecognitionErrorEvent) => {
      const err = String(event.error || "").toLowerCase().trim();
      
      // Handle non-critical speech errors (aborted or no-speech) gracefully as standard info
      if (err === 'aborted' || err === 'no-speech' || err === 'service-not-allowed') {
        console.log(`[Voice Assistant] Normal speech lifecycle event: ${err}`);
        return;
      }

      console.error("[Voice Assistant] Error event:", err);
      if (err === 'not-allowed') {
        console.warn("Microphone access blocked or not granted yet.");
        setPermissionError(true);
        permissionErrorRef.current = true;
        isInternalStopRef.current = true;
      }
    };

    rec.onend = () => {
      console.log("[Voice Assistant] Recognition Engine Offline.");
    };

    rec.onresult = (event: SpeechRecognitionEvent) => {
      latestResultsLengthRef.current = event.results.length;

      let startIdx = 0;

      if (isListeningCommandRef.current) {
        if (commandStartIndexRef.current >= 0) {
          startIdx = commandStartIndexRef.current;
        }
      } else {
        startIdx = wakeWordStartIndexRef.current;
      }

      // Safeguard index boundaries
      if (startIdx > event.results.length) {
        startIdx = 0;
      }

      let mergedText = '';
      for (let i = startIdx; i < event.results.length; ++i) {
        const transcript = event.results[i][0].transcript;
        mergedText = mergeTranscripts(mergedText, transcript);
      }

      let activeText = mergedText.toLowerCase().trim();
      console.log("[Voice Assistant] Live audio stream:", activeText, "isListeningCommand:", isListeningCommandRef.current);

      // ACTIVE COMMAND CAPTURE (If currently capturing spoken command)
      if (isListeningCommandRef.current) {
        setTranscriptText(activeText);

        // Auto-submit on silence detection
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => {
          if (activeText.trim().length > 2) {
            handleVoiceCommandSubmit(activeText);
          }
        }, 2250); // 2.25 seconds of silence triggers auto-submit
      }
    };

    recognitionRef.current = rec;

    return () => {
      isInternalStopRef.current = true;
      try {
        rec.abort();
      } catch (e) {}
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    };
  }, [isSupported]);

  // Synthesize instant browser tones using AudioContext
  const playSynthesizedBeep = (frequency: number, durationMs: number) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.value = frequency;
      
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000);
    } catch (e) {
      console.warn("AudioContext beep failed", e);
    }
  };

  // Convert coach response text into SpeechSynthesis voice output
  const speakTextOutLoud = (text: string) => {
    if (speechMuted) return;
    try {
      window.speechSynthesis.cancel(); // Stop any pending speech
      const utterance = new SpeechSynthesisUtterance(text);
      
      // Attempt to pick a fitting voice
      const voices = window.speechSynthesis.getVoices();
      let selectedVoice = null;
      
      if (coachId === 'sergeant') {
        // High-intensity male or deep voice if possible
        selectedVoice = voices.find(v => v.name.toLowerCase().includes('google uk english male') || v.name.toLowerCase().includes('male') || v.name.toLowerCase().includes('david'));
        utterance.pitch = 0.85; // Deep growling
        utterance.rate = 1.15;  // Fast barking military tone
      } else if (coachId === 'anxious') {
        // High-pitched fast voice
        selectedVoice = voices.find(v => v.name.toLowerCase().includes('google us english female') || v.name.toLowerCase().includes('female') || v.name.toLowerCase().includes('zira'));
        utterance.pitch = 1.35; // Nervous high pitch
        utterance.rate = 1.25;  // Hyperventilating speed
      } else {
        // Pragmatic clear voice
        selectedVoice = voices.find(v => v.name.toLowerCase().includes('google us english') || v.name.toLowerCase().includes('female'));
        utterance.pitch = 1.0;
        utterance.rate = 1.0;
      }

      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }

      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn("SpeechSynthesis failed:", e);
    }
  };

  // Turn on command mode manually (by clicking the pulsing orb)
  const handleToggleManualListen = () => {
    if (!isSupported) return;
    
    if (isListeningCommand) {
      // Stop and process current transcript
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      setIsListeningCommand(false);
      if (transcriptText.trim().length > 0) {
        handleVoiceCommandSubmit(transcriptText);
      }
    } else {
      if (permissionError) {
        // Explicitly request microphone permissions using a user-initiated click gesture!
        requestMicrophonePermission();
        return;
      }
      // Start listening
      playSynthesizedBeep(440, 150); // Beep A4
      setIsListeningCommand(true);
      setTranscriptText('');
      setIsOpen(true);
      
      // Align command index cleanly to current results length
      commandStartIndexRef.current = latestResultsLengthRef.current;
      wakeWordStartIndexRef.current = latestResultsLengthRef.current;

      try {
        isInternalStopRef.current = false;
        recognitionRef.current?.start();
      } catch (e) {
        // Safe to ignore if already running
      }
    }
  };

  // Submit voice command to server-side voice assistant API
  const handleVoiceCommandSubmit = async (command: string) => {
    if (!command.trim()) return;
    
    setIsListeningCommand(false);
    setIsProcessing(true);
    setCoachSpeechText('');

    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);

    // Stop recognition to turn off the microphone
    try {
      isInternalStopRef.current = true;
      recognitionRef.current?.abort();
    } catch (e) {}

    try {
      // Retrieve everything from localStorage to send as context
      const goals = JSON.parse(localStorage.getItem('last_minute_saver_goals') || '[]');
      const habits = JSON.parse(localStorage.getItem('last_minute_saver_habits') || '[]');
      const reminders = JSON.parse(localStorage.getItem('last_minute_saver_reminders') || '[]');
      const plans = JSON.parse(localStorage.getItem('last_minute_saver_plans') || '[]');
      const activePlanId = plans.length > 0 ? plans[0].id : '';

      const res = await fetch('/api/voice-assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          query: command,
          goals,
          habits,
          reminders,
          plans,
          activePlanId,
          coachId
        })
      });

      if (!res.ok) {
        throw new Error("Voice assistant API failed.");
      }

      const data = await res.json();
      const { spokenResponse, action, actionPayload } = data;

      // Speak back the response
      setCoachSpeechText(spokenResponse);
      speakTextOutLoud(spokenResponse);

      // Perform local database mutation based on detected action
      let success = true;
      if (action && action !== 'NONE' && action !== 'CLARIFY') {
        success = executeDatabaseMutation(action, actionPayload);
      }

      if (success) {
        playSynthesizedBeep(880, 150); // High success beep
      } else {
        playSynthesizedBeep(220, 250); // Low error buzz
      }

      // Add to conversation history
      const newTurn: ConversationTurn = {
        id: `turn-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        userText: command,
        coachResponse: spokenResponse,
        actionDetected: action,
        success
      };

      setHistory(prev => [newTurn, ...prev].slice(0, 30));

    } catch (e: any) {
      console.error(e);
      const errText = "TACTICAL COMMS COMPROMISED. FAILED TO ACCESS AI ASSISTANT.";
      setCoachSpeechText(errText);
      speakTextOutLoud(errText);
      playSynthesizedBeep(180, 400); // Fail buzz
    } finally {
      setIsProcessing(false);
      setWakeWordMatchText('');
      
      // Reset indices
      wakeWordStartIndexRef.current = latestResultsLengthRef.current;
      commandStartIndexRef.current = -1;
    }
  };

  // Perform Local Storage modifications matching the Server actions and dispatch sync event
  const executeDatabaseMutation = (action: string, payload: any): boolean => {
    try {
      console.log(`[Voice Assistant] Mutating Database. Action: ${action}`, payload);
      
      if (action === 'ADD_GOAL') {
        const goals = JSON.parse(localStorage.getItem('last_minute_saver_goals') || '[]');
        const newGoal = {
          id: `g-${Date.now()}`,
          title: payload.title || "Spoken Goal",
          timeframe: payload.timeframe || 'WEEKLY',
          targetMetrics: payload.targetMetrics || 'N/A',
          category: payload.category || 'WORK',
          completed: false,
          createdAt: new Date().toISOString()
        };
        goals.unshift(newGoal);
        localStorage.setItem('last_minute_saver_goals', JSON.stringify(goals));
      } 
      
      else if (action === 'REMOVE_GOAL') {
        const goals = JSON.parse(localStorage.getItem('last_minute_saver_goals') || '[]');
        const filtered = goals.filter((g: any) => g.id !== payload.goalId);
        localStorage.setItem('last_minute_saver_goals', JSON.stringify(filtered));
      } 
      
      else if (action === 'ADD_HABIT') {
        const habits = JSON.parse(localStorage.getItem('last_minute_saver_habits') || '[]');
        const newHabit = {
          id: `h-${Date.now()}`,
          title: payload.title || "Spoken Habit",
          frequency: payload.frequency || 'DAILY',
          streak: payload.streak || 0,
          completedDays: [],
          createdAt: new Date().toISOString(),
          linkedGoalId: payload.linkedGoalId
        };
        habits.unshift(newHabit);
        localStorage.setItem('last_minute_saver_habits', JSON.stringify(habits));
      } 
      
      else if (action === 'REMOVE_HABIT') {
        const habits = JSON.parse(localStorage.getItem('last_minute_saver_habits') || '[]');
        const filtered = habits.filter((h: any) => h.id !== payload.habitId);
        localStorage.setItem('last_minute_saver_habits', JSON.stringify(filtered));
      } 
      
      else if (action === 'ADD_REMINDER') {
        const reminders = JSON.parse(localStorage.getItem('last_minute_saver_reminders') || '[]');
        const newRem = {
          id: `rem-${Date.now()}`,
          title: payload.title || "Spoken Reminder",
          itemType: payload.itemType || 'CUSTOM',
          triggerType: payload.triggerType || 'LOCATION',
          latitude: payload.latitude,
          longitude: payload.longitude,
          radiusMeters: payload.radiusMeters || 200,
          locationName: payload.locationName || 'Specified Coordinates',
          triggerOnActiveState: payload.triggerOnActiveState || false,
          delayMinutes: payload.delayMinutes,
          isActive: true,
          isTriggered: false,
          createdAt: new Date().toISOString()
        };
        reminders.unshift(newRem);
        localStorage.setItem('last_minute_saver_reminders', JSON.stringify(reminders));
      } 
      
      else if (action === 'REMOVE_REMINDER') {
        const reminders = JSON.parse(localStorage.getItem('last_minute_saver_reminders') || '[]');
        const filtered = reminders.filter((r: any) => r.id !== payload.reminderId);
        localStorage.setItem('last_minute_saver_reminders', JSON.stringify(filtered));
      } 
      
      else if (action === 'ADD_TASK') {
        const plans = JSON.parse(localStorage.getItem('last_minute_saver_plans') || '[]');
        let targetPlan = plans.find((p: any) => p.id === payload.planId);
        if (!targetPlan && plans.length > 0) {
          targetPlan = plans[0]; // fallback
        }
        if (targetPlan) {
          const newTask = {
            id: `task-${targetPlan.id}-${Date.now()}`,
            taskDescription: payload.taskDescription || "Coordinate subtask",
            estimatedMinutes: payload.estimatedMinutes || 30,
            urgency: payload.urgency || 'MEDIUM',
            suggestedExecutionTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            completed: false
          };
          targetPlan.tasks.push(newTask);
          localStorage.setItem('last_minute_saver_plans', JSON.stringify(plans));
        } else {
          return false;
        }
      } 
      
      else if (action === 'REMOVE_TASK') {
        const plans = JSON.parse(localStorage.getItem('last_minute_saver_plans') || '[]');
        const targetPlan = plans.find((p: any) => p.id === payload.planId);
        if (targetPlan) {
          targetPlan.tasks = targetPlan.tasks.filter((t: any) => t.id !== payload.taskId);
          localStorage.setItem('last_minute_saver_plans', JSON.stringify(plans));
        } else {
          return false;
        }
      } 
      
      else if (action === 'COMPLETE_TASK') {
        const plans = JSON.parse(localStorage.getItem('last_minute_saver_plans') || '[]');
        const targetPlan = plans.find((p: any) => p.id === payload.planId);
        if (targetPlan) {
          const task = targetPlan.tasks.find((t: any) => t.id === payload.taskId);
          if (task) {
            task.completed = true;
            task.completedAt = new Date().toISOString();
          }
          localStorage.setItem('last_minute_saver_plans', JSON.stringify(plans));
        } else {
          return false;
        }
      }

      // DISPATCH THE CUSTOM NOTIFICATION EVENT TO UPDATE CURRENT TAB STATE IN TIME WITHOUT RE-MOUNTING
      window.dispatchEvent(new CustomEvent('app-state-updated'));
      return true;

    } catch (e) {
      console.error("Local database sync error", e);
      return false;
    }
  };

  const clearHistory = () => {
    setHistory([]);
  };

  return (
    <div id="voice-assistant-root" className="fixed bottom-6 right-6 z-50 font-mono">
      {/* WIDGET CLOSED TRIGGER BUTTON OR PULSING WAKE ORB */}
      <div className="flex items-center gap-2">
        {/* Glowing wake feedback indicator */}
        {wakeWordMatchText && (
          <div className="bg-emerald-950/90 text-emerald-400 text-[10px] font-bold px-3 py-1.5 rounded-xl border border-emerald-800 animate-bounce max-w-xs shadow-lg">
            ⚡ {wakeWordMatchText}
          </div>
        )}

        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`h-14 w-14 rounded-full flex items-center justify-center shadow-2xl relative cursor-pointer border transition-all duration-300 ${
            isListeningCommand 
              ? 'bg-rose-600 hover:bg-rose-700 border-rose-500 scale-110 animate-pulse'
              : isProcessing
              ? 'bg-amber-600 hover:bg-amber-700 border-amber-500'
              : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 hover:scale-105'
          }`}
          title="Open Voice Commander"
        >
          {isListeningCommand ? (
            <span className="absolute inset-0 rounded-full bg-rose-500/20 animate-ping" />
          ) : isProcessing ? (
            <span className="absolute inset-0 rounded-full bg-amber-500/20 animate-ping" />
          ) : permissionError ? (
            <span className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-rose-500 border-2 border-zinc-950 animate-pulse" />
          ) : isBackgroundListening ? (
            <span className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-emerald-500 border-2 border-zinc-950 animate-pulse" />
          ) : null}

          {isListeningCommand ? (
            <Mic className="h-6 w-6 text-white" />
          ) : isProcessing ? (
            <Loader2 className="h-6 w-6 text-white animate-spin" />
          ) : permissionError ? (
            <Bot className="h-6 w-6 text-rose-500" />
          ) : (
            <Bot className={`h-6 w-6 ${isBackgroundListening ? 'text-emerald-400' : 'text-zinc-400'}`} />
          )}
        </button>
      </div>

      {/* DETAILED VOICE VOICE COMMAND CONTROL CENTER */}
      {isOpen && (
        <div className="absolute bottom-16 right-0 w-80 md:w-96 bg-zinc-950 border border-zinc-850 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[500px]">
          {/* HEADER */}
          <div className="bg-zinc-900/85 px-4 py-3 border-b border-zinc-850 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-rose-500 animate-pulse" />
              <span className="text-[11px] font-extrabold text-zinc-100 uppercase tracking-widest">TACTICAL VOICE CONTROL</span>
            </div>
            
            <div className="flex items-center gap-1.5">
              {/* Mute output speech synthesis toggle */}
              <button
                type="button"
                onClick={() => setSpeechMuted(!speechMuted)}
                className={`p-1.5 rounded-lg border transition-colors ${
                  speechMuted 
                    ? 'border-zinc-800 text-zinc-500 hover:bg-zinc-900' 
                    : 'border-zinc-850 text-rose-400 hover:bg-zinc-900 bg-rose-950/10'
                }`}
                title={speechMuted ? "Unmute Assistant Voice Out" : "Mute Assistant Voice Out"}
              >
                {speechMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>



              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* ACTIVE STREAMING SCREEN */}
          <div className="p-4 bg-zinc-950 space-y-4 overflow-y-auto flex-1">
            
            {/* SPEECH NOT SUPPORTED ERROR BANNER */}
            {!isSupported && (
              <div className="bg-rose-950/30 border border-rose-900/50 rounded-xl p-3 text-[10px] text-rose-400 space-y-1">
                <p className="font-bold">⚠️ COGNITIVE INTERFACE UNAVAILABLE</p>
                <p className="text-zinc-400 leading-relaxed">
                  Your browser does not support Web Speech Recognition. Please use **Chrome, Edge, or Safari** on desktop for full voice capabilities.
                </p>
              </div>
            )}

            {/* SPEECH PERMISSION BLOCKED ERROR BANNER */}
            {isSupported && permissionError && (
              <div className="bg-rose-950/20 border border-rose-900/40 rounded-xl p-3.5 text-[10px] space-y-2.5">
                <div className="flex items-start gap-2 text-rose-400">
                  <MicOff className="h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-bold">⚠️ MICROPHONE ACCESS BLOCKED</p>
                    <p className="text-zinc-400 mt-0.5 leading-relaxed">
                      Microphone permission was denied, blocked by the browser, or requires user interaction to enable.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={requestMicrophonePermission}
                  className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all text-[10px] uppercase font-mono tracking-wider cursor-pointer shadow-md"
                >
                  <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                  Grant / Activate Microphone
                </button>
              </div>
            )}

            {/* QUICK WAKEWORD REMINDER */}
            {isSupported && isBackgroundListening && !permissionError && (
              <div className="bg-zinc-900/40 border border-zinc-850 p-2.5 rounded-xl flex items-center gap-2 text-[9px] text-zinc-400">
                <HelpCircle className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                <p className="leading-tight">
                  Say <strong className="text-emerald-400 font-bold uppercase">"Sergeant"</strong>, <strong className="text-emerald-400 font-bold uppercase">"Coach"</strong> or <strong className="text-emerald-400 font-bold uppercase">"Buddy"</strong> out loud to wake me up!
                </p>
              </div>
            )}

            {/* VOICE LEVEL SOUNDWAVE INTERFACE */}
            {isListeningCommand && (
              <div className="bg-rose-950/10 border border-rose-900/20 p-4 rounded-xl flex flex-col items-center justify-center space-y-3.5 animate-pulse">
                <div className="flex gap-1.5 justify-center items-center h-8">
                  <div className="w-1 bg-rose-500 rounded-full h-3 animate-[bounce_0.8s_infinite_100ms]" />
                  <div className="w-1 bg-rose-400 rounded-full h-6 animate-[bounce_0.8s_infinite_200ms]" />
                  <div className="w-1 bg-rose-500 rounded-full h-8 animate-[bounce_0.8s_infinite_300ms]" />
                  <div className="w-1 bg-rose-600 rounded-full h-5 animate-[bounce_0.8s_infinite_400ms]" />
                  <div className="w-1 bg-rose-500 rounded-full h-2 animate-[bounce_0.8s_infinite_500ms]" />
                </div>
                <p className="text-[10px] text-rose-400 font-bold font-mono tracking-wider uppercase">Listening to Strategic Command...</p>
              </div>
            )}

            {/* LIVE TRANSCRIPT SCREEN */}
            {transcriptText && (
              <div className="space-y-1">
                <span className="text-[8px] font-bold text-zinc-500 font-mono uppercase tracking-wider">YOUR VOICE COMMAND:</span>
                <div className="bg-zinc-900 p-3 rounded-xl border border-zinc-850 text-xs text-zinc-200 leading-relaxed font-mono italic">
                  "{transcriptText}"
                </div>
              </div>
            )}

            {/* COACH VOICE ANSWER SCREEN */}
            {coachSpeechText && (
              <div className="space-y-1">
                <span className="text-[8px] font-bold text-rose-500 font-mono uppercase tracking-wider">
                  {coachId === 'sergeant' ? 'SERGEANT STEEL' : coachId === 'anxious' ? 'ANXIOUS PLANNER' : 'NO-NONSENSE COACH'}:
                </span>
                <div className="bg-zinc-900 border border-rose-950/20 p-3.5 rounded-xl text-xs text-zinc-100 font-mono leading-relaxed relative overflow-hidden">
                  <div className="absolute right-0 top-0 h-10 w-10 bg-rose-500/5 rounded-full blur-xl pointer-events-none" />
                  {coachSpeechText}
                </div>
              </div>
            )}

            {/* CONTROLS AREA */}
            {isSupported && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleToggleManualListen}
                  className={`flex-1 py-2.5 rounded-xl font-mono text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all duration-300 cursor-pointer ${
                    isListeningCommand
                      ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-lg'
                      : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-zinc-800'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>{isListeningCommand ? "Stop & Process" : "Click to Speak"}</span>
                </button>
              </div>
            )}

            {/* RECENT ACTIONS HISTORY */}
            {history.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="flex justify-between items-center text-[8px] font-bold text-zinc-500 tracking-wider">
                  <span>LOG HISTORY MATRIX</span>
                  <button
                    type="button"
                    onClick={clearHistory}
                    className="hover:text-rose-400 text-zinc-600 underline font-mono flex items-center gap-0.5 cursor-pointer"
                  >
                    <Trash2 className="h-2.5 w-2.5" />
                    <span>Clear</span>
                  </button>
                </div>

                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {history.map((turn) => (
                    <div key={turn.id} className="p-2.5 bg-zinc-950/50 border border-zinc-850/80 rounded-lg text-[9px] space-y-1">
                      <div className="flex justify-between text-zinc-500">
                        <span>{turn.timestamp}</span>
                        <span className={`font-bold ${
                          turn.actionDetected === 'NONE' 
                            ? 'text-zinc-500' 
                            : turn.actionDetected === 'CLARIFY'
                            ? 'text-yellow-500'
                            : 'text-emerald-400'
                        }`}>
                          {turn.actionDetected}
                        </span>
                      </div>
                      <p className="text-zinc-300 leading-tight">
                        <span className="text-zinc-500 font-bold uppercase mr-1">Voice:</span>
                        "{turn.userText}"
                      </p>
                      <p className="text-zinc-400 leading-tight border-t border-zinc-900/50 pt-1">
                        <span className="text-rose-500/80 font-bold uppercase mr-1">Reply:</span>
                        {turn.coachResponse}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>

          {/* FOOTER */}
          <div className="bg-zinc-900/50 px-4 py-2 border-t border-zinc-850 text-[8px] text-zinc-600 flex justify-between font-mono">
            <span>COACH PERSONALITY: {coachId.toUpperCase()}</span>
            <span>STATUS: ACTIVE RADAR</span>
          </div>
        </div>
      )}
    </div>
  );
}
