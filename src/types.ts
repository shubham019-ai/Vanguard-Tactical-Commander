export type UrgencyType = 'HIGH' | 'MEDIUM' | 'LOW';

export interface Subtask {
  id: string; // Client-side generated unique ID
  taskDescription: string;
  estimatedMinutes: number;
  urgency: UrgencyType;
  suggestedExecutionTime: string; // ISO 8601
  completed: boolean;
  completedAt?: string;
}

export interface DeadlinePlan {
  id: string; // Client-side generated unique ID
  deadlineTitle: string;
  finalDueDate: string; // ISO 8601
  tasks: Subtask[];
  originalPrompt: string;
  createdAt: string; // ISO 8601
  isArchived: boolean;
}

export interface CoachPersonality {
  id: string;
  name: string;
  avatar: string;
  tone: string;
  colorClass: string;
  accentColor: string;
}

export interface StrategicGoal {
  id: string;
  title: string;
  timeframe: 'WEEKLY' | 'MONTHLY' | 'QUARTERLY';
  targetMetrics: string;
  category: string;
  completed: boolean;
  createdAt: string;
}

export interface Habit {
  id: string;
  title: string;
  frequency: string;
  streak: number;
  completedDays: string[]; // dates in format "YYYY-MM-DD"
  createdAt: string;
  linkedGoalId?: string;
}

export type ReminderTriggerType = 'LOCATION' | 'TIME_GAP' | 'IDLE_RESUME' | 'MANUAL';
export type ReminderItemType = 'TASK' | 'HABIT' | 'CUSTOM';

export interface ContextReminder {
  id: string;
  title: string;
  itemType: ReminderItemType;
  referenceId?: string; // Links to Subtask.id or Habit.id
  triggerType: ReminderTriggerType;
  // Geofence Config
  latitude?: number;
  longitude?: number;
  radiusMeters?: number;
  locationName?: string;
  // State constraints
  triggerOnActiveState: boolean; // Trigger only when transitioning from idle to active / tab focused
  // Time management queue
  delayMinutes?: number;
  scheduledTime?: string; // ISO String
  // Status
  isActive: boolean;
  isTriggered: boolean;
  createdAt: string;
  lastEvaluatedAt?: string;
}


