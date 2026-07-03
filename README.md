"# 🔥 Gym Buddy
## ✨ Features

- **AI-Personalized Plans** — GPT-4o generates a 7-day workout plan (exercises, sets, reps, rest) and a full-day diet plan (calorie target, macros, 4 meals) tailored to your BMI, BMR, TDEE, goal, and dietary preference.
- **Streak Engine** — Daily workout / meal logging keeps a flame streak alive. 1 auto-freeze per week rescues a single missed day; 3+ days off resets.
- **Progress Tracking** — Manual weight logging with an SVG weight-trend chart, 30-day activity history, and quick body-metric squares (current weight, BMI, workouts logged, meals logged).
- **Segmented Plan Detail** — Workout view with expandable day cards, Diet view with per-meal macros.
- **Local Profile** — No login friction. One-tap onboarding, reset any time.

---

## 🧱 Tech Stack

| Layer     | Technology                                          |
|-----------|-----------------------------------------------------|
| Frontend  | React Native (Expo SDK 54), Expo Router, TypeScript |
| Backend   | FastAPI, Motor (async MongoDB)                      |
| Database  | MongoDB                                             |
| AI Layer  | OpenAI **GPT-4o** via `emergentintegrations`        |
| Charting  | `react-native-svg` (hand-rolled line chart)         |
| Icons     | `@expo/vector-icons` (Ionicons)                     |

---

