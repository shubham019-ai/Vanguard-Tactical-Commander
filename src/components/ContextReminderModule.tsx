import React, { useState, useEffect, useRef } from 'react';
import {
  MapPin,
  Bell,
  BellOff,
  Activity,
  RefreshCw,
  Plus,
  Trash2,
  AlertTriangle,
  Terminal,
  Download,
  Check,
  Zap,
  Target,
  Compass,
  Clock,
  Navigation,
  Eye,
  EyeOff
} from 'lucide-react';
import { ContextReminder, DeadlinePlan, Habit, Subtask, ReminderTriggerType, ReminderItemType } from '../types';

interface ContextReminderModuleProps {
  coachId: string;
}

interface ServerCronLog {
  id: string;
  timestamp: string;
  latLng?: string;
  remindersCount: number;
  triggeredCount: number;
  idleState: string;
  notes: string;
}

// Coordinate presets for testing geospatial triggers
const DEFAULT_LOCATION_PRESETS: Array<{ name: string; latitude: number; longitude: number; desc: string; isDefault?: boolean }> = [];

export default function ContextReminderModule({ coachId }: ContextReminderModuleProps) {
  // Dynamic Location Presets State
  const [locationPresets, setLocationPresets] = useState<Array<{ name: string; latitude: number; longitude: number; desc: string; isDefault?: boolean }>>(() => {
    const saved = localStorage.getItem('last_minute_saver_location_presets');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Filter out the old system default presets so they are removed for the user
          return parsed.filter(p => !p.isDefault);
        }
      } catch (e) { console.error(e); }
    }
    return DEFAULT_LOCATION_PRESETS;
  });

  // Sync presets to localStorage
  useEffect(() => {
    localStorage.setItem('last_minute_saver_location_presets', JSON.stringify(locationPresets));
  }, [locationPresets]);

  // Form states for creating custom presets
  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetLat, setNewPresetLat] = useState('');
  const [newPresetLng, setNewPresetLng] = useState('');
  const [newPresetDesc, setNewPresetDesc] = useState('');
  const [showAddPresetForm, setShowAddPresetForm] = useState(false);
  const [isGrabbingLocation, setIsGrabbingLocation] = useState(false);
  const [presetFormError, setPresetFormError] = useState<string | null>(null);
  // Reminders list state (stored in localStorage)
  const [reminders, setReminders] = useState<ContextReminder[]>(() => {
    const saved = localStorage.getItem('last_minute_saver_reminders');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { console.error(e); }
    }
    return [
      {
        id: "r-1",
        title: "Buy military-grade espresso beans at Coffee Outpost",
        itemType: "CUSTOM" as const,
        triggerType: "LOCATION" as const,
        latitude: 37.7891,
        longitude: -122.4014,
        radiusMeters: 200,
        locationName: "Vanguard Coffee Outpost",
        triggerOnActiveState: false,
        isActive: true,
        isTriggered: false,
        createdAt: new Date().toISOString()
      },
      {
        id: "r-2",
        title: "Focus: Execute 2-Hour Deep Code Blitz",
        itemType: "HABIT" as const,
        referenceId: "h-1", // Links to first habit
        triggerType: "IDLE_RESUME" as const,
        triggerOnActiveState: true,
        isActive: true,
        isTriggered: false,
        createdAt: new Date().toISOString()
      }
    ];
  });

  // Source list data to link reminders to
  const [availableTasks, setAvailableTasks] = useState<Subtask[]>([]);
  const [availableHabits, setAvailableHabits] = useState<Habit[]>([]);

  // User coordinate state
  const [latitude, setLatitude] = useState<number>(37.7749); // Default to Command HQ
  const [longitude, setLongitude] = useState<number>(-122.4194);
  const [isTrackingLocation, setIsTrackingLocation] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  // Idle and Visibility state
  const [isIdle, setIsIdle] = useState<boolean>(false);
  const [isTabVisible, setIsTabVisible] = useState<boolean>(true);
  const [secondsIdle, setSecondsIdle] = useState<number>(0);

  // Form states for creating reminders
  const [showHowItWorks, setShowHowItWorks] = useState<boolean>(true);
  const [newTitle, setNewTitle] = useState<string>('');
  const [newTriggerType, setNewTriggerType] = useState<ReminderTriggerType>('LOCATION');
  const [newItemType, setNewItemType] = useState<ReminderItemType>('CUSTOM');
  const [newRefId, setNewRefId] = useState<string>('');
  const [newLocationPreset, setNewLocationPreset] = useState<number>(0);
  const [newRadius, setNewRadius] = useState<number>(150);
  const [newDelayMinutes, setNewDelayMinutes] = useState<number>(5);

  // Push notification permission
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');

  // Server task runner log state
  const [serverLogs, setServerLogs] = useState<ServerCronLog[]>([]);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);

  // Flash alerts container for active overlay reminders
  const [activeAlerts, setActiveAlerts] = useState<Array<{
    id: string;
    title: string;
    message: string;
    urgentLevel: "CRITICAL" | "HIGH" | "MEDIUM";
    actionableStep: string;
  }>>([]);

  // PWA manifest beforeinstallprompt
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);

  const idleIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const serverEvaluationIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Keep refs of latest states to prevent infinite dependency evaluation loops
  const remindersRef = useRef(reminders);
  const latitudeRef = useRef(latitude);
  const longitudeRef = useRef(longitude);
  const isIdleRef = useRef(isIdle);
  const isTabVisibleRef = useRef(isTabVisible);
  const coachIdRef = useRef(coachId);

  // Keep them continuously updated to current values on each render
  remindersRef.current = reminders;
  latitudeRef.current = latitude;
  longitudeRef.current = longitude;
  isIdleRef.current = isIdle;
  isTabVisibleRef.current = isTabVisible;
  coachIdRef.current = coachId;

  // Save reminders list to localStorage
  useEffect(() => {
    localStorage.setItem('last_minute_saver_reminders', JSON.stringify(reminders));
  }, [reminders]);

  // Reactive listener for voice mutations
  useEffect(() => {
    const handleUpdate = () => {
      const savedReminders = localStorage.getItem('last_minute_saver_reminders');
      if (savedReminders) {
        try { setReminders(JSON.parse(savedReminders)); } catch (e) {}
      }
      const savedPresets = localStorage.getItem('last_minute_saver_location_presets');
      if (savedPresets) {
        try { setLocationPresets(JSON.parse(savedPresets).filter((p: any) => !p.isDefault)); } catch (e) {}
      }
    };
    window.addEventListener('app-state-updated', handleUpdate);
    return () => window.removeEventListener('app-state-updated', handleUpdate);
  }, []);

  // Load plans & habits lists for links
  useEffect(() => {
    const plansSaved = localStorage.getItem('last_minute_saver_plans');
    if (plansSaved) {
      try {
        const parsedPlans: DeadlinePlan[] = JSON.parse(plansSaved);
        const subtasks: Subtask[] = [];
        parsedPlans.forEach(plan => {
          if (plan.tasks) {
            plan.tasks.forEach(task => {
              if (!task.completed) {
                // Prepend plan name to keep user context clear
                subtasks.push({
                  ...task,
                  taskDescription: `[${plan.deadlineTitle}] ${task.taskDescription}`
                });
              }
            });
          }
        });
        setAvailableTasks(subtasks);
      } catch (err) {
        console.error("Failed to parse linked plans:", err);
      }
    }

    const habitsSaved = localStorage.getItem('last_minute_saver_habits');
    if (habitsSaved) {
      try {
        const parsedHabits: Habit[] = JSON.parse(habitsSaved);
        setAvailableHabits(parsedHabits);
      } catch (err) {
        console.error("Failed to parse linked habits:", err);
      }
    }

    // Capture Notification permission status
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
    }

    // Capture PWA installation capability
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    });
  }, []);

  // Idle awareness mechanics
  useEffect(() => {
    const handleActivity = () => {
      setIsIdle(false);
      setSecondsIdle(0);
    };

    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('keypress', handleActivity);
    window.addEventListener('scroll', handleActivity);
    window.addEventListener('click', handleActivity);

    idleIntervalRef.current = setInterval(() => {
      setSecondsIdle(prev => {
        const next = prev + 1;
        if (next >= 15) {
          setIsIdle(true);
        }
        return next;
      });
    }, 1000);

    // Visibility awareness mechanics
    const handleVisibilityChange = () => {
      const visible = document.visibilityState === 'visible';
      setIsTabVisible(visible);
      // Immediately evaluate when transitioning from invisible to visible
      if (visible) {
        triggerServerEvaluation();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (idleIntervalRef.current) clearInterval(idleIntervalRef.current);
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('keypress', handleActivity);
      window.removeEventListener('scroll', handleActivity);
      window.removeEventListener('click', handleActivity);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Set up continuous server task runner evaluation (Simulated Cron Trigger every 6s)
  useEffect(() => {
    // Initial fetch of logs and trigger first evaluation on mount
    fetchServerLogs();
    triggerServerEvaluation();

    serverEvaluationIntervalRef.current = setInterval(() => {
      triggerServerEvaluation();
    }, 6000);

    return () => {
      if (serverEvaluationIntervalRef.current) clearInterval(serverEvaluationIntervalRef.current);
    };
  }, []); // Run ONCE on component mount to avoid any infinite loop

  const fetchServerLogs = async () => {
    try {
      const res = await fetch("/api/reminders/logs");
      if (res.ok) {
        const data = await res.json();
        setServerLogs(data.logs || []);
      }
    } catch (err) {
      console.error("Failed to fetch server logs:", err);
    }
  };

  // Evaluate reminder conditions on the Server Geospatial backend
  const triggerServerEvaluation = async () => {
    if (isEvaluating) return;
    setIsEvaluating(true);

    try {
      const response = await fetch("/api/reminders/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reminders: remindersRef.current,
          location: { latitude: latitudeRef.current, longitude: longitudeRef.current },
          isIdle: isIdleRef.current,
          isTabVisible: isTabVisibleRef.current,
          coachId: coachIdRef.current
        })
      });

      if (response.ok) {
        const data = await response.json();
        
        // Update local status states
        if (data.reminders) {
          const hasChanged = JSON.stringify(data.reminders) !== JSON.stringify(remindersRef.current);
          if (hasChanged) {
            setReminders(data.reminders);
          }
        }

        // Fire local/system desktop notifications for triggered alerts
        if (data.triggeredAlerts && data.triggeredAlerts.length > 0) {
          data.triggeredAlerts.forEach((alert: any) => {
            // Add to active modal alerts in foreground UI
            setActiveAlerts(prev => {
              if (prev.some(a => a.id === alert.reminderId)) return prev;
              return [...prev, {
                id: alert.reminderId,
                title: alert.title,
                message: alert.message,
                urgentLevel: alert.urgentLevel,
                actionableStep: alert.actionableStep
              }];
            });

            // Dispatch desktop system notification
            triggerDesktopNotification(alert);
          });
        }
      }
    } catch (err) {
      console.error("Backend reminders evaluation crashed:", err);
    } finally {
      setIsEvaluating(false);
      fetchServerLogs();
    }
  };

  // Trigger system notification
  const triggerDesktopNotification = (alert: any) => {
    // 1. Service Worker Post Message
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'TRIGGER_NOTIFICATION',
        title: `🚨 TACTICAL ALERT: ${alert.urgentLevel}`,
        body: `${alert.message}\nAction: ${alert.actionableStep}`,
        urgency: alert.urgentLevel
      });
    } else if (Notification.permission === 'granted') {
      // Fallback: Default Foreground API
      new Notification(`🚨 TACTICAL ALERT: ${alert.urgentLevel}`, {
        body: `${alert.message}\nAction: ${alert.actionableStep}`,
        icon: 'https://img.icons8.com/color/192/000000/alarm-clock.png'
      });
    }
  };

  // Get live geolocation coordinates
  const requestLiveLocation = () => {
    if (!navigator.geolocation) {
      setGeoError("Geolocation is not supported by this browser.");
      return;
    }

    setIsTrackingLocation(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude);
        setLongitude(position.coords.longitude);
        setIsTrackingLocation(false);
      },
      (error) => {
        console.warn("[Context Reminders] Handle position fetch fallback gracefully:", error ? error.message : "unavailable");
        setGeoError(`Location Access Denied: ${error ? error.message : "Unavailable in frame"}. Using default preset Command HQ.`);
        setIsTrackingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Request notifications permission
  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      alert("This browser does not support desktop notifications.");
      return;
    }

    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
  };

  // Create new reminder point
  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
    
    let computedTitle = newTitle.trim();
    
    // Automatically fill title if linking a task/habit
    if (newItemType === 'TASK' && newRefId) {
      const matched = availableTasks.find(t => t.id === newRefId);
      if (matched) computedTitle = `Complete task: ${matched.taskDescription}`;
    } else if (newItemType === 'HABIT' && newRefId) {
      const matched = availableHabits.find(h => h.id === newRefId);
      if (matched) computedTitle = `Reinforce streak: ${matched.title}`;
    }

    if (!computedTitle) {
      alert("Provide a description or select an object to link.");
      return;
    }

    const newRem: ContextReminder = {
      id: `rem-${Date.now()}`,
      title: computedTitle,
      itemType: newItemType,
      referenceId: newRefId || undefined,
      triggerType: newTriggerType,
      isActive: true,
      isTriggered: false,
      createdAt: new Date().toISOString(),
      triggerOnActiveState: newTriggerType === 'IDLE_RESUME'
    };

    if (newTriggerType === 'LOCATION') {
      const preset = locationPresets[newLocationPreset];
      if (!preset) {
        alert("Invalid location preset selected.");
        return;
      }
      newRem.latitude = preset.latitude;
      newRem.longitude = preset.longitude;
      newRem.radiusMeters = newRadius;
      newRem.locationName = preset.name;
    } else if (newTriggerType === 'TIME_GAP') {
      const sched = new Date();
      sched.setMinutes(sched.getMinutes() + newDelayMinutes);
      newRem.scheduledTime = sched.toISOString();
      newRem.delayMinutes = newDelayMinutes;
    }

    setReminders(prev => [newRem, ...prev]);
    
    // Reset form fields
    setNewTitle('');
    setNewRefId('');
    alert("Context Reminder inserted into tactical queue successfully.");
  };

  // Remove reminder
  const deleteReminder = (id: string) => {
    setReminders(prev => prev.filter(r => r.id !== id));
  };

  // Add a brand new custom location preset
  const handleAddCustomPreset = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newPresetName.trim();
    const lat = parseFloat(newPresetLat);
    const lng = parseFloat(newPresetLng);
    const desc = newPresetDesc.trim() || "Custom added coordinates";

    if (!name) {
      alert("Please provide a name for the location preset.");
      return;
    }
    if (isNaN(lat) || lat < -90 || lat > 90) {
      alert("Please enter a valid Latitude (-90 to 90).");
      return;
    }
    if (isNaN(lng) || lng < -180 || lng > 180) {
      alert("Please enter a valid Longitude (-180 to 180).");
      return;
    }

    const newPreset = { name, latitude: lat, longitude: lng, desc, isDefault: false };
    setLocationPresets(prev => [...prev, newPreset]);
    
    // Reset form
    setNewPresetName('');
    setNewPresetLat('');
    setNewPresetLng('');
    setNewPresetDesc('');
    setShowAddPresetForm(false);
    setPresetFormError(null);
  };

  // Delete a custom preset
  const deletePreset = (idx: number) => {
    const presetToDelete = locationPresets[idx];
    if (presetToDelete?.isDefault) {
      alert("Default system presets cannot be deleted.");
      return;
    }
    setLocationPresets(prev => prev.filter((_, i) => i !== idx));
    // Reset preset selector in creator if deleted the selected one
    if (newLocationPreset === idx) {
      setNewLocationPreset(0);
    }
  };

  // Grab active browser coords to fill preset form
  const grabBrowserCoordsForPreset = () => {
    if (!navigator.geolocation) {
      setPresetFormError("Geolocation is not supported by your browser.");
      return;
    }
    setIsGrabbingLocation(true);
    setPresetFormError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setNewPresetLat(position.coords.latitude.toFixed(6));
        setNewPresetLng(position.coords.longitude.toFixed(6));
        setIsGrabbingLocation(false);
      },
      (error) => {
        console.warn("[Context Reminders] Custom preset location grab fell back:", error ? error.message : "unavailable");
        setPresetFormError(`Could not retrieve browser position: ${error ? error.message : "Permission blocked"}`);
        setIsGrabbingLocation(false);
      },
      { enableHighAccuracy: true }
    );
  };

  // Force trigger evaluation manually
  const forceManualTrigger = async (id: string) => {
    setReminders(prev => prev.map(r => {
      if (r.id === id) {
        return {
          ...r,
          triggerType: 'MANUAL',
          isTriggered: false, // reset so evaluation can hit it
          isActive: true
        };
      }
      return r;
    }));
    setTimeout(() => triggerServerEvaluation(), 100);
  };

  // Re-enable triggered reminder to test again
  const reactivateReminder = (id: string) => {
    setReminders(prev => prev.map(r => {
      if (r.id === id) {
        // If it was scheduled time, push schedule forward
        let schedTime = r.scheduledTime;
        if (r.triggerType === 'TIME_GAP' && r.delayMinutes) {
          const next = new Date();
          next.setMinutes(next.getMinutes() + r.delayMinutes);
          schedTime = next.toISOString();
        }
        return {
          ...r,
          isTriggered: false,
          isActive: true,
          scheduledTime: schedTime
        };
      }
      return r;
    }));
  };

  // Trigger PWA installation prompt
  const installPWA = () => {
    if (!deferredInstallPrompt) {
      alert("PWA is already installed or your browser doesn't meet the requirements.");
      return;
    }
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then((choiceResult: any) => {
      if (choiceResult.outcome === 'accepted') {
        console.log('User accepted the PWA install prompt');
      }
      setDeferredInstallPrompt(null);
    });
  };

  // Calculate coordinates distance for visual gauges
  const getDistanceToPresetStr = (lat: number, lng: number) => {
    // Haversine formula local representation
    const R = 6371e3; // meters
    const r1 = latitude * Math.PI / 180;
    const r2 = lat * Math.PI / 180;
    const deltaLat = (lat - latitude) * Math.PI / 180;
    const deltaLon = (lng - longitude) * Math.PI / 180;

    const a = Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
              Math.cos(r1) * Math.cos(r2) *
              Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const dist = R * c;

    if (dist > 1000) return `${(dist / 1000).toFixed(2)} km`;
    return `${dist.toFixed(0)} meters`;
  };

  // Calculate percentage close for visual map-pin bars
  const getProximityPercentage = (lat?: number, lng?: number, radius?: number) => {
    if (lat === undefined || lng === undefined) return 0;
    const limit = radius || 100;
    
    const R = 6371e3;
    const r1 = latitude * Math.PI / 180;
    const r2 = lat * Math.PI / 180;
    const deltaLat = (lat - latitude) * Math.PI / 180;
    const deltaLon = (lng - longitude) * Math.PI / 180;

    const a = Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
              Math.cos(r1) * Math.cos(r2) *
              Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const dist = R * c;

    if (dist <= limit) return 100; // already breached
    const maxReferenceDistance = limit * 6; // visual reference limit
    const percentage = Math.max(0, 100 - ((dist - limit) / maxReferenceDistance) * 100);
    return percentage;
  };

  return (
    <div id="reminder-module-root" className="space-y-6">

      {/* ACTIVES OVERLAY FLOATING DISCIPLINE NOTIFICATION BLOCKS */}
      {activeAlerts.length > 0 && (
        <div className="fixed inset-x-4 top-24 z-50 flex flex-col gap-4 max-w-md mx-auto animate-bounce-short">
          {activeAlerts.map(alert => (
            <div
              key={alert.id}
              className={`p-5 rounded-2xl border backdrop-blur-xl shadow-2xl flex flex-col gap-3 relative overflow-hidden transition-all duration-300 ${
                alert.urgentLevel === 'CRITICAL'
                  ? 'bg-rose-950/95 border-rose-600 shadow-rose-600/20'
                  : alert.urgentLevel === 'HIGH'
                  ? 'bg-amber-950/95 border-amber-500 shadow-amber-500/20'
                  : 'bg-zinc-900/95 border-zinc-700 shadow-zinc-950'
              }`}
            >
              {/* Corner Accent badge */}
              <div className="absolute top-0 right-0 p-1.5 font-mono text-[8px] font-black tracking-widest uppercase rounded-bl-xl bg-zinc-950 text-rose-500">
                {alert.urgentLevel} PRIORITY
              </div>

              <div className="flex items-start gap-3">
                <div className={`p-2 rounded-xl mt-1 ${
                  alert.urgentLevel === 'CRITICAL' ? 'bg-rose-900 text-rose-100' : 'bg-amber-900 text-amber-100'
                }`}>
                  <AlertTriangle className="h-5 w-5 animate-pulse" />
                </div>
                <div>
                  <h4 className="font-sans font-extrabold tracking-tight text-zinc-100 leading-tight">
                    {alert.title}
                  </h4>
                  <p className="mt-1 text-xs text-zinc-300 font-mono italic leading-relaxed">
                    "{alert.message}"
                  </p>
                </div>
              </div>

              {/* Action Plan */}
              <div className="mt-2 bg-zinc-950/80 p-3 rounded-xl border border-zinc-800 flex items-center justify-between">
                <div>
                  <span className="block text-[8px] text-zinc-500 font-mono tracking-widest uppercase">IMMEDIATE BATTLE PLAN:</span>
                  <span className="text-xs font-black text-rose-400 font-mono tracking-wide">{alert.actionableStep}</span>
                </div>
                <button
                  onClick={() => {
                    setActiveAlerts(prev => prev.filter(a => a.id !== alert.id));
                    reactivateReminder(alert.id);
                  }}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-mono text-[10px] font-bold rounded-lg cursor-pointer transition-colors"
                >
                  DISMISS & SNOOZE
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* EXPLANATORY ONBOARDING GUIDE */}
      <div className="bg-zinc-900/30 border border-zinc-850 rounded-2xl p-6 relative overflow-hidden transition-all">
        {/* Glow accent */}
        <div className="absolute -right-16 -top-16 w-48 h-48 bg-rose-500/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <Compass className="h-5 w-5 text-rose-500 animate-spin-slow" />
            <h3 className="font-sans font-extrabold text-zinc-100 tracking-tight">Understanding Smart Context Reminders</h3>
          </div>
          <button
            type="button"
            onClick={() => setShowHowItWorks(!showHowItWorks)}
            className="text-xs text-zinc-500 hover:text-zinc-300 font-mono underline cursor-pointer"
          >
            {showHowItWorks ? "[ Hide Guide ]" : "[ Show Guide ]"}
          </button>
        </div>

        {showHowItWorks ? (
          <div className="space-y-4">
            <p className="text-xs text-zinc-400 leading-relaxed max-w-3xl">
              Unlike static calendar notifications, <strong>Context Reminders</strong> evaluate your real physical and browser environments to trigger only when conditions are met. This keeps alerts highly relevant to what you are doing.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-850 space-y-1.5">
                <div className="flex items-center gap-1.5 text-indigo-400 font-mono text-xs font-black uppercase">
                  <MapPin className="h-4 w-4" />
                  <span>📍 Geolocation Triggers</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Triggers when your physical GPS coordinates enter a preset location's security radius (e.g. within 200m of coffee shop).
                </p>
                <div className="text-[9px] text-rose-400/80 bg-rose-950/20 px-2 py-1 rounded font-mono mt-1">
                  💡 <strong>Test Tip:</strong> Click <strong>"Simulate Teleport Here"</strong> next to any preset on the Radar below to trigger immediately!
                </div>
              </div>

              <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-850 space-y-1.5">
                <div className="flex items-center gap-1.5 text-amber-500 font-mono text-xs font-black uppercase">
                  <Clock className="h-4 w-4" />
                  <span>⏳ Temporal Queues</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Schedules a dynamic delay of minutes. The background evaluation daemon checks and alerts you when your time-window is up.
                </p>
                <div className="text-[9px] text-amber-400/80 bg-amber-950/20 px-2 py-1 rounded font-mono mt-1">
                  💡 <strong>Test Tip:</strong> Create a reminder with a 1-minute delay to watch the server cron ticker process and dispatch it!
                </div>
              </div>

              <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-850 space-y-1.5">
                <div className="flex items-center gap-1.5 text-emerald-400 font-mono text-xs font-black uppercase">
                  <Activity className="h-4 w-4" />
                  <span>⚡ State Sync / Idle</span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Monitors your tab active/inactive status. Fires the instant you return to work after being idle for 15+ seconds.
                </p>
                <div className="text-[9px] text-emerald-400/80 bg-emerald-950/20 px-2 py-1 rounded font-mono mt-1">
                  💡 <strong>Test Tip:</strong> Click <strong>"Force Idle"</strong> on the sensor, wait a moment, then click <strong>"Wake/Focus Event"</strong> to trigger!
                </div>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-zinc-500 font-mono">Geospatial, temporal, and user state telemetry active. Use the simulators below to trigger condition breaches.</p>
        )}
      </div>

      {/* CORE SENSOR STATUS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        
        {/* SENSOR 1: GEOLOCATION COMPASS */}
        <div className="bg-zinc-900/40 border border-zinc-850 p-5 rounded-2xl flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-rose-500 animate-spin-slow" />
              <span className="text-xs font-mono font-black text-zinc-300 tracking-wider">GEOSPATIAL COORDINATES</span>
            </div>
            <div className={`h-2 w-2 rounded-full ${isTrackingLocation ? 'bg-yellow-500 animate-ping' : 'bg-rose-500'}`} />
          </div>

          <div className="bg-zinc-950/70 p-4 rounded-xl border border-zinc-850 space-y-3">
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-zinc-900/60 p-2 rounded-lg border border-zinc-850">
                <span className="block text-[9px] text-zinc-500 font-mono font-bold">LATITUDE</span>
                <span className="font-mono text-sm font-black text-zinc-200">{latitude.toFixed(6)}</span>
              </div>
              <div className="bg-zinc-900/60 p-2 rounded-lg border border-zinc-850">
                <span className="block text-[9px] text-zinc-500 font-mono font-bold">LONGITUDE</span>
                <span className="font-mono text-sm font-black text-zinc-200">{longitude.toFixed(6)}</span>
              </div>
            </div>

            {geoError ? (
              <p className="text-[10px] text-rose-400 font-mono text-center">{geoError}</p>
            ) : (
              <p className="text-[10px] text-zinc-500 font-mono text-center">System locked to active viewport telemetry</p>
            )}

            <button
              onClick={requestLiveLocation}
              disabled={isTrackingLocation}
              className="w-full py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-mono text-xs font-black uppercase rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Navigation className="h-3 w-3" />
              <span>{isTrackingLocation ? "Querying Satellites..." : "Poll Browser Geolocation"}</span>
            </button>
          </div>
        </div>

        {/* SENSOR 2: STATE & IDLE AWARENESS */}
        <div className="bg-zinc-900/40 border border-zinc-850 p-5 rounded-2xl flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-500" />
              <span className="text-xs font-mono font-black text-zinc-300 tracking-wider">STATE & IDLE SENSORS</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-black ${
                isIdle ? 'bg-amber-950 text-amber-500' : 'bg-emerald-950 text-emerald-500'
              }`}>
                {isIdle ? "USER IDLE" : "ACTIVE OPERATOR"}
              </span>
            </div>
          </div>

          <div className="bg-zinc-950/70 p-4 rounded-xl border border-zinc-850 space-y-3">
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-mono">
                <span className="text-zinc-500">TAB VISIBILITY STATE:</span>
                <span className="flex items-center gap-1 font-black text-zinc-300">
                  {isTabVisible ? (
                    <>
                      <Eye className="h-3.5 w-3.5 text-emerald-500" />
                      <span>FOCUSED</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5 text-rose-500" />
                      <span>TAB HIDDEN</span>
                    </>
                  )}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs font-mono">
                <span className="text-zinc-500">IDLE TIMER GAP:</span>
                <span className="font-black text-zinc-300">{secondsIdle}s / 15s Max</span>
              </div>
            </div>

            {/* Visual state simulation slider */}
            <div className="pt-2 border-t border-zinc-800/50 space-y-1.5">
              <span className="block text-[9px] text-zinc-500 font-mono uppercase font-bold text-center">SIMULATE INACTIVITY THRESHOLD</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setIsIdle(true);
                    setSecondsIdle(15);
                  }}
                  className="flex-1 py-1 bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 text-zinc-400 font-mono text-[10px] rounded cursor-pointer"
                >
                  Force Idle
                </button>
                <button
                  onClick={() => {
                    setIsIdle(false);
                    setSecondsIdle(0);
                    // trigger refocus evaluate
                    triggerServerEvaluation();
                  }}
                  className="flex-1 py-1 bg-emerald-950/50 hover:bg-emerald-950 border border-emerald-900 text-emerald-400 font-mono text-[10px] rounded cursor-pointer"
                >
                  Wake/Focus Event
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* SENSOR 3: PWA & PUSH DISPATCHER */}
        <div className="bg-zinc-900/40 border border-zinc-850 p-5 rounded-2xl flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-500 animate-pulse" />
              <span className="text-xs font-mono font-black text-zinc-300 tracking-wider">ASYNC PUSH DELIVERY</span>
            </div>
            <div className={`h-2 w-2 rounded-full ${notificationPermission === 'granted' ? 'bg-emerald-500' : 'bg-zinc-600'}`} />
          </div>

          <div className="bg-zinc-950/70 p-4 rounded-xl border border-zinc-850 space-y-3 flex-1 flex flex-col justify-between">
            <div className="space-y-1 text-center">
              <span className="block text-[10px] text-zinc-500 font-mono">DESKTOP SYSTEM NOTIFICATIONS</span>
              <span className="block text-xs font-extrabold font-mono text-zinc-300">
                {notificationPermission === 'granted' ? 'CONNECTED (PUSH CAPABLE)' : 'DISCONNECTED (BLOCKED)'}
              </span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={requestNotificationPermission}
                className="flex-1 py-1.5 bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 text-zinc-300 font-mono text-[10px] font-bold rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-all"
              >
                {notificationPermission === 'granted' ? <Check className="h-3 w-3 text-emerald-500" /> : <Bell className="h-3 w-3 text-amber-500" />}
                <span>{notificationPermission === 'granted' ? 'Armed' : 'Grant Perms'}</span>
              </button>

              <button
                onClick={installPWA}
                className="flex-1 py-1.5 bg-amber-500 hover:bg-amber-600 text-zinc-950 font-mono text-[10px] font-black rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-all"
              >
                <Download className="h-3 w-3" />
                <span>Install PWA</span>
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* CORE ACTION MODULE GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* LEFT COLUMN: CREATOR & ACTIVE COORDINATE PRESETS (SPAN 5) */}
        <section className="lg:col-span-5 space-y-6">
          
          {/* REMINDER CREATOR CARD */}
          <div className="bg-zinc-900/20 border border-zinc-850 p-6 rounded-2xl">
            <h3 className="font-mono text-sm font-black text-zinc-100 tracking-wider flex items-center gap-2 mb-4">
              <Plus className="h-4 w-4 text-rose-500" />
              <span>DEPLOY NEW REMINDER POINT</span>
            </h3>

            <form onSubmit={handleCreateReminder} className="space-y-4">
              {/* TRIGGER SELECTION */}
              <div className="space-y-1.5">
                <label className="block text-[10px] text-zinc-500 font-mono tracking-widest uppercase">CONTEXT TRIGGER MODE</label>
                <div className="grid grid-cols-3 gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-850">
                  <button
                    type="button"
                    onClick={() => { setNewTriggerType('LOCATION'); }}
                    className={`py-1.5 text-[10px] font-black font-mono tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
                      newTriggerType === 'LOCATION' ? 'bg-rose-600 text-white shadow-md' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    Location
                  </button>
                  <button
                    type="button"
                    onClick={() => { setNewTriggerType('TIME_GAP'); }}
                    className={`py-1.5 text-[10px] font-black font-mono tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
                      newTriggerType === 'TIME_GAP' ? 'bg-rose-600 text-white shadow-md' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    Time Queue
                  </button>
                  <button
                    type="button"
                    onClick={() => { setNewTriggerType('IDLE_RESUME'); }}
                    className={`py-1.5 text-[10px] font-black font-mono tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
                      newTriggerType === 'IDLE_RESUME' ? 'bg-rose-600 text-white shadow-md' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    Active Sync
                  </button>
                </div>
              </div>

              {/* TARGET TYPE: LINK TO TASKS OR HABITS */}
              <div className="space-y-1.5">
                <label className="block text-[10px] text-zinc-500 font-mono tracking-widest uppercase">LINK TARGET OBJECT</label>
                <div className="grid grid-cols-3 gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-850">
                  <button
                    type="button"
                    onClick={() => { setNewItemType('CUSTOM'); setNewRefId(''); }}
                    className={`py-1.5 text-[10px] font-black font-mono tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
                      newItemType === 'CUSTOM' ? 'bg-zinc-800 text-rose-400' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    Custom Memo
                  </button>
                  <button
                    type="button"
                    onClick={() => { setNewItemType('TASK'); }}
                    className={`py-1.5 text-[10px] font-black font-mono tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
                      newItemType === 'TASK' ? 'bg-zinc-800 text-rose-400' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    Linked Task
                  </button>
                  <button
                    type="button"
                    onClick={() => { setNewItemType('HABIT'); }}
                    className={`py-1.5 text-[10px] font-black font-mono tracking-wider uppercase rounded-lg transition-all cursor-pointer ${
                      newItemType === 'HABIT' ? 'bg-zinc-800 text-rose-400' : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    Linked Habit
                  </button>
                </div>
              </div>

              {/* LINK REFERENCE SELECTORS */}
              {newItemType === 'TASK' && (
                <div className="space-y-1">
                  <label className="block text-[10px] text-zinc-500 font-mono font-bold">SELECT ACTIVE STRATEGIC TASK</label>
                  <select
                    value={newRefId}
                    onChange={(e) => setNewRefId(e.target.value)}
                    required
                    className="w-full bg-zinc-950 border border-zinc-850 text-xs text-zinc-300 rounded-xl px-3.5 py-2 font-mono"
                  >
                    <option value="">-- Choose Task --</option>
                    {availableTasks.map(task => (
                      <option key={task.id} value={task.id}>
                        {task.taskDescription.substring(0, 50)}...
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {newItemType === 'HABIT' && (
                <div className="space-y-1">
                  <label className="block text-[10px] text-zinc-500 font-mono font-bold">SELECT ACTIVE RECURRING HABIT</label>
                  <select
                    value={newRefId}
                    onChange={(e) => setNewRefId(e.target.value)}
                    required
                    className="w-full bg-zinc-950 border border-zinc-850 text-xs text-zinc-300 rounded-xl px-3.5 py-2 font-mono"
                  >
                    <option value="">-- Choose Habit --</option>
                    {availableHabits.map(habit => (
                      <option key={habit.id} value={habit.id}>
                        {habit.title} (Streak: {habit.streak}d)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* CUSTOM MEMO TEXT INPUT */}
              {newItemType === 'CUSTOM' && (
                <div className="space-y-1">
                  <label className="block text-[10px] text-zinc-500 font-mono font-bold">REMINDER MEMO TITLE</label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Do tactical physical retraining now..."
                    className="w-full bg-zinc-950 border border-zinc-850 text-xs text-zinc-200 rounded-xl px-3.5 py-2 font-mono placeholder:text-zinc-600 focus:outline-none focus:border-rose-600"
                  />
                </div>
              )}

              {/* LOCATION TRIGGER PARAMETERS */}
              {newTriggerType === 'LOCATION' && (
                <div className="p-3 bg-zinc-950/70 border border-zinc-850 rounded-xl space-y-3">
                  <div className="space-y-1">
                    <label className="block text-[9px] text-zinc-500 font-mono font-bold">SELECT GEOGRAPHIC PRESET ZONE</label>
                    {locationPresets.length === 0 ? (
                      <div className="text-[10px] text-amber-500 bg-amber-950/20 px-3 py-2 rounded-xl border border-amber-950/20 font-mono leading-relaxed">
                        ⚠️ No Preset Zones defined. Please add at least one custom zone in the <strong>Geolocation Radar Matrix</strong> below before using Geolocation triggers.
                      </div>
                    ) : (
                      <>
                        <select
                          value={newLocationPreset}
                          onChange={(e) => setNewLocationPreset(parseInt(e.target.value))}
                          className="w-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 rounded-lg px-3.5 py-2 font-mono"
                        >
                          {locationPresets.map((preset, idx) => (
                            <option key={idx} value={idx}>
                              {preset.name} ({Number(preset.latitude).toFixed(3)}, {Number(preset.longitude).toFixed(3)})
                            </option>
                          ))}
                        </select>
                        {locationPresets[newLocationPreset] && (
                          <p className="text-[9px] text-zinc-500 font-mono italic">
                            {locationPresets[newLocationPreset].desc}
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <label className="text-[9px] text-zinc-500 font-mono font-bold">TARGET SECURITY RADIUS (METERS)</label>
                      <span className="text-xs font-mono font-black text-rose-500">{newRadius}m</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={800}
                      step={50}
                      value={newRadius}
                      onChange={(e) => setNewRadius(parseInt(e.target.value))}
                      className="w-full accent-rose-600"
                    />
                  </div>
                </div>
              )}

              {/* TIME GAP QUEUE TRIGGER PARAMETERS */}
              {newTriggerType === 'TIME_GAP' && (
                <div className="p-3 bg-zinc-950/70 border border-zinc-850 rounded-xl space-y-2">
                  <div className="flex justify-between items-center text-xs font-mono">
                    <span className="text-zinc-500 font-bold">CRON QUEUE TIME SLIP:</span>
                    <span className="font-black text-rose-500">+{newDelayMinutes} Minutes</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={60}
                    value={newDelayMinutes}
                    onChange={(e) => setNewDelayMinutes(parseInt(e.target.value))}
                    className="w-full accent-rose-600"
                  />
                  <p className="text-[9px] text-zinc-500 font-mono italic">
                    The task runner will execute temporal logic after exactly {newDelayMinutes}m from now.
                  </p>
                </div>
              )}

              {/* STATE TRANSITION DESCRIPTORS */}
              {newTriggerType === 'IDLE_RESUME' && (
                <div className="p-3 bg-zinc-950/70 border border-zinc-850 rounded-xl text-[10px] text-zinc-400 font-mono leading-relaxed space-y-1">
                  <div className="flex items-center gap-1.5 text-rose-400 font-bold uppercase mb-1">
                    <Activity className="h-3.5 w-3.5" />
                    <span>State Sync Sensor active</span>
                  </div>
                  <p>
                    This reminder will lie dormant in the client buffer. The moment you refocus your browser tab or show movement after 15 seconds of idle inactivity, this alert will fire.
                  </p>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-mono text-xs font-black uppercase tracking-wider rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-rose-600/10"
              >
                <Plus className="h-4 w-4" />
                <span>DEPLOY REMINDER FIELD</span>
              </button>
            </form>
          </div>

          {/* ACTIVE GEOPRESET DISTANCE RADAR */}
          <div className="bg-zinc-900/20 border border-zinc-850 p-6 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-sm font-black text-zinc-100 tracking-wider flex items-center gap-2">
                <Navigation className="h-4 w-4 text-emerald-500 animate-pulse" />
                <span>GEOLOCATION RADAR MATRIX</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddPresetForm(!showAddPresetForm)}
                className="px-2.5 py-1 bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 rounded-lg font-mono text-[10px] text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Plus className="h-3 w-3" />
                <span>{showAddPresetForm ? "Close Form" : "Add Custom Zone"}</span>
              </button>
            </div>

            {/* ADD CUSTOM PRESET FORM */}
            {showAddPresetForm && (
              <form onSubmit={handleAddCustomPreset} className="p-4 bg-zinc-950 rounded-xl border border-zinc-850 space-y-3">
                <h4 className="font-mono text-xs font-black text-zinc-300">NEW GEOPRESET ZONE</h4>
                
                <div className="space-y-1">
                  <label className="block text-[9px] text-zinc-500 font-mono font-bold uppercase">Preset Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. My Favorite Coffee House"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 rounded-lg px-3 py-1.5 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block text-[9px] text-zinc-500 font-mono font-bold uppercase">Latitude</label>
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="37.7749"
                      value={newPresetLat}
                      onChange={(e) => setNewPresetLat(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 rounded-lg px-3 py-1.5 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[9px] text-zinc-500 font-mono font-bold uppercase">Longitude</label>
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="-122.4194"
                      value={newPresetLng}
                      onChange={(e) => setNewPresetLng(e.target.value)}
                      className="w-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 rounded-lg px-3 py-1.5 font-mono focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={grabBrowserCoordsForPreset}
                  disabled={isGrabbingLocation}
                  className="w-full py-1.5 bg-zinc-900 hover:bg-zinc-800 text-[10px] text-zinc-400 font-mono font-bold border border-zinc-800 rounded flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <MapPin className="h-3 w-3 text-emerald-500" />
                  <span>{isGrabbingLocation ? "Grabbing location..." : "Grab Current GPS Coordinates"}</span>
                </button>

                {presetFormError && (
                  <p className="text-[10px] text-rose-400 font-mono text-center">{presetFormError}</p>
                )}

                <div className="space-y-1">
                  <label className="block text-[9px] text-zinc-500 font-mono font-bold uppercase">Short Description</label>
                  <input
                    type="text"
                    placeholder="e.g. Quiet neighborhood corner"
                    value={newPresetDesc}
                    onChange={(e) => setNewPresetDesc(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 rounded-lg px-3 py-1.5 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-xs font-black uppercase rounded-lg transition-colors cursor-pointer"
                >
                  Save Preset Zone
                </button>
              </form>
            )}

            <div className="space-y-3.5">
              {locationPresets.length === 0 ? (
                <div className="text-center py-8 px-4 bg-zinc-950 rounded-xl border border-dashed border-zinc-800 space-y-2.5">
                  <Compass className="h-6 w-6 text-zinc-600 mx-auto animate-pulse" />
                  <p className="text-xs text-zinc-400 font-mono font-bold uppercase tracking-wider text-rose-400">NO ACTIVE LOCATION ZONES</p>
                  <p className="text-[10px] text-zinc-500 max-w-xs mx-auto leading-relaxed">
                    Click the <strong>"Add Custom Zone"</strong> button above to register a custom coordinate zone (e.g. your home, favorite coffee shop, or library) to map out your geolocation triggers!
                  </p>
                </div>
              ) : (
                locationPresets.map((preset, idx) => {
                  const proximityPercent = getProximityPercentage(preset.latitude, preset.longitude, 200);
                  const isUserAtPreset = proximityPercent === 100;

                  return (
                    <div key={idx} className="bg-zinc-950 p-3 rounded-xl border border-zinc-850 space-y-1.5 relative overflow-hidden group">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-extrabold text-zinc-300">{preset.name}</span>
                            {!preset.isDefault && (
                              <span className="text-[8px] px-1 bg-zinc-900 text-zinc-500 font-mono font-bold rounded uppercase">
                                CUSTOM
                              </span>
                            )}
                          </div>
                          <p className="text-[9px] text-zinc-500 font-mono mt-0.5 leading-tight">{preset.desc}</p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className={`font-mono text-[10px] font-black ${isUserAtPreset ? 'text-rose-400 bg-rose-950/50' : 'text-emerald-400 bg-emerald-950'} px-1.5 py-0.5 rounded`}>
                            {getDistanceToPresetStr(preset.latitude, preset.longitude)}
                          </span>
                          
                          {!preset.isDefault && (
                            <button
                              type="button"
                              onClick={() => deletePreset(idx)}
                              className="p-1 text-zinc-600 hover:text-rose-400 rounded cursor-pointer transition-colors"
                              title="Delete custom preset"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Distance meter bar */}
                      <div className="h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${proximityPercent}%` }}
                          className={`h-full transition-all duration-500 ${
                            isUserAtPreset ? 'bg-rose-600' : 'bg-emerald-500'
                          }`}
                        />
                      </div>

                      <div className="flex justify-between items-center pt-1">
                        <div className="flex justify-between text-[8px] font-mono text-zinc-600 w-1/2">
                          <span>FAR</span>
                          <span>BREACH ZONE</span>
                        </div>
                        
                        {/* SIMULATION TELEPORT BUTTON */}
                        <button
                          type="button"
                          onClick={() => {
                            setLatitude(preset.latitude);
                            setLongitude(preset.longitude);
                            // Trigger server runner eval quickly
                            setTimeout(() => triggerServerEvaluation(), 150);
                          }}
                          disabled={isUserAtPreset}
                          className={`px-2 py-0.5 rounded font-mono text-[8px] font-black tracking-wider uppercase transition-all ${
                            isUserAtPreset
                              ? 'bg-zinc-900 text-zinc-600 cursor-not-allowed'
                              : 'bg-emerald-950 hover:bg-emerald-900 text-emerald-400 border border-emerald-900/50 cursor-pointer'
                          }`}
                        >
                          {isUserAtPreset ? "Current Location" : "📍 Simulate Teleport Here"}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

        </section>

        {/* RIGHT COLUMN: QUEUE & LOGS (SPAN 7) */}
        <section className="lg:col-span-7 space-y-6">
          
          {/* REMINDER QUEUE & LIST */}
          <div className="bg-zinc-900/20 border border-zinc-850 p-6 rounded-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-mono text-sm font-black text-zinc-100 tracking-wider flex items-center gap-2">
                <Bell className="h-4 w-4 text-rose-500" />
                <span>TACTICAL CONTEXT REMINDERS QUEUE</span>
              </h3>
              <span className="text-[10px] bg-zinc-950 font-mono text-zinc-400 border border-zinc-850 px-2 py-0.5 rounded-lg">
                {reminders.length} DEPLOYED
              </span>
            </div>

            {reminders.length === 0 ? (
              <div className="text-center py-12 bg-zinc-950/40 border border-dashed border-zinc-850 rounded-xl space-y-2">
                <BellOff className="h-8 w-8 text-zinc-700 mx-auto" />
                <p className="text-xs text-zinc-500 font-mono">No reminders currently active in the telemetry stream.</p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {reminders.map((rem) => {
                  const isLoc = rem.triggerType === 'LOCATION';
                  const isTime = rem.triggerType === 'TIME_GAP';
                  const isState = rem.triggerType === 'IDLE_RESUME';

                  return (
                    <div
                      key={rem.id}
                      className={`p-4 rounded-xl border flex flex-col gap-3 relative transition-all duration-300 ${
                        rem.isTriggered
                          ? 'bg-rose-950/20 border-rose-900/60 opacity-80'
                          : 'bg-zinc-950 border-zinc-850 hover:border-zinc-800'
                      }`}
                    >
                      {/* Left color ribbon indicator */}
                      <div className={`absolute left-0 top-0 bottom-0 w-1 rounded-l ${
                        rem.isTriggered ? 'bg-rose-600' : 'bg-zinc-700'
                      }`} />

                      <div className="flex items-start justify-between gap-2 pl-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            {/* Object Link indicator */}
                            <span className="text-[8px] font-black font-mono px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">
                              {rem.itemType} LINK
                            </span>

                            {/* Trigger Type Indicator */}
                            <span className={`text-[8px] font-black font-mono px-1.5 py-0.5 rounded ${
                              isLoc ? 'bg-indigo-950 border border-indigo-900 text-indigo-400' :
                              isTime ? 'bg-amber-950 border border-amber-900 text-amber-500' :
                              'bg-emerald-950 border border-emerald-900 text-emerald-400'
                            }`}>
                              {rem.triggerType}
                            </span>

                            {/* Active/Triggered state tag */}
                            <span className={`text-[8px] font-black font-mono px-1.5 py-0.5 rounded ${
                              rem.isTriggered ? 'bg-rose-900 text-rose-100 animate-pulse' : 'bg-emerald-900 text-emerald-100'
                            }`}>
                              {rem.isTriggered ? 'TRIGGERED / EXPIRED' : 'MONITORING'}
                            </span>
                          </div>

                          <h4 className="text-xs font-extrabold text-zinc-100 font-sans tracking-tight">
                            {rem.title}
                          </h4>

                          {/* Dynamic specifications context description */}
                          <div className="text-[10px] text-zinc-500 font-mono space-y-0.5">
                            {isLoc && (
                              <p className="flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-zinc-600" />
                                <span>Preset: <strong className="text-zinc-400">{rem.locationName}</strong> (Radius: {rem.radiusMeters}m)</span>
                              </p>
                            )}
                            {isTime && rem.scheduledTime && (
                              <p className="flex items-center gap-1">
                                <Clock className="h-3 w-3 text-zinc-600" />
                                <span>Will fire: <strong className="text-zinc-400">{new Date(rem.scheduledTime).toLocaleTimeString()}</strong></span>
                              </p>
                            )}
                            {isState && (
                              <p className="flex items-center gap-1">
                                <Activity className="h-3 w-3 text-zinc-600" />
                                <span>Triggers on: <strong className="text-zinc-400">Refocus & wake activities</strong></span>
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Actions drawer */}
                        <div className="flex items-center gap-1.5">
                          {rem.isTriggered ? (
                            <button
                              onClick={() => reactivateReminder(rem.id)}
                              className="px-2 py-1 bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-[9px] font-mono text-zinc-300 rounded cursor-pointer transition-colors"
                              title="Reset and reactivate monitor"
                            >
                              REACTIVATE
                            </button>
                          ) : (
                            <button
                              onClick={() => forceManualTrigger(rem.id)}
                              className="px-2 py-1 bg-rose-950 hover:bg-rose-900 border border-rose-800/80 text-[9px] font-mono text-rose-400 rounded cursor-pointer transition-colors"
                              title="Simulate immediate conditions breach"
                            >
                              TEST TRIGGER
                            </button>
                          )}

                          <button
                            onClick={() => deleteReminder(rem.id)}
                            className="p-1 text-zinc-600 hover:text-rose-400 rounded transition-colors cursor-pointer"
                            title="Delete reminder point"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RETRO SERVER BACKGROUND TASK EVALUATOR CONSOLE LOGS */}
          <div className="bg-zinc-900/20 border border-zinc-850 p-6 rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-sm font-black text-zinc-100 tracking-wider flex items-center gap-2">
                <Terminal className="h-4 w-4 text-emerald-500" />
                <span>SERVER RUNNER CONSOLE (CRON POLLING)</span>
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-[8px] text-emerald-500 font-mono animate-pulse bg-emerald-950/80 border border-emerald-900 px-2 py-0.5 rounded font-black">
                  ONLINE (6S INT)
                </span>
                <button
                  onClick={triggerServerEvaluation}
                  disabled={isEvaluating}
                  className="p-1 bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 text-zinc-400 rounded transition-all cursor-pointer"
                  title="Force evaluate queue now"
                >
                  <RefreshCw className={`h-3 w-3 ${isEvaluating ? 'animate-spin text-emerald-500' : ''}`} />
                </button>
              </div>
            </div>

            {/* Dark shell emulator */}
            <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-850 font-mono text-xs text-zinc-400 space-y-1.5 h-64 overflow-y-auto scrollbar-thin">
              <p className="text-zinc-600">[2026-06-24 10:11:15] CRON_DAEMON: Booting task runner scheduler...</p>
              <p className="text-zinc-600">[2026-06-24 10:11:17] CRON_DAEMON: Syncing client-side telemetry sockets...</p>
              
              {serverLogs.length === 0 ? (
                <p className="text-zinc-600">Waiting for next cron tick cycle...</p>
              ) : (
                serverLogs.map(log => (
                  <div key={log.id} className="border-b border-zinc-900/30 pb-1 text-[11px]">
                    <span className="text-zinc-500 font-bold">[{log.timestamp}]</span>{' '}
                    <span className="text-emerald-500 font-black">CRON_RUNNER:</span>{' '}
                    <span className="text-zinc-300">Evaluating. Coordinates: {log.latLng}. State: {log.idleState}.</span>{' '}
                    <span className="text-rose-400 italic block pl-4">{log.notes}</span>
                  </div>
                ))
              )}
            </div>
          </div>

        </section>

      </div>

    </div>
  );
}
