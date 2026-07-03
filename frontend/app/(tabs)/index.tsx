import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { colors, spacing, radius } from "@/src/theme";
import {
  getProfile,
  getPlan,
  streakStatus,
  logDaily,
  logWeight,
  Profile,
  Plan,
  StreakStatus,
} from "@/src/api";

const HERO_BG =
  "https://images.unsplash.com/photo-1517241034903-9a4c3ab12f00?crop=entropy&cs=srgb&fm=jpg&ixid=M3w7NTY2NjZ8MHwxfHNlYXJjaHwxfHxkYXJrJTIwYWJzdHJhY3QlMjBhdGhsZXRpYyUyMHRleHR1cmV8ZW58MHx8fHwxNzgzMDg0Njk5fDA&ixlib=rb-4.1.0&q=85";

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function Dashboard() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [streak, setStreak] = useState<StreakStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [weightModal, setWeightModal] = useState(false);
  const [newWeight, setNewWeight] = useState("");

  const load = useCallback(async () => {
    const userId = await AsyncStorage.getItem("user_id");
    if (!userId) return;
    try {
      const [p, pl, s] = await Promise.all([
        getProfile(userId),
        getPlan(userId).catch(() => null),
        streakStatus(userId),
      ]);
      setProfile(p);
      setPlan(pl);
      setStreak(s);
    } catch (e) {
      console.warn("dashboard load", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const todayWorkout = (() => {
    if (!plan) return null;
    const today = new Date().getDay(); // 0=Sun..6=Sat
    const jsToIdx = today === 0 ? 6 : today - 1;
    const dayName = DAY_NAMES[jsToIdx];
    return plan.workout_plan.days?.find((d) => d.day === dayName) || plan.workout_plan.days?.[jsToIdx];
  })();

  const handleLog = async (workout: boolean, meals: boolean) => {
    if (!profile) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    try {
      await logDaily(profile.id, workout, meals);
      await load();
    } catch (e) {
      console.warn("log daily", e);
    }
  };

  const saveWeight = async () => {
    if (!profile) return;
    const w = Number(newWeight);
    if (!w || w < 20) return;
    await logWeight(profile.id, w);
    setWeightModal(false);
    setNewWeight("");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    load();
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="dashboard-screen">
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.hello}>HELLO,</Text>
            <Text style={styles.name} numberOfLines={1}>{profile?.name || "Athlete"}</Text>
          </View>
          <View style={styles.streakBadge} testID="streak-badge">
            <Ionicons name="flame" size={20} color={colors.brand} />
            <Text style={styles.streakCount}>{streak?.streak_count ?? 0}</Text>
            <Text style={styles.streakLabel}>day{(streak?.streak_count ?? 0) === 1 ? "" : "s"}</Text>
          </View>
        </View>

        {/* Week strip */}
        <View style={styles.weekStrip} testID="week-strip">
          {streak?.week?.map((d) => (
            <View key={d.date} style={styles.weekItem}>
              <View style={[styles.weekDot, d.completed && styles.weekDotActive]}>
                {d.completed && <Ionicons name="checkmark" size={12} color={colors.onBrandPrimary} />}
              </View>
              <Text style={styles.weekDay}>{d.day.slice(0, 1)}</Text>
            </View>
          ))}
        </View>

        {/* Today's workout hero */}
        <View style={styles.heroCard} testID="today-workout-card">
          <Image source={{ uri: HERO_BG }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
          <LinearGradient
            colors={["rgba(18,18,18,0.2)", "rgba(18,18,18,0.9)"]}
            style={StyleSheet.absoluteFillObject}
          />
          <View style={styles.heroContent}>
            <Text style={styles.heroLabel}>TODAY&apos;S WORKOUT</Text>
            {todayWorkout ? (
              <>
                <Text style={styles.heroTitle} numberOfLines={2}>
                  {todayWorkout.is_rest ? "REST DAY" : todayWorkout.focus.toUpperCase()}
                </Text>
                <View style={styles.heroMetrics}>
                  <View>
                    <Text style={styles.metricNum}>{todayWorkout.duration_min}</Text>
                    <Text style={styles.metricLbl}>MIN</Text>
                  </View>
                  <View style={styles.divider} />
                  <View>
                    <Text style={styles.metricNum}>{todayWorkout.exercises?.length || 0}</Text>
                    <Text style={styles.metricLbl}>EXERCISES</Text>
                  </View>
                  <View style={styles.divider} />
                  <View>
                    <Text style={styles.metricNum}>{plan?.diet_plan.target_calories || 0}</Text>
                    <Text style={styles.metricLbl}>KCAL</Text>
                  </View>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.heroTitle}>NO PLAN YET</Text>
                <Text style={styles.heroSub}>Generate one from Profile</Text>
              </>
            )}
          </View>
        </View>

        {/* Quick log */}
        <Text style={styles.sectionTitle}>QUICK LOG</Text>
        <View style={styles.quickRow}>
          <Pressable
            testID="log-workout-btn"
            style={styles.quickBtn}
            onPress={() => handleLog(true, false)}
          >
            <Ionicons name="barbell" size={22} color={colors.brand} />
            <Text style={styles.quickText}>WORKOUT DONE</Text>
          </Pressable>
          <Pressable
            testID="log-meals-btn"
            style={styles.quickBtn}
            onPress={() => handleLog(false, true)}
          >
            <Ionicons name="restaurant" size={22} color={colors.brand} />
            <Text style={styles.quickText}>MEALS LOGGED</Text>
          </Pressable>
        </View>
        <Pressable
          testID="log-weight-btn"
          style={styles.weightBtn}
          onPress={() => setWeightModal(true)}
        >
          <Ionicons name="scale" size={20} color={colors.onSurface} />
          <Text style={styles.weightBtnText}>LOG WEIGHT ({profile?.weight_kg} kg)</Text>
        </Pressable>

        {/* Freeze status */}
        <View style={styles.freezeCard}>
          <Ionicons
            name="snow"
            size={18}
            color={streak?.freeze_available ? colors.brand : colors.onSurfaceSecondary}
          />
          <Text style={styles.freezeText}>
            {streak?.freeze_available
              ? "1 streak freeze available this week"
              : "Freeze already used this week"}
          </Text>
        </View>
      </ScrollView>

      {/* Weight modal */}
      <Modal visible={weightModal} transparent animationType="fade" onRequestClose={() => setWeightModal(false)}>
        <Pressable style={styles.modalBg} onPress={() => setWeightModal(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>LOG WEIGHT</Text>
            <TextInput
              testID="weight-input"
              value={newWeight}
              onChangeText={setNewWeight}
              placeholder="Weight (kg)"
              placeholderTextColor={colors.onSurfaceSecondary}
              keyboardType="numeric"
              style={styles.modalInput}
              autoFocus
            />
            <Pressable testID="weight-save-btn" style={styles.modalBtn} onPress={saveWeight}>
              <Text style={styles.modalBtnText}>SAVE</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  hello: { color: colors.onSurfaceSecondary, fontSize: 11, letterSpacing: 2, fontWeight: "600" },
  name: { color: colors.onSurface, fontSize: 28, fontWeight: "600", marginTop: 4 },
  streakBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  streakCount: { color: colors.onSurface, fontSize: 20, fontWeight: "700" },
  streakLabel: { color: colors.onSurfaceSecondary, fontSize: 11, letterSpacing: 1, fontWeight: "500" },
  weekStrip: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  weekItem: { alignItems: "center", gap: 6 },
  weekDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  weekDotActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  weekDay: { color: colors.onSurfaceSecondary, fontSize: 11, fontWeight: "600" },
  heroCard: {
    marginHorizontal: spacing.lg,
    height: 200,
    borderRadius: radius.lg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
  },
  heroContent: { flex: 1, padding: spacing.lg, justifyContent: "flex-end" },
  heroLabel: { color: colors.brand, fontSize: 11, letterSpacing: 2, fontWeight: "700" },
  heroTitle: { color: colors.onSurface, fontSize: 30, fontWeight: "700", marginTop: 4, letterSpacing: 0.5 },
  heroSub: { color: colors.onSurfaceSecondary, marginTop: 6 },
  heroMetrics: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: spacing.md,
    gap: spacing.lg,
  },
  metricNum: { color: colors.onSurface, fontSize: 22, fontWeight: "700" },
  metricLbl: { color: colors.onSurfaceSecondary, fontSize: 10, letterSpacing: 1.5, fontWeight: "600" },
  divider: { width: 1, height: 24, backgroundColor: colors.borderStrong },
  sectionTitle: {
    color: colors.onSurfaceSecondary,
    fontSize: 11,
    letterSpacing: 2,
    fontWeight: "700",
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  quickRow: { flexDirection: "row", gap: spacing.md, paddingHorizontal: spacing.lg },
  quickBtn: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    borderRadius: radius.md,
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  quickText: { color: colors.onSurface, fontSize: 12, letterSpacing: 1, fontWeight: "600" },
  weightBtn: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  weightBtnText: { color: colors.onSurface, fontSize: 12, letterSpacing: 1, fontWeight: "600" },
  freezeCard: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  freezeText: { color: colors.onSurfaceSecondary, fontSize: 12 },
  modalBg: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.xl,
    width: "100%",
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.lg,
  },
  modalTitle: { color: colors.onSurface, fontSize: 18, letterSpacing: 1.5, fontWeight: "700" },
  modalInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    color: colors.onSurface,
    fontSize: 16,
  },
  modalBtn: {
    backgroundColor: colors.brand,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: "center",
  },
  modalBtnText: { color: colors.onBrandPrimary, fontSize: 13, letterSpacing: 1.5, fontWeight: "700" },
});
