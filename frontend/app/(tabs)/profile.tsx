import { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing, radius } from "@/src/theme";
import { getProfile, generatePlan, Profile } from "@/src/api";

const GOAL_LABEL: Record<string, string> = {
  weight_loss: "Weight Loss",
  muscle_gain: "Muscle Gain",
  maintenance: "Maintenance",
};

const ACTIVITY_LABEL: Record<string, string> = {
  sedentary: "Sedentary",
  light: "Light",
  moderate: "Moderate",
  active: "Active",
  very_active: "Very Active",
};

export default function ProfileScreen() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const userId = await AsyncStorage.getItem("user_id");
    if (!userId) return;
    try {
      const p = await getProfile(userId);
      setProfile(p);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const regen = async () => {
    if (!profile) return;
    setRegenerating(true);
    setMessage("Regenerating your plan…");
    try {
      await generatePlan(profile.id);
      setMessage("Plan updated!");
      setTimeout(() => setMessage(""), 1800);
    } catch {
      setMessage("Failed. Try again.");
      setTimeout(() => setMessage(""), 1800);
    } finally {
      setRegenerating(false);
    }
  };

  const resetAccount = async () => {
    await AsyncStorage.removeItem("user_id");
    router.replace("/onboarding");
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  if (!profile) return null;

  return (
    <SafeAreaView style={styles.root} edges={["top"]} testID="profile-screen">
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>PROFILE</Text>
          <Text style={styles.name}>{profile.name}</Text>
        </View>

        <View style={styles.card}>
          <Row label="AGE" value={String(profile.age)} />
          <Divider />
          <Row label="GENDER" value={profile.gender.toUpperCase()} />
          <Divider />
          <Row label="HEIGHT" value={`${profile.height_cm} cm`} />
          <Divider />
          <Row label="WEIGHT" value={`${profile.weight_kg} kg`} />
        </View>

        <View style={styles.card}>
          <Row label="GOAL" value={GOAL_LABEL[profile.goal] || profile.goal} />
          <Divider />
          <Row label="ACTIVITY" value={ACTIVITY_LABEL[profile.activity_level] || profile.activity_level} />
          <Divider />
          <Row label="DIET" value={profile.diet_pref.toUpperCase()} />
        </View>

        <Pressable
          testID="regen-plan-btn"
          onPress={regen}
          disabled={regenerating}
          style={[styles.primaryBtn, regenerating && { opacity: 0.6 }]}
        >
          {regenerating ? (
            <ActivityIndicator color={colors.onBrandPrimary} />
          ) : (
            <>
              <Ionicons name="refresh" size={18} color={colors.onBrandPrimary} />
              <Text style={styles.primaryBtnText}>REGENERATE PLAN</Text>
            </>
          )}
        </Pressable>

        {!!message && <Text style={styles.msg}>{message}</Text>}

        <Pressable
          testID="reset-btn"
          onPress={() => setConfirmReset(true)}
          style={styles.dangerBtn}
        >
          <Text style={styles.dangerText}>RESET & START OVER</Text>
        </Pressable>
      </ScrollView>

      <Modal transparent visible={confirmReset} animationType="fade" onRequestClose={() => setConfirmReset(false)}>
        <Pressable style={styles.modalBg} onPress={() => setConfirmReset(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>RESET ACCOUNT?</Text>
            <Text style={styles.modalSub}>This will clear your local profile.</Text>
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <Pressable
                onPress={() => setConfirmReset(false)}
                style={[styles.modalBtn, { flex: 1, backgroundColor: colors.surfaceTertiary }]}
              >
                <Text style={[styles.modalBtnText, { color: colors.onSurface }]}>CANCEL</Text>
              </Pressable>
              <Pressable
                testID="confirm-reset-btn"
                onPress={resetAccount}
                style={[styles.modalBtn, { flex: 1, backgroundColor: colors.error }]}
              >
                <Text style={styles.modalBtnText}>RESET</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={styles.rowValue}>{value}</Text>
  </View>
);

const Divider = () => <View style={styles.divider} />;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  center: { flex: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg },
  title: { color: colors.brand, fontSize: 11, letterSpacing: 2, fontWeight: "700" },
  name: { color: colors.onSurface, fontSize: 30, fontWeight: "600", marginTop: 4 },
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
  },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: spacing.md },
  rowLabel: { color: colors.onSurfaceSecondary, fontSize: 11, letterSpacing: 1.5, fontWeight: "600" },
  rowValue: { color: colors.onSurface, fontSize: 15, fontWeight: "500" },
  divider: { height: 1, backgroundColor: colors.border },
  primaryBtn: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.brand,
    paddingVertical: 15,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  primaryBtnText: { color: colors.onBrandPrimary, fontSize: 13, letterSpacing: 1.5, fontWeight: "700" },
  msg: { color: colors.brand, textAlign: "center", marginTop: spacing.md, fontSize: 13 },
  dangerBtn: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    borderWidth: 1,
    borderColor: colors.error,
    paddingVertical: 14,
    borderRadius: radius.pill,
    alignItems: "center",
  },
  dangerText: { color: colors.error, fontSize: 12, letterSpacing: 1.5, fontWeight: "700" },
  modalBg: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", alignItems: "center", justifyContent: "center", padding: spacing.lg },
  modalCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.xl,
    width: "100%",
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  modalTitle: { color: colors.onSurface, fontSize: 18, letterSpacing: 1.5, fontWeight: "700" },
  modalSub: { color: colors.onSurfaceSecondary, fontSize: 13, marginBottom: spacing.sm },
  modalBtn: { paddingVertical: 14, borderRadius: radius.pill, alignItems: "center" },
  modalBtnText: { color: colors.onSurface, fontSize: 12, letterSpacing: 1.5, fontWeight: "700" },
});
