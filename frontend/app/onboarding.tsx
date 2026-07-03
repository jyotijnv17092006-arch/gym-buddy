import { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { colors, spacing, radius } from "@/src/theme";
import { createProfile, generatePlan, Activity, Diet, Gender, Goal } from "@/src/api";

const HERO_BG =
  "https://images.unsplash.com/photo-1552674605-db6ffd4facb5?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjY2NjV8MHwxfHNlYXJjaHwxfHxydW5uaW5nJTIwZGFyayUyMG5pZ2h0JTIwc2lsaG91ZXR0ZXxlbnwwfHx8fDE3ODMwODQ2OTl8MA&ixlib=rb-4.1.0&q=85";

const STEPS = ["Basics", "Body", "Goal", "Activity", "Diet"];

const GOAL_OPTIONS: { label: string; value: Goal }[] = [
  { label: "Lose Weight", value: "weight_loss" },
  { label: "Build Muscle", value: "muscle_gain" },
  { label: "Maintain", value: "maintenance" },
];
const ACTIVITY_OPTIONS: { label: string; value: Activity }[] = [
  { label: "Sedentary", value: "sedentary" },
  { label: "Light", value: "light" },
  { label: "Moderate", value: "moderate" },
  { label: "Active", value: "active" },
  { label: "Very Active", value: "very_active" },
];
const DIET_OPTIONS: { label: string; value: Diet }[] = [
  { label: "Omnivore", value: "omnivore" },
  { label: "Vegetarian", value: "vegetarian" },
  { label: "Vegan", value: "vegan" },
  { label: "Keto", value: "keto" },
  { label: "Pescatarian", value: "pescatarian" },
];
const GENDER_OPTIONS: { label: string; value: Gender }[] = [
  { label: "Male", value: "male" },
  { label: "Female", value: "female" },
  { label: "Other", value: "other" },
];

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("Analyzing your metrics…");

  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState<Gender>("male");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [goal, setGoal] = useState<Goal>("weight_loss");
  const [activity, setActivity] = useState<Activity>("moderate");
  const [diet, setDiet] = useState<Diet>("omnivore");

  const canNext = (() => {
    if (step === 0) return name.trim().length > 0 && !!age && Number(age) >= 10;
    if (step === 1) return !!height && !!weight && Number(height) > 50 && Number(weight) > 20;
    if (step === 2) return !!goal;
    if (step === 3) return !!activity;
    if (step === 4) return !!diet;
    return false;
  })();

  const next = async () => {
    Haptics.selectionAsync().catch(() => {});
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      return;
    }
    // final: create profile + generate plan
    setLoading(true);
    setLoadingText("Creating your profile…");
    try {
      const profile = await createProfile({
        name: name.trim(),
        age: Number(age),
        gender,
        height_cm: Number(height),
        weight_kg: Number(weight),
        goal,
        activity_level: activity,
        diet_pref: diet,
      });
      await AsyncStorage.setItem("user_id", profile.id);
      setLoadingText("Calibrating your AI plan…");
      await generatePlan(profile.id);
      router.replace("/(tabs)");
    } catch (e: any) {
      console.warn("onboarding error", e?.response?.data || e?.message);
      setLoadingText("Something went wrong. Try again.");
      setTimeout(() => setLoading(false), 1200);
    }
  };

  const back = () => {
    if (step === 0) return;
    setStep(step - 1);
  };

  if (loading) {
    return (
      <View style={styles.loading} testID="onboarding-loading">
        <ActivityIndicator size="large" color={colors.brand} />
        <Text style={styles.loadingText}>{loadingText}</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Image source={{ uri: HERO_BG }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
      <LinearGradient
        colors={["rgba(18,18,18,0.4)", "rgba(18,18,18,0.85)", colors.surface]}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFillObject}
      />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* Progress bar */}
          <View style={styles.progressWrap} testID="onboarding-progress">
            {STEPS.map((s, i) => (
              <View
                key={s}
                style={[
                  styles.progressSeg,
                  { backgroundColor: i <= step ? colors.brand : colors.surfaceTertiary },
                ]}
              />
            ))}
          </View>

          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.stepLabel}>STEP {step + 1} / {STEPS.length}</Text>
            <Text style={styles.title}>
              {step === 0 && "Let's get you set up."}
              {step === 1 && "Tell us about your body."}
              {step === 2 && "What's your goal?"}
              {step === 3 && "How active are you?"}
              {step === 4 && "Any diet preference?"}
            </Text>

            {step === 0 && (
              <View style={{ gap: spacing.lg }}>
                <TextInput
                  testID="input-name"
                  placeholder="Name"
                  placeholderTextColor={colors.onSurfaceSecondary}
                  value={name}
                  onChangeText={setName}
                  style={styles.input}
                />
                <TextInput
                  testID="input-age"
                  placeholder="Age"
                  placeholderTextColor={colors.onSurfaceSecondary}
                  keyboardType="number-pad"
                  value={age}
                  onChangeText={setAge}
                  style={styles.input}
                />
                <View style={styles.row}>
                  {GENDER_OPTIONS.map((g) => (
                    <Pressable
                      key={g.value}
                      testID={`gender-${g.value}`}
                      onPress={() => { Haptics.selectionAsync().catch(() => {}); setGender(g.value); }}
                      style={[styles.chip, gender === g.value && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, gender === g.value && styles.chipTextActive]}>
                        {g.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {step === 1 && (
              <View style={{ gap: spacing.lg }}>
                <TextInput
                  testID="input-height"
                  placeholder="Height (cm)"
                  placeholderTextColor={colors.onSurfaceSecondary}
                  keyboardType="numeric"
                  value={height}
                  onChangeText={setHeight}
                  style={styles.input}
                />
                <TextInput
                  testID="input-weight"
                  placeholder="Weight (kg)"
                  placeholderTextColor={colors.onSurfaceSecondary}
                  keyboardType="numeric"
                  value={weight}
                  onChangeText={setWeight}
                  style={styles.input}
                />
              </View>
            )}

            {step === 2 && (
              <View style={{ gap: spacing.md }}>
                {GOAL_OPTIONS.map((g) => (
                  <Pressable
                    key={g.value}
                    testID={`goal-${g.value}`}
                    onPress={() => { Haptics.selectionAsync().catch(() => {}); setGoal(g.value); }}
                    style={[styles.optionCard, goal === g.value && styles.optionCardActive]}
                  >
                    <Text style={[styles.optionText, goal === g.value && styles.optionTextActive]}>{g.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}

            {step === 3 && (
              <View style={{ gap: spacing.md }}>
                {ACTIVITY_OPTIONS.map((a) => (
                  <Pressable
                    key={a.value}
                    testID={`activity-${a.value}`}
                    onPress={() => { Haptics.selectionAsync().catch(() => {}); setActivity(a.value); }}
                    style={[styles.optionCard, activity === a.value && styles.optionCardActive]}
                  >
                    <Text style={[styles.optionText, activity === a.value && styles.optionTextActive]}>{a.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}

            {step === 4 && (
              <View style={{ gap: spacing.md }}>
                {DIET_OPTIONS.map((d) => (
                  <Pressable
                    key={d.value}
                    testID={`diet-${d.value}`}
                    onPress={() => { Haptics.selectionAsync().catch(() => {}); setDiet(d.value); }}
                    style={[styles.optionCard, diet === d.value && styles.optionCardActive]}
                  >
                    <Text style={[styles.optionText, diet === d.value && styles.optionTextActive]}>{d.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </ScrollView>

          <View style={styles.footer}>
            {step > 0 && (
              <Pressable onPress={back} testID="btn-back" style={styles.backBtn}>
                <Text style={styles.backText}>BACK</Text>
              </Pressable>
            )}
            <Pressable
              testID="btn-next"
              onPress={next}
              disabled={!canNext}
              style={[styles.nextBtn, !canNext && { opacity: 0.4 }]}
            >
              <Text style={styles.nextText}>
                {step === STEPS.length - 1 ? "GENERATE PLAN" : "NEXT"}
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  loading: {
    flex: 1,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.lg,
  },
  loadingText: { color: colors.onSurface, fontSize: 16, letterSpacing: 1 },
  progressWrap: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  progressSeg: { flex: 1, height: 3, borderRadius: 2 },
  scroll: { padding: spacing.lg, paddingTop: spacing.xxl, paddingBottom: spacing.xl },
  stepLabel: {
    color: colors.brand,
    fontSize: 12,
    letterSpacing: 2,
    marginBottom: spacing.sm,
    fontWeight: "600",
  },
  title: {
    color: colors.onSurface,
    fontSize: 34,
    lineHeight: 38,
    fontWeight: "600",
    marginBottom: spacing.xl,
  },
  input: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.onSurface,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    borderRadius: radius.md,
    fontSize: 16,
  },
  row: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  chip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { color: colors.onSurfaceSecondary, fontWeight: "500" },
  chipTextActive: { color: colors.onBrandPrimary, fontWeight: "600" },
  optionCard: {
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  optionCardActive: {
    borderColor: colors.brand,
    backgroundColor: colors.brandTertiary,
  },
  optionText: { color: colors.onSurface, fontSize: 18, fontWeight: "500" },
  optionTextActive: { color: colors.brand, fontWeight: "600" },
  footer: {
    flexDirection: "row",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    paddingTop: spacing.sm,
  },
  backBtn: {
    paddingHorizontal: spacing.lg,
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  backText: { color: colors.onSurfaceSecondary, letterSpacing: 1, fontWeight: "600" },
  nextBtn: {
    flex: 1,
    backgroundColor: colors.brand,
    paddingVertical: 16,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  nextText: { color: colors.onBrandPrimary, fontSize: 15, letterSpacing: 1.5, fontWeight: "700" },
});
