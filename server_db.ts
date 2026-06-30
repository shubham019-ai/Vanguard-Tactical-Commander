import fs from "fs";
import path from "path";
import crypto from "crypto";

const DB_FILE_PATH = path.join(process.cwd(), "db.json");

interface UserProfile {
  userId: string;
  passwordHash: string;
  salt: string;
  token?: string;
  data: {
    plans: any[];
    goals: any[];
    habits: any[];
    locationPresets: any[];
    reminders: any[];
    selectedCoachId: string;
    activePage: string;
    voiceMuted: boolean;
    voiceHistory: any[];
  };
}

interface Database {
  users: Record<string, UserProfile>;
}

// Ensure the JSON database file exists
function initDb(): Database {
  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const content = fs.readFileSync(DB_FILE_PATH, "utf-8");
      return JSON.parse(content);
    }
  } catch (err) {
    console.error("[Database] Error reading db.json, resetting to empty database", err);
  }

  const defaultDb: Database = { users: {} };
  saveDb(defaultDb);
  return defaultDb;
}

function saveDb(db: Database) {
  try {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify(db, null, 2), "utf-8");
  } catch (err) {
    console.error("[Database] Failed to write db.json", err);
  }
}

const dbState = initDb();

// Generate a random token
function generateToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

// Generate salt
function generateSalt(): string {
  return crypto.randomBytes(16).toString("hex");
}

// Hash password
function hashPassword(password: string, salt: string): string {
  return crypto.pbkdf2Sync(password, salt, 1000, 64, "sha512").toString("hex");
}

// Default data template for newly registered users
function createDefaultUserData(userId: string) {
  const INITIAL_PLANS = [
    {
      id: "plan-default-1",
      deadlineTitle: "5-Page Case Study due at 9:00 PM",
      finalDueDate: new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString(),
      originalPrompt: "Draft a 5-page business analysis case study due tomorrow night.",
      createdAt: new Date().toISOString(),
      isArchived: false,
      tasks: [
        {
          id: "task-def-1",
          taskDescription: "Perform deep domain research, pull quantitative market data, and draft structured outline.",
          estimatedMinutes: 60,
          urgency: "HIGH",
          suggestedExecutionTime: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
          completed: false
        },
        {
          id: "task-def-2",
          taskDescription: "Draft core section 1 (Executive Summary) and section 2 (Strategic Analysis Frameworks).",
          estimatedMinutes: 120,
          urgency: "MEDIUM",
          suggestedExecutionTime: new Date(Date.now() + 120 * 60 * 1000).toISOString(),
          completed: false
        },
        {
          id: "task-def-3",
          taskDescription: "Synthesize closing financial strategies, format source bibliography, and run final grammatical audit.",
          estimatedMinutes: 90,
          urgency: "LOW",
          suggestedExecutionTime: new Date(Date.now() + 360 * 60 * 1000).toISOString(),
          completed: false
        }
      ]
    }
  ];

  const INITIAL_GOALS = [
    {
      id: "goal-def-1",
      title: "Establish Daily High-Discipline Schedule Flow",
      timeframe: "WEEKLY",
      targetMetrics: "Complete at least 90% of subtasks on-time",
      category: "Academic / Professional Execution",
      completed: false,
      createdAt: new Date().toISOString()
    }
  ];

  const INITIAL_HABITS = [
    {
      id: "habit-def-1",
      title: "Review active deadline tactical radar",
      frequency: "DAILY",
      streak: 3,
      completedDays: [],
      createdAt: new Date().toISOString(),
      linkedGoalId: "goal-def-1"
    }
  ];

  const INITIAL_LOCATION_PRESETS = [
    { id: "preset-hq", name: "Tactical Headquarters (Library)", latitude: 37.7749, longitude: -122.4194 },
    { id: "preset-barracks", name: "Strategic Barracks (Home)", latitude: 37.7833, longitude: -122.4167 }
  ];

  const INITIAL_REMINDERS = [
    {
      id: "rem-def-1",
      title: "Check Tactical Radar & Chrono Queue",
      itemType: "CUSTOM",
      triggerType: "IDLE_RESUME",
      triggerOnActiveState: true,
      isActive: true,
      isTriggered: false,
      createdAt: new Date().toISOString()
    }
  ];

  return {
    plans: INITIAL_PLANS,
    goals: INITIAL_GOALS,
    habits: INITIAL_HABITS,
    locationPresets: INITIAL_LOCATION_PRESETS,
    reminders: INITIAL_REMINDERS,
    selectedCoachId: "sergeant",
    activePage: "interceptor",
    voiceMuted: false,
    voiceHistory: []
  };
}

export const dbService = {
  register(userIdRaw: string, passwordRaw: string) {
    const userId = userIdRaw.trim().toLowerCase();
    const password = passwordRaw.trim();

    if (!userId || !password) {
      throw new Error("User ID and Password are required.");
    }

    if (dbState.users[userId]) {
      throw new Error("User ID is already taken. Choose another.");
    }

    const salt = generateSalt();
    const passwordHash = hashPassword(password, salt);
    const token = generateToken();

    const newUser: UserProfile = {
      userId: userIdRaw.trim(), // Keep original casing for display
      passwordHash,
      salt,
      token,
      data: createDefaultUserData(userId)
    };

    dbState.users[userId] = newUser;
    saveDb(dbState);

    return {
      userId: newUser.userId,
      token: newUser.token,
      data: newUser.data
    };
  },

  login(userIdRaw: string, passwordRaw: string) {
    const userId = userIdRaw.trim().toLowerCase();
    const password = passwordRaw.trim();

    if (!userId || !password) {
      throw new Error("User ID and Password are required.");
    }

    const user = dbState.users[userId];
    if (!user) {
      throw new Error("Invalid User ID or Password.");
    }

    const verificationHash = hashPassword(password, user.salt);
    if (verificationHash !== user.passwordHash) {
      throw new Error("Invalid User ID or Password.");
    }

    const token = generateToken();
    user.token = token;
    saveDb(dbState);

    return {
      userId: user.userId,
      token: user.token,
      data: user.data
    };
  },

  getUserByToken(token: string) {
    if (!token) return null;
    const user = Object.values(dbState.users).find((u) => u.token === token);
    if (!user) return null;
    return {
      userId: user.userId,
      data: user.data
    };
  },

  syncData(token: string, data: any) {
    if (!token) throw new Error("Authentication token is required.");
    const userKey = Object.keys(dbState.users).find((k) => dbState.users[k].token === token);
    if (!userKey) {
      throw new Error("Authentication token is invalid or expired.");
    }

    const user = dbState.users[userKey];
    user.data = {
      ...user.data,
      ...data
    };

    saveDb(dbState);
    return { success: true };
  }
};
