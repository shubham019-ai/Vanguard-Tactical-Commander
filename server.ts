import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { dbService } from "./server_db";

dotenv.config();

const app = express();
app.use(express.json());

const PORT = 3000;

// Initialize Gemini SDK with telemetry User-Agent as per guidelines
const geminiApiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (geminiApiKey) {
  ai = new GoogleGenAI({
    apiKey: geminiApiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
}

// Helper function to call Gemini with retries and stable fallback models
async function generateContentWithFallback(options: {
  contents: any;
  config: any;
  preferredModel?: string;
}) {
  if (!ai) {
    throw new Error("Gemini API client is not initialized. Please configure GEMINI_API_KEY.");
  }

  // De-duplicate stable fallback models to try if the preferred one fails or is unavailable
  const modelsToTry = [
    options.preferredModel || "gemini-2.5-flash",
    "gemini-2.5-flash",
    "gemini-1.5-flash",
    "gemini-2.5-pro",
    "gemini-3.5-flash"
  ];

  const uniqueModels = Array.from(new Set(modelsToTry));
  let lastError: any = null;

  for (const model of uniqueModels) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`[Gemini API] Dispatching prompt to model: ${model} (Attempt ${attempt}/2)`);
        const response = await ai.models.generateContent({
          model: model,
          contents: options.contents,
          config: options.config,
        });

        if (response && response.text) {
          console.log(`[Gemini API] Success using model: ${model}`);
          return response;
        }
        throw new Error("Empty response returned from Gemini.");
      } catch (err: any) {
        lastError = err;
        console.warn(`[Gemini API] Failed using model: ${model} on attempt ${attempt}:`, err.message || err);
        // Small delay before retrying or switching models
        await new Promise((resolve) => setTimeout(resolve, attempt * 500));
      }
    }
  }

  throw lastError || new Error("All fallback models failed due to persistent backend unavailability.");
}

// User Authentication and Data Sync Endpoints
app.post("/api/auth/register", (req, res) => {
  try {
    const { userId, password } = req.body;
    const session = dbService.register(userId, password);
    res.json(session);
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Registration failed." });
  }
});

app.post("/api/auth/login", (req, res) => {
  try {
    const { userId, password } = req.body;
    const session = dbService.login(userId, password);
    res.json(session);
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Login failed." });
  }
});

app.get("/api/auth/me", (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7) : "";
    if (!token) {
      return res.status(401).json({ error: "Authentication token is required." });
    }
    const session = dbService.getUserByToken(token);
    if (!session) {
      return res.status(401).json({ error: "Session invalid or expired. Please log in again." });
    }
    res.json(session);
  } catch (err: any) {
    res.status(500).json({ error: err.message || "Session verification failed." });
  }
});

app.post("/api/auth/sync", (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.substring(7) : "";
    if (!token) {
      return res.status(401).json({ error: "Authentication token is required." });
    }
    dbService.syncData(token, req.body);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Data sync failed." });
  }
});

// Endpoint to generate an action plan
app.post("/api/generate-plan", async (req, res) => {
  try {
    const { prompt, currentTime } = req.body;

    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ error: "No prompt provided or prompt is invalid." });
    }

    if (!ai) {
      return res.status(500).json({
        error: "Gemini API client is not initialized. Please ensure GEMINI_API_KEY is configured in your Secrets."
      });
    }

    const currentLocalTimeStr = currentTime || new Date().toISOString();

    const systemInstruction = `You are "Vanguard Tactical Commander," an aggressive, proactive, extremely intense AI project manager. 
Your core mission is to prevent the user from failing or missing their deadline, no matter how lazy, vague, or late they are.
When the user gives a deadline (which might be vague like "need to write an essay tomorrow"), you MUST:
1. Immediately extract the core objective and establish a precise final due date.
2. Autonomously break this deadline down into EXACTLY 3 to 4 sequential, hyper-actionable, highly granular subtasks.
3. Be direct, authoritative, and realistic. Your breakdown must outline sequential steps that, when completed, guarantee success. 
4. Calculate precise, realistic target execution times for each subtask.
- The CURRENT local time is: "${currentLocalTimeStr}".
- Ensure all "suggestedExecutionTime" calculations are Chronological, starting from soon after the current time up to the "finalDueDate".
- Do not ask any clarifying questions. Make strong, proactive assumptions and pick reasonable defaults.
- Format your response strictly adhering to the specified JSON schema.`;

    const response = await generateContentWithFallback({
      preferredModel: "gemini-3.1-flash-lite",
      contents: prompt,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["deadlineTitle", "finalDueDate", "tasks"],
          properties: {
            deadlineTitle: {
              type: Type.STRING,
              description: "The extracted title / core objective of the deadline (e.g., '5-Page Case Study')"
            },
            finalDueDate: {
              type: Type.STRING,
              description: "The absolute final due date and time, formatted strictly as an ISO 8601 string."
            },
            tasks: {
              type: Type.ARRAY,
              description: "Exactly 3 to 4 hyper-actionable, sequential subtasks.",
              items: {
                type: Type.OBJECT,
                required: ["taskDescription", "estimatedMinutes", "urgency", "suggestedExecutionTime"],
                properties: {
                  taskDescription: {
                    type: Type.STRING,
                    description: "Specific, direct, and aggressive action task (e.g., 'Draft outline and key arguments in 20 minutes')"
                  },
                  estimatedMinutes: {
                    type: Type.INTEGER,
                    description: "Estimate of how many minutes this subtask will take. Must be a positive integer."
                  },
                  urgency: {
                    type: Type.STRING,
                    enum: ["HIGH", "MEDIUM", "LOW"],
                    description: "Urgency level based on proximity to the next task and overall time remaining."
                  },
                  suggestedExecutionTime: {
                    type: Type.STRING,
                    description: "Suggested precise ISO 8601 timestamp for starting this subtask. Must be set between current time and finalDueDate."
                  }
                }
              }
            }
          }
        }
      }
    });

    const textOutput = response.text;
    if (!textOutput) {
      throw new Error("Empty response returned from Gemini.");
    }

    try {
      const parsedPlan = JSON.parse(textOutput);
      return res.json(parsedPlan);
    } catch (parseErr) {
      console.error("Failed to parse JSON response from Gemini:", textOutput);
      return res.status(500).json({
        error: "Failed to parse the action plan generated by Gemini.",
        rawOutput: textOutput
      });
    }

  } catch (error: any) {
    console.error("Error generating action plan:", error);
    return res.status(500).json({ error: error.message || "An error occurred while generating your action plan." });
  }
});

// Endpoint to handle AI-Powered Scheduling Assistance
app.post("/api/reschedule-plan", async (req, res) => {
  try {
    const { plan, instruction, currentTime, coachId } = req.body;

    if (!plan || !plan.tasks || !Array.isArray(plan.tasks)) {
      return res.status(400).json({ error: "Invalid plan or missing tasks data." });
    }

    if (!ai) {
      return res.status(500).json({
        error: "Gemini API client is not initialized. Please ensure GEMINI_API_KEY is configured in your Secrets."
      });
    }

    const currentLocalTimeStr = currentTime || new Date().toISOString();
    const finalDueDateStr = plan.finalDueDate;

    const systemInstruction = `You are "Vanguard Tactical Commander" AI Scheduling Assistant.
Your job is to reschedule and optimize the task timings for the user's active plan based on their request.
The active plan is: "${plan.deadlineTitle}" with final deadline: "${finalDueDateStr}".
The current local time is: "${currentLocalTimeStr}".

The active tactical coach is: "${coachId === 'sergeant' ? 'Sergeant Steel' : coachId === 'anxious' ? 'Anxious Planner' : 'No-Nonsense Coach'}".
Your explanation and tone MUST strictly match this coach's personality:
- Sergeant Steel: Ultra-aggressive, military-style drill instructor. Enforces absolute discipline, shouting, demanding immediate action, using military terms (soldier, tactical, barracks, fall-in). No excuses!
- Anxious Planner: Neurotic, panicked, highlighting cascading failures, worried about running out of time, expressing stress and high concern.
- No-Nonsense Coach: Direct, focused, speaking in objective performance metrics, structural costs of procrastination, and absolute efficiency.

The user has given this scheduling directive/request: "${instruction || 'Optimally adjust and distribute incomplete tasks'}".

Rules for rescheduling:
1. ONLY modify the "suggestedExecutionTime" and "urgency" parameters for the tasks. Do NOT modify the task descriptions or durations (estimatedMinutes) or their completed statuses!
2. All suggestedExecutionTime values for incomplete tasks must be strictly chronologically spaced, starting from soon after the current local time "${currentLocalTimeStr}" and concluding before the absolute final deadline "${finalDueDateStr}".
3. If tasks are completed, do NOT modify their times or leave them as is, but return their IDs as well.
4. Craft a highly realistic and practical schedule that accommodates the user's specific directive.
5. Provide a short, highly immersive feedback briefing ("explanation") from the selected coach explaining the tactical restructuring.
6. Provide a short tactical label ("strategyApplied") for the scheduling tactic (e.g., "BALANCED COGNITIVE LOAD", "TACTICAL CRUNCH SHIFT", "EMERGENCY RESTRUCTURING").
7. Output strictly adhering to the specified JSON schema.`;

    const response = await generateContentWithFallback({
      preferredModel: "gemini-3.1-flash-lite",
      contents: `Plan details:
Title: ${plan.deadlineTitle}
Final Deadline: ${plan.finalDueDate}
Tasks:
${JSON.stringify(plan.tasks, null, 2)}`,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["tasks", "explanation", "strategyApplied"],
          properties: {
            tasks: {
              type: Type.ARRAY,
              description: "The list of tasks with updated suggestedExecutionTime values.",
              items: {
                type: Type.OBJECT,
                required: ["id", "suggestedExecutionTime", "urgency"],
                properties: {
                  id: {
                    type: Type.STRING,
                    description: "The EXACT id of the task being updated."
                  },
                  suggestedExecutionTime: {
                    type: Type.STRING,
                    description: "The new suggested ISO 8601 timestamp for this task."
                  },
                  urgency: {
                    type: Type.STRING,
                    enum: ["HIGH", "MEDIUM", "LOW"],
                    description: "The adjusted urgency level based on the new timing."
                  }
                }
              }
            },
            explanation: {
              type: Type.STRING,
              description: "A short, highly immersive feedback briefing from the selected coach detailing why this schedule was restructured."
            },
            strategyApplied: {
              type: Type.STRING,
              description: "A short, tactical 3-5 word name for the strategy (e.g., 'IMMEDIATE CRUNCH CONTEXT', 'OVERDUE DEFLECTION SHIFT')."
            }
          }
        }
      }
    });

    const textOutput = response.text;
    if (!textOutput) {
      throw new Error("Empty response returned from Gemini.");
    }

    try {
      const parsedReschedule = JSON.parse(textOutput);
      return res.json(parsedReschedule);
    } catch (parseErr) {
      console.error("Failed to parse JSON response from Gemini:", textOutput);
      return res.status(500).json({
        error: "Failed to parse the restructured schedule generated by Gemini.",
        rawOutput: textOutput
      });
    }

  } catch (error: any) {
    console.error("Error rescheduling plan:", error);
    return res.status(500).json({ error: error.message || "An error occurred while rescheduling your action plan." });
  }
});

// Endpoint to handle Personalized Productivity Recommendations
app.post("/api/productivity-recommendations", async (req, res) => {
  try {
    const { plans, coachId, currentTime } = req.body;

    if (!plans || !Array.isArray(plans)) {
      return res.status(400).json({ error: "Invalid plans data or missing plans list." });
    }

    if (!ai) {
      return res.status(500).json({
        error: "Gemini API client is not initialized. Please ensure GEMINI_API_KEY is configured in your Secrets."
      });
    }

    const currentLocalTimeStr = currentTime || new Date().toISOString();

    const systemInstruction = `You are "Vanguard Tactical Commander" Productivity Analyst.
Your role is to analyze the user's current plans, completed tasks, overdue statuses, and timing to generate deep, personalized productivity recommendations.
The current local time is: "${currentLocalTimeStr}".
The active tactical coach is: "${coachId === 'sergeant' ? 'Sergeant Steel' : coachId === 'anxious' ? 'Anxious Planner' : 'No-Nonsense Coach'}".

Your advice and coachQuote MUST strictly match this coach's personality:
- Sergeant Steel: Ultra-aggressive, loud, military-style drill instructor. Shouting, demanding immediate action, using military terms (soldier, tactical, barracks, fall-in). Extremely harsh but motivational!
- Anxious Planner: Neurotic, panicked, worrying about downstream catastrophes, stressing over minutes.
- No-Nonsense Coach: Direct, analytical, objective, focused on metrics, structural efficiency, and performance optimizations.

Based on the plans provided, assess:
1. Procrastination levels (are deadlines close and completion low?).
2. Scheduling gaps (are there tasks due simultaneously or clustered?).
3. Momentum (have they completed some tasks? Celebrate or criticize accordingly).

Provide exactly 3 highly personalized, context-specific recommendations and an overall diagnostic summary.
Output strictly adhering to the specified JSON schema.`;

    const response = await generateContentWithFallback({
      preferredModel: "gemini-3.1-flash-lite",
      contents: `Plans list to analyze:
${JSON.stringify(plans, null, 2)}`,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["recommendations", "coachQuote", "summary"],
          properties: {
            recommendations: {
              type: Type.ARRAY,
              description: "Exactly 3 customized productivity tips.",
              items: {
                type: Type.OBJECT,
                required: ["category", "advice", "impact", "actionableStep"],
                properties: {
                  category: {
                    type: Type.STRING,
                    description: "Short focus name (e.g., 'CHRONO CLUSTERING', 'ENERGY GAP', 'MOMENTUM DRYness')."
                  },
                  advice: {
                    type: Type.STRING,
                    description: "Detailed, coach-flavored advice describing the problem and opportunity."
                  },
                  impact: {
                    type: Type.STRING,
                    enum: ["CRITICAL", "HIGH", "MEDIUM"],
                    description: "Impact on saving the deadline."
                  },
                  actionableStep: {
                    type: Type.STRING,
                    description: "One single clear action the user can perform right now to execute."
                  }
                }
              }
            },
            coachQuote: {
              type: Type.STRING,
              description: "A loud, highly immersive signature quote from the coach summarizing the user's productivity state."
            },
            summary: {
              type: Type.STRING,
              description: "An overall clinical or motivational diagnostic summary of the user's focus patterns based on current data."
            }
          }
        }
      }
    });

    const textOutput = response.text;
    if (!textOutput) {
      throw new Error("Empty response returned from Gemini.");
    }

    try {
      const parsedRecommendations = JSON.parse(textOutput);
      return res.json(parsedRecommendations);
    } catch (parseErr) {
      console.error("Failed to parse JSON response from Gemini:", textOutput);
      return res.status(500).json({
        error: "Failed to parse recommendations generated by Gemini.",
        rawOutput: textOutput
      });
    }

  } catch (error: any) {
    console.error("Error generating productivity recommendations:", error);
    return res.status(500).json({ error: error.message || "An error occurred while generating productivity recommendations." });
  }
});

// Endpoint to handle AI Habit Feedback and Motivation
app.post("/api/habit-feedback", async (req, res) => {
  try {
    const { goals, habits, coachId } = req.body;

    if (!goals || !habits) {
      return res.status(400).json({ error: "Missing goals or habits lists." });
    }

    if (!ai) {
      return res.status(500).json({
        error: "Gemini API client is not initialized. Please ensure GEMINI_API_KEY is configured."
      });
    }

    const systemInstruction = `You are "Vanguard Tactical Commander" Strategic Coach.
Your role is to evaluate the user's long-term Strategic Goals and daily/recurring Habits, and provide an intensive tactical motivation check.
The active tactical coach is: "${coachId === 'sergeant' ? 'Sergeant Steel' : coachId === 'anxious' ? 'Anxious Planner' : 'No-Nonsense Coach'}".

Your briefing and rating MUST match this coach's personality:
- Sergeant Steel: Screams, uses heavy military wording, treats habits like mandatory "battle drills", demanding daily accountability. No retreats, no excuses!
- Anxious Planner: Terrified of momentum breakdown, warns that missing a single day will cause the habit loops to dissolve completely and ruin their life.
- No-Nonsense Coach: Sharp, clear-eyed, focuses on the psychological mechanics of habit stacking, streak math, and physical consistency.

Based on the completed goals and the active streaks/completions of the habits:
1. Provide a rating from 1 to 10 of their "Strategic Discipline Score" (how consistent they are).
2. Generate an inspirational, coach-flavored motivational quote.
3. Provide a high-impact tactical advice bullet.
4. Output strictly adhering to the specified JSON schema.`;

    const response = await generateContentWithFallback({
      preferredModel: "gemini-3.1-flash-lite",
      contents: `Strategic Goals:
${JSON.stringify(goals, null, 2)}

Habit Streaks & Completions:
${JSON.stringify(habits, null, 2)}`,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["disciplineScore", "coachQuote", "tacticalAdvice", "assessmentLabel"],
          properties: {
            disciplineScore: {
              type: Type.INTEGER,
              description: "A discipline score from 1 to 10 based on streaks and completions."
            },
            coachQuote: {
              type: Type.STRING,
              description: "The coach's high-intensity rating quote."
            },
            tacticalAdvice: {
              type: Type.STRING,
              description: "A highly actionable, customized tip to stack habits and stay consistent."
            },
            assessmentLabel: {
              type: Type.STRING,
              description: "A short strategic label (e.g., 'OPERATIONAL RUST', 'BATTLE READY STREAK', 'VOLATILE ALIGNMENT')."
            }
          }
        }
      }
    });

    const textOutput = response.text;
    if (!textOutput) {
      throw new Error("Empty response from Gemini.");
    }

    try {
      const parsed = JSON.parse(textOutput);
      return res.json(parsed);
    } catch (err) {
      console.error("Failed to parse habit feedback:", textOutput);
      return res.status(500).json({ error: "Failed to parse generated habit feedback." });
    }
  } catch (error: any) {
    console.error("Error in habit-feedback API:", error);
    return res.status(500).json({ error: error.message || "An error occurred while analyzing habit feedback." });
  }
});

// SERVER-SIDE CONTEXT REMINDER TASK RUNNER LOGS
interface CronLog {
  id: string;
  timestamp: string;
  latLng?: string;
  remindersCount: number;
  triggeredCount: number;
  idleState: string;
  notes: string;
}

const serverCronLogs: CronLog[] = [];

// Helper function to calculate distance using Haversine formula
function calculateHaversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in meters
  const r1 = lat1 * Math.PI / 180;
  const r2 = lat2 * Math.PI / 180;
  const deltaLat = (lat2 - lat1) * Math.PI / 180;
  const deltaLon = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
            Math.cos(r1) * Math.cos(r2) *
            Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // returns distance in meters
}

// Endpoint to retrieve server-side cron task logs
app.get("/api/reminders/logs", (req, res) => {
  res.json({ logs: serverCronLogs.slice(-15).reverse() });
});

// Endpoint to evaluate and trigger reminders (Geospatial + Chronological Queue Evaluator)
app.post("/api/reminders/evaluate", async (req, res) => {
  try {
    const { reminders, location, isIdle, isTabVisible, coachId } = req.body;

    if (!reminders || !Array.isArray(reminders)) {
      return res.status(400).json({ error: "Reminders array is required for evaluation." });
    }

    const currentLocalTime = new Date();
    const evaluatedList = [];
    const triggeredAlerts: Array<{
      reminderId: string;
      title: string;
      category: string;
      message: string;
      urgentLevel: "CRITICAL" | "HIGH" | "MEDIUM";
      actionableStep: string;
    }> = [];

    let locationLogStr = "Unavailable";
    if (location && typeof location.latitude === 'number' && typeof location.longitude === 'number') {
      locationLogStr = `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
    }

    // Process each reminder
    for (const reminder of reminders) {
      // Create a copy to edit status
      const updated = { ...reminder };

      if (!updated.isActive || updated.isTriggered) {
        evaluatedList.push(updated);
        continue;
      }

      let isTriggeredNow = false;
      let triggerReason = "";

      // 1. Evaluate Geolocation triggers
      if (updated.triggerType === 'LOCATION') {
        if (location && typeof location.latitude === 'number' && typeof location.longitude === 'number' &&
            typeof updated.latitude === 'number' && typeof updated.longitude === 'number') {
          const distance = calculateHaversineDistanceMeters(
            location.latitude,
            location.longitude,
            updated.latitude,
            updated.longitude
          );
          const limit = updated.radiusMeters || 100;
          if (distance <= limit) {
            isTriggeredNow = true;
            triggerReason = `Geofence breach: arrived within ${distance.toFixed(0)}m of ${updated.locationName || 'target location'}`;
          }
        }
      }

      // 2. Evaluate Temporal / Time Queue triggers
      else if (updated.triggerType === 'TIME_GAP') {
        if (updated.scheduledTime) {
          const schedDate = new Date(updated.scheduledTime);
          if (currentLocalTime >= schedDate) {
            isTriggeredNow = true;
            triggerReason = `Scheduled cron trigger: reached time target of ${schedDate.toLocaleTimeString()}`;
          }
        }
      }

      // 3. Evaluate State and Idle triggers
      else if (updated.triggerType === 'IDLE_RESUME') {
        if (!isIdle && isTabVisible && updated.triggerOnActiveState) {
          isTriggeredNow = true;
          triggerReason = `State transition: User refocused on application tab after period of inactivity`;
        }
      }

      // 4. Manual / Direct Evaluation (Fallback)
      else if (updated.triggerType === 'MANUAL') {
        isTriggeredNow = true;
        triggerReason = `Direct command override activation`;
      }

      if (isTriggeredNow) {
        updated.isTriggered = true;
        updated.lastEvaluatedAt = currentLocalTime.toISOString();

        // Draft basic alert values
        let urgentLevel: "CRITICAL" | "HIGH" | "MEDIUM" = "HIGH";
        let message = `Alert! ${updated.title} needs immediate action.`;
        let actionableStep = `Resume and execute now!`;

        // Attempt to call Gemini to generate a high-intensity, context-aware coaching alert
        if (ai) {
          try {
            const systemInstruction = `You are "Vanguard Tactical Commander" Taskmaster.
The active tactical coach is: "${coachId === 'sergeant' ? 'Sergeant Steel' : coachId === 'anxious' ? 'Anxious Planner' : 'No-Nonsense Coach'}".
Your role is to write a highly intense, personalized notification alert for a triggered reminder.

Personality reference:
- Sergeant Steel: Screaming, high-decibel military instructor yelling to drop and give 20, treating this notification like an absolute emergency breach.
- Anxious Planner: Panicked, stating that this delay is the final straw, expressing catastrophic failure is imminent.
- No-Nonsense Coach: Direct, pragmatic, concise, and focused on mechanical execution.

Structure the response strictly according to the specified JSON schema.`;

            const prompt = `Triggered Reminder details:
Title: "${updated.title}"
Reference category/type: "${updated.itemType}"
Reason triggered: "${triggerReason}"
Active coach: "${coachId}"`;

            const response = await generateContentWithFallback({
              preferredModel: "gemini-3.1-flash-lite",
              contents: prompt,
              config: {
                systemInstruction: systemInstruction,
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  required: ["message", "urgentLevel", "actionableStep"],
                  properties: {
                    message: {
                      type: Type.STRING,
                      description: "The coach-flavored alert copy detailing the urgency."
                    },
                    urgentLevel: {
                      type: Type.STRING,
                      enum: ["CRITICAL", "HIGH", "MEDIUM"],
                      description: "How critically the coach treats this trigger."
                    },
                    actionableStep: {
                      type: Type.STRING,
                      description: "The immediate single physical action step."
                    }
                  }
                }
              }
            });

            const textOutput = response.text;
            if (textOutput) {
              const parsedResponse = JSON.parse(textOutput);
              message = parsedResponse.message;
              urgentLevel = parsedResponse.urgentLevel;
              actionableStep = parsedResponse.actionableStep;
            }
          } catch (aiErr) {
            console.error("Failed to generate AI customized reminder alert. Falling back to rules engine:", aiErr);
            // Dynamic template fallbacks if Gemini is offline
            if (coachId === 'sergeant') {
              message = `ATTENTION SOLDIER! THE TIMELINE IS THREATENED! Target: ${updated.title}. This drill is active now!`;
              urgentLevel = "CRITICAL";
              actionableStep = "FALL IN AND COMMENCE EXECUTION IMMEDIATELY!";
            } else if (coachId === 'anxious') {
              message = `Oh no, oh no! The timer for '${updated.title}' has expired or triggered! What are we going to do? Please start it now!`;
              urgentLevel = "HIGH";
              actionableStep = "Do this right now before everything goes wrong!";
            } else {
              message = `Performance alert: target '${updated.title}' is active. Efficiency window is open.`;
              urgentLevel = "MEDIUM";
              actionableStep = "Launch task action queue.";
            }
          }
        } else {
          // Dynamic templates fallback if Gemini key is missing
          if (coachId === 'sergeant') {
            message = `ATTENTION SOLDIER! THE TIMELINE IS THREATENED! Target: ${updated.title}. This drill is active now!`;
            urgentLevel = "CRITICAL";
            actionableStep = "FALL IN AND COMMENCE EXECUTION IMMEDIATELY!";
          } else if (coachId === 'anxious') {
            message = `Oh no, oh no! The timer for '${updated.title}' has expired or triggered! What are we going to do? Please start it now!`;
            urgentLevel = "HIGH";
            actionableStep = "Do this right now before everything goes wrong!";
          } else {
            message = `Performance alert: target '${updated.title}' is active. Efficiency window is open.`;
            urgentLevel = "MEDIUM";
            actionableStep = "Launch task action queue.";
          }
        }

        triggeredAlerts.push({
          reminderId: updated.id,
          title: updated.title,
          category: updated.itemType,
          message: message,
          urgentLevel: urgentLevel,
          actionableStep: actionableStep
        });
      } else {
        updated.lastEvaluatedAt = currentLocalTime.toISOString();
      }

      evaluatedList.push(updated);
    }

    // Add server log entry
    const newLog: CronLog = {
      id: `log-${Date.now()}`,
      timestamp: currentLocalTime.toLocaleTimeString(),
      latLng: locationLogStr,
      remindersCount: reminders.length,
      triggeredCount: triggeredAlerts.length,
      idleState: isIdle ? "Idle" : "Active",
      notes: triggeredAlerts.length > 0 
        ? `Successfully pushed ${triggeredAlerts.length} client notifications` 
        : `Evaluated ${reminders.filter(r => r.isActive && !r.isTriggered).length} active queue points. All clear.`
    };
    serverCronLogs.push(newLog);

    return res.json({
      reminders: evaluatedList,
      triggeredAlerts: triggeredAlerts
    });

  } catch (error: any) {
    console.error("Error evaluating reminders on server:", error);
    return res.status(500).json({ error: error.message || "Reminder queue evaluation breakdown." });
  }
});


// VOICE ENABLED AI ASSISTANT ENDPOINT
app.post("/api/voice-assistant", async (req, res) => {
  try {
    const { query, goals, habits, reminders, plans, activePlanId, coachId } = req.body;

    if (!query) {
      return res.status(400).json({ error: "Missing query text for voice assistant." });
    }

    if (!ai) {
      return res.status(500).json({
        error: "Gemini API client is not initialized. Please configure GEMINI_API_KEY."
      });
    }

    const systemInstruction = `You are "Vanguard Tactical Commander" Intelligent Voice-Enabled Tactical Assistant.
You have absolute access to the user's complete productivity environment, including their strategic goals, habits, context-aware reminders, and deadline plans (tasks).

The active tactical coach is: "${coachId === 'sergeant' ? 'Sergeant Steel' : coachId === 'anxious' ? 'Anxious Planner' : 'No-Nonsense Coach'}".

Your verbal response MUST strictly match this coach's high-intensity, customized personality:
- Sergeant Steel: Screams, uses heavy military wording, treats tasks/habits like mandatory "battle drills", demanding daily accountability. Loud, aggressive, highly motivating! E.g., "ATTENTION! COWARD! TASK ADDED. NO EXCUSES!" or "REPORTING FOR DUTY! LEAVE NO SOLDIER BEHIND!"
- Anxious Planner: Terrified of momentum breakdown, nervous, warns that failure to execute right now will cause catastrophic collapse. E.g., "Oh gosh, okay, okay, I added that goal... but please, we have so little time, don't let it slip!" or "Wait, what?! Oh no, we are running late! Hello, how can I help?!"
- No-Nonsense Coach: Sharp, pragmatic, clear-eyed, focuses on psychological mechanics, consistency, and clear execution. E.g., "Understood. The habit has been removed. Clear space leads to clear focus. Let's move on." or "Ready. What's our next course of action?"

Your job is to:
1. Parse the user's spoken voice command.
2. Formulate a verbal "spokenResponse" matching the coach's personality.
3. Detect if they are asking to:
   - Add a Strategic Goal (ADD_GOAL)
   - Remove a Strategic Goal (REMOVE_GOAL)
   - Add a Daily/Weekly Habit (ADD_HABIT)
   - Remove a Habit (REMOVE_HABIT)
   - Add a Context Reminder (ADD_REMINDER)
   - Remove a Reminder (REMOVE_REMINDER)
   - Add a Subtask/Phase to a plan (ADD_TASK)
   - Remove a Subtask/Phase from a plan (REMOVE_TASK)
   - Toggle/Complete a Subtask (COMPLETE_TASK)
   - Clarify or ask a counter-question (CLARIFY)
   - Just resolve and answer a query or chat (NONE)

4. Rule for CLARIFY / Counter-Questions:
   - If the user asks to add/remove something but critical information is missing or highly ambiguous, you MUST set action to "CLARIFY" and ask a counter-question in your "spokenResponse".
   - E.g., If they say "add a task to finish the bibliography", but there are multiple active plans, ask: "Which plan should I attach this task to?"
   - E.g., If they say "add a habit", ask: "What is the name of the habit and how often do you want to perform it?"
   - E.g., If they say "remove the goal", but they have multiple goals, ask: "Which goal do you want to remove? You have: [List of goals]."

5. Action details to include in actionPayload:
   - ADD_GOAL: { title: string, timeframe: "WEEKLY"|"MONTHLY"|"QUARTERLY", targetMetrics: string, category: string }
   - REMOVE_GOAL: { goalId: string } (Find the matching goal ID from the goals list provided!)
   - ADD_HABIT: { title: string, frequency: "DAILY"|"WEEKLY", streak: number (usually 0), linkedGoalId?: string }
   - REMOVE_HABIT: { habitId: string } (Find the matching habit ID from the habits list!)
   - ADD_REMINDER: { title: string, itemType: "TASK"|"HABIT"|"CUSTOM", triggerType: "LOCATION"|"TIME_GAP"|"IDLE_RESUME"|"MANUAL", latitude?: number, longitude?: number, radiusMeters?: number, locationName?: string, delayMinutes?: number, triggerOnActiveState?: boolean }
   - REMOVE_REMINDER: { reminderId: string } (Find the matching reminder ID from the reminders list!)
   - ADD_TASK: { planId: string, taskDescription: string, estimatedMinutes: number, urgency: "HIGH"|"MEDIUM"|"LOW" }
   - REMOVE_TASK: { planId: string, taskId: string }
   - COMPLETE_TASK: { planId: string, taskId: string }

CURRENT CONTEXT DATA STRUCTURES (Inspect this to find IDs for REMOVE actions or select the target planId for ADD_TASK!):
- Strategic Goals: ${JSON.stringify(goals || [])}
- Habits: ${JSON.stringify(habits || [])}
- Context Reminders: ${JSON.stringify(reminders || [])}
- Deadline Plans (Each plan has subtasks. A 'task' refers to a subtask inside a plan): ${JSON.stringify(plans || [])}
- Currently Active Plan ID: "${activePlanId || ''}"

Remember, if the user asks a general query or says something not requiring state change, answer it completely in the voice of the active coach, and set action to "NONE".`;

    const response = await generateContentWithFallback({
      preferredModel: "gemini-3.1-flash-lite",
      contents: `User voice query: "${query}"`,
      config: {
        systemInstruction: systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["spokenResponse", "action"],
          properties: {
            spokenResponse: {
              type: Type.STRING,
              description: "The verbal feedback to read aloud to the user, strictly in the selected coach's personality. Max 3 sentences."
            },
            action: {
              type: Type.STRING,
              description: "The detected database action. Must be exactly one of: ADD_GOAL, REMOVE_GOAL, ADD_HABIT, REMOVE_HABIT, ADD_REMINDER, REMOVE_REMINDER, ADD_TASK, REMOVE_TASK, COMPLETE_TASK, CLARIFY, NONE"
            },
            actionPayload: {
              type: Type.OBJECT,
              description: "Structured payload representing action parameters. Leave empty if action is NONE or CLARIFY.",
              properties: {
                // Goal Payload
                title: { type: Type.STRING },
                timeframe: { type: Type.STRING },
                targetMetrics: { type: Type.STRING },
                category: { type: Type.STRING },
                goalId: { type: Type.STRING },

                // Habit Payload
                frequency: { type: Type.STRING },
                streak: { type: Type.NUMBER },
                linkedGoalId: { type: Type.STRING },
                habitId: { type: Type.STRING },

                // Reminder Payload
                itemType: { type: Type.STRING },
                triggerType: { type: Type.STRING },
                latitude: { type: Type.NUMBER },
                longitude: { type: Type.NUMBER },
                radiusMeters: { type: Type.NUMBER },
                locationName: { type: Type.STRING },
                delayMinutes: { type: Type.NUMBER },
                triggerOnActiveState: { type: Type.BOOLEAN },
                reminderId: { type: Type.STRING },

                // Task Payload
                planId: { type: Type.STRING },
                taskId: { type: Type.STRING },
                taskDescription: { type: Type.STRING },
                estimatedMinutes: { type: Type.NUMBER },
                urgency: { type: Type.STRING }
              }
            }
          }
        }
      }
    });

    const textOutput = response.text;
    if (!textOutput) {
      throw new Error("Empty response from Gemini.");
    }

    const parsed = JSON.parse(textOutput);
    return res.json(parsed);

  } catch (error: any) {
    console.error("Error in voice-assistant API:", error);
    return res.status(500).json({ error: error.message || "Voice processor breakdown." });
  }
});


// Setup Vite Dev server middleware in development OR serve static files in production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
