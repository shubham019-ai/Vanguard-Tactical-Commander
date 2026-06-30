# 🛡️ Vanguard Tactical Commander

An aggressive, proactive tactical AI project manager that breaks down vague deadlines and chaotic goals into structured, actionable, and chronological action plans. Styled with a high-contrast tactical dark-ops aesthetic, this full-stack application brings military precision to your personal and professional productivity.

---

## 🌌 Core Concept & Mood

When goals are vague and deadlines are looming, panic sets in. **Vanguard Tactical Commander** acts as your AI commander (**Sergeant Steel**), cutting through the noise and turning overwhelming goals into discrete, time-bound, chronological missions. 

### Visual Identity & Theme
* **Tactical Command Center**: Styled with deep, slate-colored canvases, generous negative space, high-contrast borders, and clear typographic hierarchies.
* **Functional Accents**: Uses dynamic crimson warning indicators for severe deadlines and emerald green accents for completed objectives.
* **Aesthetic Pairings**: Bold display headings powered by **Space Grotesk** paired with tech-focused, monospace metadata using **JetBrains Mono**.

---

## 🚀 Key Features

### 1. 📋 Chronological Deadline Breakdown Engine
* Input complex, vague, or short-term deadlines (e.g., *"Write a 5-page case study by tonight"*).
* The AI engine instantly parses your request, analyzes complexity, and expands it into chronologically sequenced, time-blocked action steps.
* Real-time priority alerts scale dynamically based on hours remaining.

### 2. 🗣️ Tactical Voice Assistant (Click-to-Speak)
* Speak commands directly using the interactive **Tactical Voice Control** interface.
* **Optimized Listening Engine**: Transitioned fully to a high-performance, manual "Click-to-Speak" structure, eliminating noisy background listening or CPU-heavy wake-word checks.
* **Word Replication Patch**: Includes an intelligent, client-side transcript-merging algorithm (`mergeTranscripts`) that cures the common Android Chrome Web Speech API bug (where interim results repeat words and phrases in rapid succession).

### 3. 🎯 Goal & Habit Command Board
* Track long-term habits and secondary goals alongside immediate deadlines.
* Interactive progress bars visualize complete and pending missions in real time.
* Toggle between predefined high-intensity training schedules or define customized personal routines.

### 4. 🔒 Secure Session Persistence & Auth Sync
* Start instantly as a guest or create a secure, persistent account.
* Integrated full-stack auth engine automatically synchronized with the server database.
* **Smart Session Sync Guard**: Safely filters and prevents race conditions or overlapping states when logging in or logging out across multiple device sessions.

### 5. ⏰ Context-Aware Reminders & Recommendations
* Adaptive reminder panels trigger automatically based on active goals, local system time, or selected location presets.
* AI-curated **Productivity Recommendations** provide context-rich guidance on avoiding procrastination and achieving deep focus.

---

## 📂 Software Architecture & Project Structure

The application is built on a modern **Full-Stack React + Express** architecture designed to leverage server-side Gemini AI safely without exposing API keys to the browser.

```
├── .env.example              # Template for required server-side environments
├── db.json                   # Mock database storing users, plans, and states
├── metadata.json             # Applet descriptor, name, permissions, & capabilities
├── package.json              # Full-stack dependencies, compilation & dev scripts
├── server.ts                 # Full-stack server entry, API routing, & Vite middleware
├── server_db.ts              # Server-side persistent storage and file-based state layer
├── tsconfig.json             # TypeScript compiler settings
├── vite.config.ts            # Vite bundle & plugin configurations
└── src/
    ├── main.tsx              # Application client entry point
    ├── App.tsx               # Main client controller and layout orchestration
    ├── index.css             # Tailwind CSS custom themes and global styles
    ├── types.ts              # Centralized TypeScript types, interfaces, and enums
    ├── utils.ts              # Shared client utilities
    └── components/           # Modularized UI component ecosystem
        ├── AuthScreen.tsx                 # Full auth login/registration panels
        ├── ContextReminderModule.tsx      # Chronological notification alerts
        ├── DashboardHeader.tsx            # Header layout with session controls
        ├── DeadlineInput.tsx              # Interactive goal/deadline creator
        ├── GoalHabitTracker.tsx           # Monospace habit matrix panels
        ├── PlanTimeline.tsx               # Chronological steps & progress boards
        ├── ProductivityRecommendations.tsx# Dynamic tactical recommendations
        ├── SergeantBriefing.tsx           # Mission briefing generator outputs
        └── VoiceAssistant.tsx             # Interactive voice engine and text speaker
```

---

## 🛠️ Tech Stack & Key Libraries

* **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React (for uniform vector icons).
* **Backend**: Node.js, Express v4, TSX (for running TypeScript server files natively).
* **AI Engine**: `@google/genai` TypeScript SDK utilizing Gemini model servers securely on the backend.
* **Animations**: `motion` (by motion/react) managing smooth card transitions and tactical alert entries.
* **Build Tooling**: Vite 6, Esbuild (compiles and bundles TypeScript into optimized production code).

---

## ⚙️ Installation & Developer Setup

Follow these steps to run **Vanguard Tactical Commander** locally or deploy it to production.

### Prerequisites
* Node.js (version 18 or higher recommended)
* NPM or Yarn package manager

### 1. Install Dependencies
Run the installation script to fetch and set up the full-stack node modules:
```bash
npm install
```

### 2. Configure Environment Variables
Create a `.env` file in the root directory based on `.env.example`:
```bash
cp .env.example .env
```
Populate your environment variables:
```env
# REQUIRED: Your private Gemini API Key (keep this private!)
GEMINI_API_KEY="AIzaSyYourGeminiApiKeyHere"

# OPTIONAL: The hosted canonical URL of the application
APP_URL="http://localhost:3000"
```

### 3. Run the Development Server
Launch the full-stack development environment:
```bash
npm run dev
```
* This boots the backend Express server on **port 3000**.
* Vite's Dev Server runs in **Middleware Mode**, proxying all asset building and hot module requests on the exact same port.
* Open your browser and navigate to `http://localhost:3000`.

### 4. Build for Production
To package and bundle the application into a secure production build:
```bash
npm run build
```
The build script performs the following operations:
1. Compiles frontend assets into highly optimized static files inside `/dist`.
2. Bundles the custom backend `server.ts` into a single, high-performance CommonJS file at `dist/server.cjs` using **esbuild**. This bypasses relative path resolution overheads and speeds up server cold starts in cloud containers.

### 5. Start Production Server
Launch the production bundle:
```bash
npm run start
```
The application will run in production mode on host `0.0.0.0` on port `3000`.

---

## 💡 Important Operations & Custom logic

### Android Chrome Voice Replication Fix
The Web Speech API has a known bug in certain mobile browsers (especially Chrome on Android) where interim speech results are appended repeatedly, resulting in transcripts like *"what what are what are the what are the..."*.
The application solves this inside `src/components/VoiceAssistant.tsx` through an optimized string overlapping filter:
```typescript
function mergeTranscripts(s1: string, s2: string): string {
  // Tokenizes, identifies overlapping prefix/suffix boundaries,
  // and merges growing string inputs cleanly back into a readable sentence.
}
```

### Server DB State Management
Server states and user records are safely updated, parsed, and queried on the server via `server_db.ts` and saved persistently inside `db.json`. When logging out or switching profiles, client state indicators are cleanly cleared to prevent local token pollution.

---

*Move out and conquer your deadlines!* 🛡️
