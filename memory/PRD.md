# Gym Buddy — Product Requirements (MVP)

## Overview
A mobile fitness app that generates AI-personalized workout & diet plans, tracks daily
consistency via a streak system, and visualises weight progress.

## Tech Stack
- Frontend: React Native (Expo Router)
- Backend: FastAPI + Motor (async MongoDB)
- Database: MongoDB
- AI Layer: OpenAI GPT-4o via Emergent Universal LLM Key (`emergentintegrations`)

## Feature List
1. Onboarding wizard: name, age, gender, height, weight, goal, activity level, diet
2. AI plan generation (7-day workout + full-day diet with 4 meals)
3. Dashboard with streak badge (flame + count), 7-day week strip, today's workout hero
4. Daily quick-log (workout done / meals logged) with automatic streak update logic
5. Streak freeze: 1 auto-freeze per ISO week if user misses a single day
6. Plan detail with segmented workout/diet views
7. Progress tab with SVG weight-trend chart, stat squares, 30-day activity list
8. Manual weight entry from dashboard
9. Profile view with regenerate-plan and reset-account actions

## Endpoints (`/api` prefix)
- POST `/user/profile` — create profile
- GET `/user/profile/{id}` — fetch profile
- PUT `/user/profile/{id}` — update profile
- GET `/user/metrics/{id}` — BMI/BMR/TDEE
- POST `/plan/generate` — generates & stores AI plan
- GET `/plan/{user_id}` — fetch stored plan
- POST `/log/daily` — upsert today's log, updates streak
- GET `/log/history/{user_id}?days=30` — recent logs
- GET `/streak/status/{user_id}` — streak + last 7 days completion
- POST `/weight` — log new weight
- GET `/weight/history/{user_id}` — full weight history

## Streak Logic
- Increments on any day the user logs workout or meals
- Continues on consecutive days
- 2-day gap: allowed once per ISO week (auto-freeze)
- 3+ day gap: streak resets to 1 (or 0 on stale-check)

## Auth
Simple local profile — user_id stored in AsyncStorage.
