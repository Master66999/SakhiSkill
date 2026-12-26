# SkillSaathi — Bolo. Seekho. Level up.

> **AI-Powered Personal Learning Platform** built for the **Sarvam AI Year-End Hackathon (Learn a New Skill track)**.  
> Tagline: **Learn by doing. Grow every day.**

SkillSaathi lets anyone learn a new skill in their own language through voice-first onboarding, personalised quest roadmaps, interactive lessons with audio playback, hands-on exercises with AI feedback, a conversational voice tutor, and single-question quizzes backed by persistent SQLite progress tracking.

---

## 1. Design System & Visual Architecture

SkillSaathi uses a cohesive **tactile neo-playful learning design system** across every screen (`Home`, `Course Builder`, `Lesson Studio`, `Voice Tutor`, and `Quiz & Progress`).

### A. Color Palette & Semantic Roles (`@theme` Tokens in `src/index.css`)

| Token | Hex | Semantic Role |
| :--- | :--- | :--- |
| `--color-violet` | `#5B2EE5` | Global page canvas background across all views |
| `--color-ink` | `#17123A` | Primary text, `3px` structural borders, solid drop shadows, and dark code blocks |
| `--color-surface` | `#FFFFFF` | Elevated cards, inputs, upcoming path nodes, and speech bubbles |
| `--color-yellow` | `#FFD23F` | Primary CTAs (`Start my quest`, `Continue lesson`, `Listen`), active lesson node, and code syntax highlights |
| `--color-pink` | `#FF5C8A` | Dedicated **voice & microphone** accent (`Bolo` mic, `Tap and speak` tutor mic, listening states) |
| `--color-green` | `#22C58B` | **Completion & success** states (`Check my answer`, completed path nodes, unlocked milestones, right quiz answers) |
| `--color-sky` | `#BDEBFF` | Quest path container, secondary info pills, user chat bubbles, and selected options |
| `--color-muted` | `#4C4773` | Secondary supporting copy with readable contrast on white surfaces |

### B. Typography & Multilingual Script Support (`index.html` & `src/utils/fonts.js`)

- **Primary Display & Body Font:** `Baloo 2` (weights `500`, `600`, `700`, `800`) loaded via Google Fonts for friendly, high-legibility headings and UI text.
- **On-Demand Regional Baloo Script Loading:** `ensureScriptFont(languageCode)` dynamically injects matching Google Fonts only when a learner switches to that script, keeping initial load fast while ensuring consistent stroke weight across Indic scripts:
  - `hi-IN` / `mr-IN` (Devanagari): `Baloo 2`
  - `bn-IN` (Bengali): `Baloo Da 2`
  - `ta-IN` (Tamil): `Baloo Thambi 2`
  - `te-IN` (Telugu): `Baloo Tammudu 2`
  - `gu-IN` (Gujarati): `Baloo Bhai 2`
  - `od-IN` (Odia): `Baloo Bhaina 2`
  - `ml-IN` (Malayalam): `Baloo Chettan 2`
  - `kn-IN` (Kannada): `Baloo Tamma 2`
  - `pa-IN` (Punjabi): `Baloo Paaji 2`
- **Code & Technical Snippets:** `JetBrains Mono` rendered inside `#17123A` ink code blocks with `#FFD23F` yellow text.

### C. Tactile Surfaces, Borders & Interaction Physics (`src/index.css`)

- **Borders & Radii:** Every card, button, input, and quest node uses a **`3px` solid `#17123A` border** with `18px–28px` corner radii (`.tactile-card`, `.tactile-card-lg`, `.tactile-btn`, `.tactile-input`, `.tactile-circle`).
- **Zero-Blur Solid Shadows:** Cards use `0 5px 0 #17123A` or `0 6px 0 #17123A`; buttons and inputs use `0 4px 0 #17123A`.
- **Press-Down Micro-Interaction:** Hovering lifts a button `1px`; pressing moves it down `3px–4px` into its solid ink shadow (`box-shadow: 0 1px 0 #17123A`), giving physical click feedback without blur or clutter.
- **Script Speech Bubbles:** `.script-bubble` adds a `12px` rotated speech-bubble tail with matching `#17123A` border and solid shadow.

### D. Accessibility & Responsiveness

- **Viewport Support:** Responsive from **`360px` mobile** up to wide desktop displays (`max-w-6xl`).
- **Mobile Stacking:** On `< lg` screens, multi-column layouts stack vertically—most notably in **Lesson Studio**, where the sky `#BDEBFF` quest path automatically sits above the active lesson card.
- **Keyboard Focus:** Explicit `3px` high-contrast `:focus-visible` outlines (`#FFD23F` on violet, `#5B2EE5` on white inputs).
- **Reduced Motion:** Respects `@media (prefers-reduced-motion: reduce)` by disabling mic pulse animations and button transitions.

---

## 2. Screen-by-Screen Design & UX

1. **Top Navigation (`src/components/TopNav.jsx`)**
   - Seamless `#5B2EE5` header with the yellow `SkillSaathi` wordmark, four core routes (`Home`, `Learn`, `Tutor`, `Quiz`), a top-right native-script **Language Switcher**, and a compact clickable **`Live Sarvam AI` / `Demo mode`** badge that opens a status popover instead of taking up a full-width banner.

2. **Home (`src/components/HomeView.jsx`)**
   - **New Users:** Centered hero with tilted script speech bubbles (`सीखो`, `Learn`, `शिका`, `கற்க`, `শেখো`) that switch the active language on click, *"Bolo. Seekho. Level up."* display headline, central `#FF5C8A` voice mic (`idle`, `listening`, `processing`), `"or type a skill..."` input + yellow `Start my quest` CTA, and 4 quick-start skill cards (`Python`, `SQL`, `Web dev`, `Money`).
   - **Returning Users:** Leads immediately with a **Continue lesson** card (current lesson title, progress bar, quest switcher), followed by a compact 3-card metrics strip (**Learning streak**, **Today's goal**, and **Quiz accuracy**), then the voice/skill launcher below.

3. **3-Step Course Builder (`src/components/CourseBuilderView.jsx`)**
   - Tactile stepper (`1. Skill`, `2. Level & goal`, `3. Time & language`) pre-filled when launched from Home.
   - Level cards (`Beginner`, `Intermediate`, `Advanced`) in sky, yellow, and green, daily time pills (`15–60 min`), and full 11-language selector.

4. **Lesson Studio (`src/components/LessonStudioView.jsx`)**
   - **Left Column (`#BDEBFF`):** Staggered **Quest Level Path** (`lg:-translate-x-5` / `lg:translate-x-5`) with green checkmark nodes (done), yellow play node (current), and white numbered nodes (upcoming).
   - **Center Column:**
     - **Lesson Card:** Explanation (`max-w-[68ch]`), `#17123A` dark code blocks, yellow **`Listen`** Bulbul audio button with speed controls (`0.85x`, `1.0x`, `1.2x`), and collapsible Objectives & Key Takeaways.
     - **Your Turn Card:** Hands-on exercise textarea, hint toggle, green **`Check my answer`** AI feedback button, Quick Check MCQs, and **`Mark complete & continue`**.
   - **Right Column (`Stuck? Just ask.`):** Sticky inline voice tutor card with sample/latest question bubble, central pink mic (`idle`, `listening`, `processing`, `speaking`), quick text input, and link to the full Tutor view.

5. **Voice AI Tutor (`src/components/TutorView.jsx`)**
   - Dedicated conversational workspace with a large central `#FF5C8A` mic button reflecting live states (`idle`, `listening`, `processing`, `speaking`), Auto-Speak toggle, starter prompts, sky/white chat bubbles with per-reply **`Play`** buttons, and text composer.

6. **Quiz & Progress (`src/components/QuizArenaView.jsx`)**
   - **One-question-at-a-time** quiz runner with tactile progress bar, instant right/wrong feedback with explanations, and final score card.
   - **Milestones & Quests:** Displays unlocked achievements, active quests (switch/delete), and recent quiz scores.

---

## 3. Sarvam AI Integrations

All Sarvam AI calls run securely on the Express backend (`server/services/sarvam.js`) using `SARVAM_API_KEY` from `.env`:

| Capability | Sarvam Product | Endpoint | Model |
| :--- | :--- | :--- | :--- |
| Roadmaps, Lessons, Quizzes | Sarvam LLM | `POST https://api.sarvam.ai/v1/chat/completions` | `sarvam-105b` |
| Interactive AI Tutor & Exercise Feedback | Sarvam LLM (Conversational) | `POST https://api.sarvam.ai/v1/chat/completions` | `sarvam-105b-conversations` |
| Voice Question Transcription | Saaras Speech-to-Text | `POST https://api.sarvam.ai/speech-to-text` | `saaras:v4` |
| Multilingual Lesson & Tutor Audio | Bulbul Text-to-Speech | `POST https://api.sarvam.ai/text-to-speech` | `bulbul:v4-flash` |

Supported languages: English (`en-IN`), Hindi (`hi-IN`), Marathi (`mr-IN`), Tamil (`ta-IN`), Telugu (`te-IN`), Bengali (`bn-IN`), Kannada (`kn-IN`), Gujarati (`gu-IN`), Punjabi (`pa-IN`), Malayalam (`ml-IN`), and Odia (`od-IN`).

> **Transparent Demo Mode:** If `SARVAM_API_KEY` is missing in `.env`, the top nav shows a clickable `Demo mode` badge, sample roadmaps/lessons/quizzes/tutor replies are clearly labelled, and Saaras/Bulbul voice controls explicitly explain that live voice requires `SARVAM_API_KEY`.

---

## 4. Setup & Running Locally

### Prerequisites
- **Node.js v22.0+** (uses built-in `node:sqlite`, `fetch`, and `FormData`)
- A **Sarvam AI API key** from [dashboard.sarvam.ai](https://dashboard.sarvam.ai/)

### Install & Configure
```bash
npm install
```
Add your key to `.env` in the project root (already ignored by `.gitignore`):
```env
SARVAM_API_KEY=your_sarvam_api_key_here
PORT=3001
```

### Development (Vite + Express)
```bash
npm run dev
```
Open **http://localhost:5173** (proxies `/api/*` to Express on port `3001`).

### Production Build & Start
```bash
npm run build
npm start
```
Express serves the built `dist/` bundle alongside `/api/*` on **http://localhost:3001** (or `process.env.PORT`).

### Deploying on Render (Web Service)
SkillSaathi is a full-stack Node + React app, so deploy it as a **Render Web Service** (not a Static Site)—a `render.yaml` Blueprint is included in the repository:
- **Runtime:** Node (`>= 22.0.0`, e.g. `NODE_VERSION=22.18.0`)
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Environment Variables:** `SARVAM_API_KEY`, `SESSION_SECRET` (64-char hex), and optional `ALLOWED_ORIGINS` (comma-separated URLs if using a custom domain)

---

## 5. Project Structure

```text
├── .env
├── index.html                  # Baloo 2 + JetBrains Mono entry
├── package.json
├── vite.config.js
├── server/
│   ├── config.js               # Env config, Sarvam model IDs, 11 languages
│   ├── index.js                # Express server + dist/ static serving
│   ├── db/store.js             # Persistent SQLite store (courses, progress, quizzes, chat, streaks)
│   ├── routes/api.js           # REST API endpoints
│   └── services/
│       ├── sarvam.js           # Sarvam LLM, Saaras STT, Bulbul TTS clients
│       └── demoFallback.js     # Labelled Demo Mode responses when key is absent
└── src/
    ├── App.jsx                 # Top-level routing & state
    ├── index.css               # Tailwind @theme tokens & tactile primitives
    ├── api/client.js           # Frontend API client & audio decoder
    ├── utils/fonts.js          # On-demand regional Baloo font loader
    └── components/
        ├── TopNav.jsx          # Slim top nav, language switcher, status badge
        ├── HomeView.jsx        # Script bubbles, mic hero, skill cards, returning dashboard
        ├── CourseBuilderView.jsx # 3-step quest builder
        ├── LessonStudioView.jsx  # Quest path, lesson/exercise, inline voice tutor
        ├── TutorView.jsx       # Full-screen conversational voice tutor
        └── QuizArenaView.jsx   # Single-question quiz runner, milestones & quests
```
