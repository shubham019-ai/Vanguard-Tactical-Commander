import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Calendar, RotateCcw, AlertTriangle, ShieldCheck, HelpCircle, Mic, MicOff } from 'lucide-react';
import { DEADLINE_PRESETS, PERSONALITIES } from '../utils';

interface DeadlineInputProps {
  onSubmit: (prompt: string, coachId: string) => void;
  isLoading: boolean;
}

const LOADING_MESSAGES = [
  "DEPLOYING AI INTERCEPTION ENGINE...",
  "EXTRACTING CRITICAL OBJECTIVE STRATEGY...",
  "CALCULATING TIME-TO-PANIC BUFFER...",
  "AUTONOMOUSLY RECONSTRUCTING TIMELINES...",
  "STRESS-TESTING CRON SHIFTS...",
  "WRITING THE LAST-MINUTE GUARANTEE PLAN..."
];

export default function DeadlineInput({ onSubmit, isLoading }: DeadlineInputProps) {
  const [prompt, setPrompt] = useState('');
  const [selectedCoach, setSelectedCoach] = useState('sergeant');
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);

  // Cycle through stress loading messages
  useEffect(() => {
    if (!isLoading) return;
    const interval = setInterval(() => {
      setLoadingMsgIdx((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 2500);
    return () => clearInterval(interval);
  }, [isLoading]);

  // Clean speech recognition instance on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (e) {}
      }
    };
  }, []);

  const startListening = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;;
    if (!SpeechRecognition) {
      setSpeechError("Voice input is not supported in this browser.");
      return;
    }

    setSpeechError(null);
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      if (transcript) {
        const updated = (prompt ? `${prompt} ${transcript}` : transcript).trim();
        setPrompt(updated);
        // Automatically trigger FORCE INTERCEPT when speaking stops
        if (updated) {
          setTimeout(() => {
            onSubmit(updated, selectedCoach);
          }, 300);
        }
      }
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error:", event.error);
      if (event.error !== 'aborted') {
        setSpeechError(`Voice interception error: ${event.error}`);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    try {
      recognition.start();
    } catch (e) {
      console.error(e);
      setIsListening(false);
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {
        console.error(e);
      }
    }
    setIsListening(false);
  };

  const toggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isLoading) return;
    onSubmit(prompt.trim(), selectedCoach);
  };

  const handlePresetClick = (presetText: string) => {
    setPrompt(presetText);
  };

  const coach = PERSONALITIES.find(p => p.id === selectedCoach) || PERSONALITIES[0];

  return (
    <div className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-5 md:p-6 mb-6">
      <div className="flex items-center justify-between gap-4 mb-4">
        <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
          <Calendar className="h-5 w-5 text-rose-500" />
          Capture New Deadline Intent
        </h2>
        
        {/* Coach Selector */}
        <div className="flex items-center gap-2">
          <label className="text-xs text-zinc-500 font-mono hidden sm:inline-block">TACTICAL ADVISOR:</label>
          <div className="flex rounded-lg bg-zinc-950 p-1 border border-zinc-800">
            {PERSONALITIES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedCoach(p.id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-all duration-200 flex items-center gap-1 ${
                  selectedCoach === p.id
                    ? 'bg-zinc-800 text-zinc-100 ring-1 ring-zinc-700/50 shadow-md'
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

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="relative">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={isLoading}
            placeholder="Describe your deadline in passive language... (e.g. 'I need to write a 1000-word case study on Tesla due tomorrow at 6pm')"
            className="w-full h-28 bg-zinc-950 border border-zinc-800 text-zinc-200 placeholder-zinc-600 rounded-xl p-4 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/50 focus:border-rose-500 transition-all resize-none font-mono"
            required
          />
          <div className="absolute bottom-3 right-3 text-[10px] text-zinc-500 font-mono pointer-events-none">
            {prompt.length} chars
          </div>
        </div>

        {speechError && (
          <div className="text-xs text-rose-400 font-mono mt-1 flex items-center gap-1">
            <AlertTriangle className="h-3.5 w-3.5 animate-bounce" />
            {speechError}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-1">
          {/* Preset Buttons */}
          <div className="flex flex-wrap gap-2 max-w-full sm:max-w-[70%]">
            {DEADLINE_PRESETS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handlePresetClick(preset.text)}
                disabled={isLoading}
                className="text-[11px] px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 hover:border-zinc-700 transition-all font-sans cursor-pointer whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex gap-2 justify-end sm:w-auto w-full">
            <button
              type="button"
              onClick={toggleListening}
              disabled={isLoading}
              className={`px-3.5 py-2 rounded-xl border font-bold font-mono text-xs tracking-wider flex items-center justify-center gap-1.5 transition-all duration-300 sm:w-auto w-full cursor-pointer ${
                isListening
                  ? 'bg-rose-950/50 hover:bg-rose-900/55 border-rose-600 text-rose-300 animate-pulse ring-2 ring-rose-500/20'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
              }`}
              title="Voice-Enabled Interception"
            >
              {isListening ? (
                <>
                  <MicOff className="h-4 w-4 animate-bounce text-rose-500" />
                  <span>STOP</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4 text-rose-500" />
                  <span>VOICE INPUT</span>
                </>
              )}
            </button>

            <button
              type="submit"
              disabled={!prompt.trim() || isLoading}
              className={`px-5 py-2 rounded-xl font-bold font-mono text-sm tracking-wide flex items-center justify-center gap-2 transition-all duration-300 sm:w-auto w-full ${
                !prompt.trim() || isLoading
                  ? 'bg-zinc-800 border border-zinc-700 text-zinc-500 cursor-not-allowed'
                  : 'bg-rose-600 hover:bg-rose-500 text-white ring-2 ring-rose-500/20 active:translate-y-0.5 cursor-pointer shadow-lg shadow-rose-950/40 border border-rose-500'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              {isLoading ? 'ANALYZING...' : 'FORCE INTERCEPT'}
            </button>
          </div>
        </div>
      </form>

      {/* Loading Overlay state inside Input */}
      {isLoading && (
        <div className="mt-5 p-5 bg-zinc-950 border border-red-950/40 rounded-xl flex items-center justify-between gap-4 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="relative flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-2 border-rose-500 border-t-transparent" />
              <div className="absolute h-2 w-2 rounded-full bg-rose-500" />
            </div>
            <div>
              <div className="text-xs font-mono font-black text-rose-500 tracking-widest">{LOADING_MESSAGES[loadingMsgIdx]}</div>
              <div className="text-[10px] font-mono text-zinc-500 mt-0.5">Tactfulness fully disabled. Constructing rigid timeline metrics...</div>
            </div>
          </div>
          <AlertTriangle className="h-5 w-5 text-amber-500 hidden sm:block animate-bounce" />
        </div>
      )}

      {/* Coach Info Box */}
      <div className={`mt-4 p-3.5 rounded-xl border flex gap-3 text-xs leading-relaxed transition-all duration-300 ${coach.colorClass}`}>
        <div className="text-2xl select-none">{coach.avatar}</div>
        <div>
          <div className="font-bold flex items-center gap-1.5 uppercase font-mono tracking-wider mb-0.5">
            {coach.name}
            <span className="text-[9px] bg-zinc-900 border border-zinc-800 text-zinc-400 px-1 rounded lowercase font-normal italic tracking-normal">
              active advisor
            </span>
          </div>
          <p className="text-zinc-300 italic">
            "{coach.tone}"
          </p>
        </div>
      </div>
    </div>
  );
}
