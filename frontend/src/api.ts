import axios from "axios";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
export const API = `${BASE}/api`;

export const api = axios.create({
  baseURL: API,
  timeout: 60000,
});

// ---- Types ----
export type Goal = "weight_loss" | "muscle_gain" | "maintenance";
export type Activity = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type Gender = "male" | "female" | "other";
export type Diet = "omnivore" | "vegetarian" | "vegan" | "keto" | "pescatarian";

export type Profile = {
  id: string;
  name: string;
  age: number;
  gender: Gender;
  height_cm: number;
  weight_kg: number;
  goal: Goal;
  activity_level: Activity;
  diet_pref: Diet;
  streak_count: number;
  last_log_date?: string | null;
  freeze_used_week?: string;
};

export type Exercise = { name: string; sets: number; reps: string; rest_sec: number };
export type WorkoutDay = {
  day: string;
  focus: string;
  is_rest: boolean;
  duration_min: number;
  exercises: Exercise[];
};
export type Meal = {
  name: string;
  items: string[];
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
};
export type Plan = {
  id: string;
  user_id: string;
  created_at: string;
  metrics: { bmi: number; bmr: number; tdee: number; target_calories: number };
  workout_plan: { summary: string; days: WorkoutDay[] };
  diet_plan: {
    target_calories: number;
    macros: { protein_g: number; carbs_g: number; fat_g: number };
    meals: Meal[];
  };
};

export type StreakStatus = {
  streak_count: number;
  freeze_available: boolean;
  last_log_date?: string | null;
  week: { date: string; day: string; completed: boolean }[];
};

// ---- Helpers ----
export const createProfile = async (payload: Omit<Profile, "id" | "streak_count">) => {
  const { data } = await api.post<Profile>("/user/profile", payload);
  return data;
};
export const getProfile = async (id: string) => {
  const { data } = await api.get<Profile>(`/user/profile/${id}`);
  return data;
};
export const updateProfile = async (id: string, payload: Omit<Profile, "id" | "streak_count">) => {
  const { data } = await api.put<Profile>(`/user/profile/${id}`, payload);
  return data;
};
export const generatePlan = async (user_id: string) => {
  const { data } = await api.post<Plan>("/plan/generate", { user_id });
  return data;
};
export const getPlan = async (user_id: string) => {
  const { data } = await api.get<Plan>(`/plan/${user_id}`);
  return data;
};
export const logDaily = async (user_id: string, workout_done: boolean, meals_logged: boolean) => {
  const { data } = await api.post("/log/daily", { user_id, workout_done, meals_logged });
  return data;
};
export const streakStatus = async (user_id: string) => {
  const { data } = await api.get<StreakStatus>(`/streak/status/${user_id}`);
  return data;
};
export const logWeight = async (user_id: string, weight_kg: number) => {
  const { data } = await api.post("/weight", { user_id, weight_kg });
  return data;
};
export const weightHistory = async (user_id: string) => {
  const { data } = await api.get<{ entries: { date: string; weight_kg: number }[] }>(
    `/weight/history/${user_id}`
  );
  return data.entries;
};
export const logHistory = async (user_id: string, days = 30) => {
  const { data } = await api.get<{ logs: any[] }>(`/log/history/${user_id}?days=${days}`);
  return data.logs;
};
