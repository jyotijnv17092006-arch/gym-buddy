import { useEffect } from "react";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { colors } from "@/src/theme";
import { getProfile } from "@/src/api";

export default function Index() {
  const router = useRouter();

  useEffect(() => {
    (async () => {
      try {
        const userId = await AsyncStorage.getItem("user_id");
        if (!userId) {
          router.replace("/onboarding");
          return;
        }
        // Validate existence
        try {
          await getProfile(userId);
          router.replace("/(tabs)");
        } catch {
          await AsyncStorage.removeItem("user_id");
          router.replace("/onboarding");
        }
      } catch {
        router.replace("/onboarding");
      }
    })();
  }, []);

  return (
    <View style={styles.container} testID="bootstrap-screen">
      <ActivityIndicator size="large" color={colors.brand} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
});
