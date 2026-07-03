import { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing, radius } from "@/src/theme";
import { getPlan, Plan } from "@/src/api";

const TABS: ("workout" | "diet")[] = ["workout", "diet"];

export default function PlanScreen() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"workout" | "diet">("workout");
  const [expanded, setExpanded] = useState<number | null>(0);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const userId = await AsyncStorage.getItem("user_id");
    if (!userId) return;
    try {
      const pl = await getPlan(userId);
      setPlan(pl);
    } catch {
      setPlan(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  if (!plan) {
    return (
      <SafeAreaView style={styles.root} edges={["top"]}>
        <View style={styles.center}>
          <Ionicons name="fitness" size={48} color={colors.onSurfaceSecondary} />
          <Text style={styles.emptyText}>No plan generated yet</Text>
          <Text style={styles.emptySub}>Go to Profile → Regenerate Plan</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="plan-screen">
      <View style={styles.header}>
        <Text style={styles.title}>YOUR PLAN</Text>
        <Text style={styles.subtitle} numberOfLines={2}>{plan.workout_plan.summary}</Text>
      </View>

      {/* Metrics row */}
      <View style={styles.metricsRow}>
        <View style={styles.metricBox}>
          <Text style={styles.metricNum}>{plan.metrics.target_calories}</Text>
          <Text style={styles.metricLbl}>KCAL / DAY</Text>
        </View>
        <View style={styles.metricBox}>
          <Text style={styles.metricNum}>{plan.diet_plan.macros.protein_g}g</Text>
          <Text style={styles.metricLbl}>PROTEIN</Text>
        </View>
        <View style={styles.metricBox}>
          <Text style={styles.metricNum}>{plan.metrics.bmi}</Text>
          <Text style={styles.metricLbl}>BMI</Text>
        </View>
      </View>

      {/* Segmented control */}
      <View style={styles.seg}>
        {TABS.map((t) => (
          <Pressable
            key={t}
            testID={`tab-${t}`}
            onPress={() => setTab(t)}
            style={[styles.segBtn, tab === t && styles.segBtnActive]}
          >
            <Text style={[styles.segText, tab === t && styles.segTextActive]}>
              {t === "workout" ? "WORKOUT" : "DIET"}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.brand} />}
      >
        {tab === "workout" && (
          <View style={{ gap: spacing.md }}>
            {plan.workout_plan.days?.map((d, idx) => (
              <Pressable
                key={idx}
                onPress={() => setExpanded(expanded === idx ? null : idx)}
                style={styles.dayCard}
              >
                <View style={styles.dayHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dayName}>{d.day.toUpperCase()}</Text>
                    <Text style={[styles.dayFocus, d.is_rest && { color: colors.onSurfaceSecondary }]}>
                      {d.is_rest ? "REST DAY" : d.focus}
                    </Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.dayMin}>{d.duration_min}m</Text>
                    <Ionicons
                      name={expanded === idx ? "chevron-up" : "chevron-down"}
                      size={16}
                      color={colors.onSurfaceSecondary}
                    />
                  </View>
                </View>
                {expanded === idx && !d.is_rest && (
                  <View style={styles.exList}>
                    {d.exercises?.map((ex, i) => (
                      <View key={i} style={styles.exRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.exName}>{ex.name}</Text>
                          <Text style={styles.exRest}>Rest {ex.rest_sec}s</Text>
                        </View>
                        <View style={styles.exMeta}>
                          <Text style={styles.exSets}>{ex.sets} × {ex.reps}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </Pressable>
            ))}
          </View>
        )}

        {tab === "diet" && (
          <View style={{ gap: spacing.md }}>
            <View style={styles.macroCard}>
              <Text style={styles.macroTitle}>DAILY TARGETS</Text>
              <View style={styles.macroRow}>
                <View style={styles.macroItem}>
                  <Text style={styles.macroNum}>{plan.diet_plan.target_calories}</Text>
                  <Text style={styles.macroLbl}>KCAL</Text>
                </View>
                <View style={styles.macroItem}>
                  <Text style={styles.macroNum}>{plan.diet_plan.macros.protein_g}g</Text>
                  <Text style={styles.macroLbl}>PROTEIN</Text>
                </View>
                <View style={styles.macroItem}>
                  <Text style={styles.macroNum}>{plan.diet_plan.macros.carbs_g}g</Text>
                  <Text style={styles.macroLbl}>CARBS</Text>
                </View>
                <View style={styles.macroItem}>
                  <Text style={styles.macroNum}>{plan.diet_plan.macros.fat_g}g</Text>
                  <Text style={styles.macroLbl}>FAT</Text>
                </View>
              </View>
            </View>
            {plan.diet_plan.meals?.map((m, i) => (
              <View key={i} style={styles.mealCard}>
                <View style={styles.mealHead}>
                  <Text style={styles.mealName}>{m.name.toUpperCase()}</Text>
                  <Text style={styles.mealCal}>{m.calories} kcal</Text>
                </View>
                {m.items?.map((it, j) => (
                  <Text key={j} style={styles.mealItem}>• {it}</Text>
                ))}
                <View style={styles.mealMacros}>
                  <Text style={styles.mealMacro}>P {m.protein_g}g</Text>
                  <Text style={styles.mealMacro}>C {m.carbs_g}g</Text>
                  <Text style={styles.mealMacro}>F {m.fat_g}g</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.xl },
  emptyText: { color: colors.onSurface, fontSize: 16, fontWeight: "600" },
  emptySub: { color: colors.onSurfaceSecondary, fontSize: 13 },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md },
  title: { color: colors.brand, fontSize: 11, letterSpacing: 2, fontWeight: "700" },
  subtitle: { color: colors.onSurface, fontSize: 22, fontWeight: "600", marginTop: 4 },
  metricsRow: {
    flexDirection: "row",
    marginHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    marginBottom: spacing.md,
  },
  metricBox: { flex: 1, padding: spacing.md, alignItems: "center", borderRightWidth: 1, borderRightColor: colors.border },
  metricNum: { color: colors.onSurface, fontSize: 20, fontWeight: "700" },
  metricLbl: { color: colors.onSurfaceSecondary, fontSize: 10, letterSpacing: 1, fontWeight: "600", marginTop: 4 },
  seg: {
    flexDirection: "row",
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: radius.pill, alignItems: "center" },
  segBtnActive: { backgroundColor: colors.brand },
  segText: { color: colors.onSurfaceSecondary, fontSize: 12, letterSpacing: 1.5, fontWeight: "600" },
  segTextActive: { color: colors.onBrandPrimary, fontWeight: "700" },
  dayCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  dayHeader: { flexDirection: "row", padding: spacing.lg, alignItems: "center" },
  dayName: { color: colors.onSurfaceSecondary, fontSize: 11, letterSpacing: 1.5, fontWeight: "600" },
  dayFocus: { color: colors.onSurface, fontSize: 17, fontWeight: "600", marginTop: 2 },
  dayMin: { color: colors.brand, fontSize: 13, fontWeight: "600", marginBottom: 4 },
  exList: { borderTopWidth: 1, borderTopColor: colors.border, padding: spacing.lg, gap: spacing.md },
  exRow: { flexDirection: "row", alignItems: "center" },
  exName: { color: colors.onSurface, fontSize: 15, fontWeight: "500" },
  exRest: { color: colors.onSurfaceSecondary, fontSize: 11, marginTop: 2 },
  exMeta: { paddingLeft: spacing.md },
  exSets: { color: colors.brand, fontSize: 14, fontWeight: "700" },
  macroCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  macroTitle: { color: colors.brand, fontSize: 11, letterSpacing: 2, fontWeight: "700", marginBottom: spacing.md },
  macroRow: { flexDirection: "row", justifyContent: "space-between" },
  macroItem: { alignItems: "center" },
  macroNum: { color: colors.onSurface, fontSize: 20, fontWeight: "700" },
  macroLbl: { color: colors.onSurfaceSecondary, fontSize: 10, letterSpacing: 1, fontWeight: "600", marginTop: 2 },
  mealCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  mealHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  mealName: { color: colors.onSurface, fontSize: 14, letterSpacing: 1.5, fontWeight: "700" },
  mealCal: { color: colors.brand, fontSize: 14, fontWeight: "700" },
  mealItem: { color: colors.onSurfaceSecondary, fontSize: 13 },
  mealMacros: { flexDirection: "row", gap: spacing.md, marginTop: spacing.xs },
  mealMacro: { color: colors.onSurfaceSecondary, fontSize: 11, letterSpacing: 1, fontWeight: "600" },
});
