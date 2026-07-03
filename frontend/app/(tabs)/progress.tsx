import { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Dimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Svg, { Polyline, Line, Circle, Text as SvgText } from "react-native-svg";
import { colors, spacing, radius } from "@/src/theme";
import { getProfile, weightHistory, logHistory } from "@/src/api";

type WeightEntry = { date: string; weight_kg: number };

const CHART_W = Dimensions.get("window").width - 32;
const CHART_H = 200;
const PAD_L = 40;
const PAD_R = 12;
const PAD_T = 20;
const PAD_B = 30;

export default function Progress() {
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const userId = await AsyncStorage.getItem("user_id");
    if (!userId) return;
    try {
      const [w, p, h] = await Promise.all([
        weightHistory(userId),
        getProfile(userId),
        logHistory(userId, 30),
      ]);
      setWeights(w);
      setProfile(p);
      setLogs(h);
    } catch (e) {
      console.warn("progress load", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  // Build chart points
  const chartPoints = (() => {
    if (weights.length < 1) return { points: "", circles: [], minY: 0, maxY: 0 };
    const values = weights.map((w) => w.weight_kg);
    const minY = Math.min(...values) - 1;
    const maxY = Math.max(...values) + 1;
    const rangeY = maxY - minY || 1;
    const innerW = CHART_W - PAD_L - PAD_R;
    const innerH = CHART_H - PAD_T - PAD_B;
    const step = weights.length > 1 ? innerW / (weights.length - 1) : 0;
    const circles = weights.map((w, i) => {
      const x = PAD_L + i * step;
      const y = PAD_T + innerH - ((w.weight_kg - minY) / rangeY) * innerH;
      return { x, y, v: w.weight_kg };
    });
    return {
      points: circles.map((c) => `${c.x},${c.y}`).join(" "),
      circles,
      minY,
      maxY,
    };
  })();

  const bmi = profile ? (profile.weight_kg / Math.pow(profile.height_cm / 100, 2)).toFixed(1) : "-";
  const workoutsCompleted = logs.filter((l) => l.workout_done).length;
  const mealsCompleted = logs.filter((l) => l.meals_logged).length;

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="progress-screen">
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>PROGRESS</Text>
          <Text style={styles.subtitle}>Weight Trend</Text>
        </View>

        {/* Chart */}
        <View style={styles.chartWrap} testID="weight-chart">
          {weights.length === 0 ? (
            <View style={styles.chartEmpty}>
              <Text style={styles.emptyText}>No weight logged yet</Text>
              <Text style={styles.emptySub}>Log weight from Home tab</Text>
            </View>
          ) : (
            <Svg width={CHART_W} height={CHART_H}>
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                <Line
                  key={t}
                  x1={PAD_L}
                  x2={CHART_W - PAD_R}
                  y1={PAD_T + t * (CHART_H - PAD_T - PAD_B)}
                  y2={PAD_T + t * (CHART_H - PAD_T - PAD_B)}
                  stroke={colors.border}
                  strokeWidth={1}
                />
              ))}
              {/* Y labels */}
              <SvgText x={4} y={PAD_T + 4} fill={colors.onSurfaceSecondary} fontSize={10}>
                {chartPoints.maxY.toFixed(1)}
              </SvgText>
              <SvgText x={4} y={CHART_H - PAD_B + 4} fill={colors.onSurfaceSecondary} fontSize={10}>
                {chartPoints.minY.toFixed(1)}
              </SvgText>
              {/* Line */}
              {weights.length > 1 && (
                <Polyline
                  points={chartPoints.points}
                  fill="none"
                  stroke={colors.brand}
                  strokeWidth={2.5}
                />
              )}
              {/* Dots */}
              {chartPoints.circles.map((c, i) => (
                <Circle key={i} cx={c.x} cy={c.y} r={4} fill={colors.brand} />
              ))}
            </Svg>
          )}
        </View>

        {/* Stat squares */}
        <View style={styles.statGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{profile?.weight_kg ?? "-"}</Text>
            <Text style={styles.statLbl}>CURRENT (KG)</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{bmi}</Text>
            <Text style={styles.statLbl}>BMI</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{workoutsCompleted}</Text>
            <Text style={styles.statLbl}>WORKOUTS · 30D</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statNum}>{mealsCompleted}</Text>
            <Text style={styles.statLbl}>MEALS · 30D</Text>
          </View>
        </View>

        {/* History */}
        <Text style={styles.sectionTitle}>RECENT ACTIVITY</Text>
        <View style={styles.historyList}>
          {logs.length === 0 ? (
            <Text style={styles.emptyText}>No activity yet</Text>
          ) : (
            logs.slice(0, 15).map((l, i) => (
              <View key={i} style={styles.historyRow}>
                <View style={styles.historyDot} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyDate}>{l.date}</Text>
                  <Text style={styles.historyMeta}>
                    {l.workout_done ? "Workout ✓ " : ""}{l.meals_logged ? "Meals ✓" : ""}
                    {!l.workout_done && !l.meals_logged ? "No log" : ""}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.md },
  title: { color: colors.brand, fontSize: 11, letterSpacing: 2, fontWeight: "700" },
  subtitle: { color: colors.onSurface, fontSize: 26, fontWeight: "600", marginTop: 4 },
  chartWrap: {
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  chartEmpty: { height: 200, alignItems: "center", justifyContent: "center" },
  emptyText: { color: colors.onSurface, fontSize: 14, fontWeight: "500" },
  emptySub: { color: colors.onSurfaceSecondary, fontSize: 12, marginTop: 4 },
  statGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: spacing.lg,
    gap: spacing.md,
  },
  statBox: {
    flexBasis: "47%",
    flexGrow: 1,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.lg,
  },
  statNum: { color: colors.onSurface, fontSize: 26, fontWeight: "700" },
  statLbl: { color: colors.onSurfaceSecondary, fontSize: 10, letterSpacing: 1, fontWeight: "600", marginTop: 4 },
  sectionTitle: {
    color: colors.onSurfaceSecondary,
    fontSize: 11,
    letterSpacing: 2,
    fontWeight: "700",
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  historyList: { paddingHorizontal: spacing.lg, gap: spacing.md },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.md,
  },
  historyDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  historyDate: { color: colors.onSurface, fontSize: 14, fontWeight: "500" },
  historyMeta: { color: colors.onSurfaceSecondary, fontSize: 12, marginTop: 2 },
});
