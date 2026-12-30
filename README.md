<div align="center">

<!-- Brand Logo -->
<a href="https://believefit.onrender.com/">
  <img src="assets/logo.png" alt="BelieveFit Logo" width="96" height="96" />
</a>
<br />

<!-- Animated Typing Header -->
<a href="https://believefit.onrender.com/">
  <img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=700&size=30&duration=3000&pause=900&color=4CC9F0&center=true&vCenter=true&width=760&height=65&lines=BelieveFit+%E2%80%94+AI+Gym+Coach;Real-Time+Biomechanics+%26+Form+Scoring;33-Point+On-Device+MediaPipe+Pose+Engine;Privacy-First+Workout+%26+Progress+Hub" alt="BelieveFit — AI Gym Coach" />
</a>

<p>
  <strong> WORKOUT ASSISTANT FOR ALL LEVELS </strong> featuring real-time, on-device
  <strong>MediaPipe Pose Landmarker</strong> form scoring across 7 strength &amp; calisthenics movements,
  a multi-person <strong>Python / OpenCV</strong> video &amp; neural TTS voice coach backend, and connected workout,
  nutrition, and progress analytics.
</p>

<!-- Primary Action Buttons -->
<p>
  <a href="https://believefit.onrender.com/">
    <img src="https://img.shields.io/badge/Launch_Live_App-4CC9F0?style=for-the-badge&logo=vercel&logoColor=090D16" alt="Launch Live App" />
  </a>
  <a href="#-feature-showcase">
    <img src="https://img.shields.io/badge/Feature_Showcase-A78BFA?style=for-the-badge&logo=sparkles&logoColor=090D16" alt="Feature Showcase" />
  </a>
  <a href="#-local-setup">
    <img src="https://img.shields.io/badge/Local_Setup-6EE787?style=for-the-badge&logo=terminal&logoColor=090D16" alt="Local Setup" />
  </a>
</p>

<!-- Frontend Tech Stack Badges (from frontend/package.json) -->
<p>
  <img src="https://img.shields.io/badge/React-19-4CC9F0?style=flat-square&logo=react&logoColor=090D16" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8-A78BFA?style=flat-square&logo=vite&logoColor=090D16" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=090D16" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/MediaPipe_Tasks_Vision-1.5-0097A7?style=flat-square&logo=google&logoColor=white" alt="MediaPipe Tasks Vision" />
  <img src="https://img.shields.io/badge/Framer_Motion-15-EC4899?style=flat-square&logo=framer&logoColor=white" alt="Framer Motion" />
  <img src="https://img.shields.io/badge/Recharts-3.11-6EE787?style=flat-square" alt="Recharts" />
  <img src="https://img.shields.io/badge/React_Router-7-CA4245?style=flat-square&logo=reactrouter&logoColor=white" alt="React Router 7" />
  <img src="https://img.shields.io/badge/Supabase-2.121-3ECF8E?style=flat-square&logo=supabase&logoColor=090D16" alt="Supabase" />
  <img src="https://img.shields.io/badge/Google_GenAI-2.4-4285F4?style=flat-square&logo=google&logoColor=white" alt="Google GenAI" />
  <img src="https://img.shields.io/badge/Zod-4-3068B7?style=flat-square&logo=zod&logoColor=white" alt="Zod" />
</p>

<!-- Backend & Infrastructure Badges (from requirements.txt & Dockerfile) -->
<p>
  <img src="https://img.shields.io/badge/Python-3.11+-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.11+" />
  <img src="https://img.shields.io/badge/OpenCV-4.9+-5C3EE8?style=flat-square&logo=opencv&logoColor=white" alt="OpenCV" />
  <img src="https://img.shields.io/badge/Edge_TTS-Neural_Voice-0078D4?style=flat-square" alt="Edge TTS" />
  <img src="https://img.shields.io/badge/SQLite-Session_Auth-0F80CC?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Docker-Multi--Stage-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
</p>

<br />

<!-- Clickable Hero Preview -->
<a href="[YOUR_LIVE_PROJECT_URL]">
  <img src="assets/believefit-demo.gif" alt="BelieveFit Interactive UI & Live Pose Analysis Preview" width="100%" />
</a>

<sub><em>Click the preview above to launch the live app — replace <code>[YOUR_LIVE_PROJECT_URL]</code> with your deployed URL.</em></sub>

</div>

---

## ✨ Feature Showcase

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/pose-analysis.png" alt="BelieveFit Real-Time Pose & Biomechanics Analyzer" width="100%" />
      <h3>🎯 Real-Time Pose &amp; Biomechanics Analyzer</h3>
      <p>
        33-point on-device <strong>MediaPipe Pose Landmarker</strong> with high-DPI <code>PoseSkeletonCanvas</code> overlays,
        color-coded joint status, live angle badges, temporal smoothing (<code>low-pass</code> / EMA), a 5-phase rep state machine,
        confidence-separated 0–100 weighted scoring, and a built-in simulated preview mode.
      </p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/dashboard.png" alt="BelieveFit Athlete Command Dashboard" width="100%" />
      <h3>📊 Athlete Command Dashboard</h3>
      <p>
        Dark-mode training HUD surfacing today's target lift, latest form score with technique trend delta,
        animated KPI counters (<code>AnimatedNumber</code>), recent analyzed sessions, and a transparent module roadmap
        highlighting the planned conversational <strong>AI Coach</strong> and modular ML interface.
      </p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="assets/workouts.png" alt="BelieveFit 7-Movement Workout Library" width="100%" />
      <h3>🏋️ 7-Movement Workout Library</h3>
      <p>
        Dedicated analyzers for <strong>Squat, Sit-Up, Deadlift, Bench Press, Planche Lean, Front Lever Raise,</strong> and
        <strong>L-Sit</strong> — each paired with camera-angle guidance, custom SVG biomechanical blueprints,
        explicit single-camera limitations, and spring-animated category filter tabs.
      </p>
    </td>
    <td width="50%" valign="top">
      <img src="assets/progress.png" alt="BelieveFit Progress & Form Telemetry Charts" width="100%" />
      <h3>📈 Progress &amp; Form Telemetry Charts</h3>
      <p>
        Interactive <strong>Recharts</strong> visualizations tracking Average vs. Best Form Score and Reps Completed per session
        across 7d / 30d / 90d / All-Time windows, with per-exercise filters, full session logs, and integrated
        <strong>Diet &amp; Macro Tracking</strong> (<code>/diet</code>) plus progress photo history.
      </p>
    </td>
  </tr>
</table>

---

## 🏗️ Engineering Highlights & Architecture

- **Privacy-First On-Device Vision:** Live webcam analysis runs entirely inside the browser (`0 KB` of raw video uploaded for form scoring). Only compact structured summaries (reps, duration, form scores, confidence, feedback cues) are saved locally or synced via optional Supabase integration.
- **Python AI Video & Neural Voice Coach Backend:** Full local video processing (`pipeline.py`, `form_scorer.py`, `coach.py`) supporting up to 2 athletes simultaneously, OpenCV skeleton/HUD rendering, and natural coaching voiceovers generated with Microsoft `edge-tts` (`voice_coach.py`) and `ffmpeg`.
- **Hardened Multi-User Server & Deployment:** Custom SQLite authentication (`db.py`) with `HttpOnly` / `SameSite=Strict` cookies, per-user media & job ownership enforcement, IP rate limiting, CSP headers, and HTTP 206 Range video streaming (`app.py`), packaged with a multi-stage `Dockerfile`, `render.yaml`, and `vercel.json`.

<details>
<summary><strong>📂 View Repository Structure</strong></summary>

```text
BelieveFit/
├── assets/                 # README screenshots & animated UI preview GIF
├── frontend/               # React 19 + TypeScript + Vite 8 + Tailwind CSS 4 SPA
│   ├── src/
│   │   ├── components/     # AppShell, PoseSkeletonCanvas, ExerciseBlueprintSvg, UI primitives
│   │   ├── context/        # BelieveFitContext (auth, onboarding, sessions, settings)
│   │   ├── lib/
│   │   │   ├── pose/               # MediaPipe Pose Landmarker engine & landmark types
│   │   │   ├── exercise-analysis/  # 7 live analyzers, smoothing, rep state machine, scoring
│   │   │   └── storage/            # Local repository, seed data & optional Supabase client
│   │   └── pages/          # Landing, Auth, Dashboard, Workouts, Analysis, Progress, Diet, etc.
│   └── package.json        # Frontend dependencies & scripts
├── web/                    # Production-compiled SPA served by app.py & Vercel
├── app.py                  # Full-stack HTTP server, security headers & Range video streaming
├── coach.py                # CLI entry point: analysis + neural TTS voice + dashboard video
├── pipeline.py             # Multi-person MediaPipe / OpenCV pose pipeline & HUD renderer
├── form_scorer.py          # Exercise biomechanics, joint thresholds & rep state machines
├── pose_utils.py           # Model loading, landmark smoothing & angle geometry
├── voice_coach.py          # Microsoft edge-tts neural coaching track generator
├── dashboard.py            # Offline analytics dashboard video renderer
├── db.py                   # SQLite user accounts, sessions & per-user workout logs
├── demo.py                 # Pure-math simulation engine for instant preview
├── requirements.txt        # Python backend dependencies
├── Dockerfile              # Multi-stage build (Node 22 frontend -> Python 3.11 backend)
├── render.yaml             # Render Docker web service & persistent disk blueprint
└── vercel.json             # Vercel static output & API reverse-proxy config
```

</details>

---

## 🚀 Local Setup

### 1. Frontend Dev Server (`React` + `Vite`)

Requires **Node.js `^22.12.0`** (as specified in `frontend/package.json`).

```bash
cd frontend
npm install
npm run dev          # Starts Vite dev server at http://localhost:3000
```

Useful frontend scripts & checks:

```bash
npm run lint                                               # Type-check with tsc --noEmit
npm run build                                              # Production build to frontend/dist
npm run preview                                            # Preview production build locally
npx tsx --test src/lib/exercise-analysis/analysis.test.ts  # Exercise analyzer unit tests
```

> **Optional Cloud Sync:** Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your environment to enable optional Supabase syncing. Without them, BelieveFit runs seamlessly in on-device mode.

### 2. Full-Stack Python Server & CLI Voice Coach

Requires **Python 3.10+** (Docker/Render uses **Python 3.11**).

```bash
# Install backend dependencies
pip install -r requirements.txt

# Launch full-stack server (API + compiled web/ frontend) at http://localhost:8000
python app.py

# Analyze a workout video via CLI with neural TTS coaching track
python coach.py videos/squat.mp4 --exercise squat
python coach.py videos/pushups.mp4 --exercise pushup --people 1

# Run Python test suite
pytest -v
```

### 3. Docker (Production Parity)

Builds the React/Vite frontend in a Node 22 stage and serves it from the Python 3.11 backend on port `10000`:

```bash
docker build -t believefit .
docker run -p 10000:10000 believefit
```

---

> **Disclaimer:** BelieveFit provides camera-based fitness technique guidance and is **not** a medical evaluation or clinical diagnostic tool. Live camera video stays on your device during browser-based form analysis.
