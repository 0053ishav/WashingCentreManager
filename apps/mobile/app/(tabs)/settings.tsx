import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppTheme, type ThemePreference } from '@/theme';

const OPTIONS: { value: ThemePreference; label: string; description: string }[] = [
  { value: 'system', label: 'System', description: 'Follow your device appearance.' },
  { value: 'light', label: 'Light', description: 'Always use the light theme.' },
  { value: 'dark', label: 'Dark', description: 'Always use the dark theme.' },
];

export default function AppearanceScreen() {
  const router = useRouter();
  const { colors, preference, setPreference } = useAppTheme();
  const appWebsiteUrl = process.env.EXPO_PUBLIC_APP_WEBSITE_URL?.trim();
  const hasValidAppWebsiteUrl = Boolean(appWebsiteUrl && /^https?:\/\//i.test(appWebsiteUrl));

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.navigationHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/more')}
          style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.backIcon, { color: colors.text }]}>‹</Text>
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>Appearance</Text>
      </View>
      <Text style={[styles.subtitle, { color: colors.mutedText }]}>
        Choose how Car Wash Manager looks on this device.
      </Text>

      <View style={[styles.options, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {OPTIONS.map((option, index) => {
          const selected = preference === option.value;

          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              key={option.value}
              onPress={() => void setPreference(option.value)}
              style={[
                styles.option,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
              ]}
            >
              <View style={styles.optionCopy}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>{option.label}</Text>
                <Text style={[styles.description, { color: colors.mutedText }]}>{option.description}</Text>
              </View>
              <View style={[styles.radio, { borderColor: selected ? colors.primary : colors.border }]}>
                {selected ? <View style={[styles.radioSelected, { backgroundColor: colors.primary }]} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      {hasValidAppWebsiteUrl ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(appWebsiteUrl!)}
          style={[styles.websiteLink, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.websiteLabel, { color: colors.text }]}>Washing Centre Manager website</Text>
          <Text style={[styles.websiteAction, { color: colors.primary }]}>Visit website ↗</Text>
        </Pressable>
      ) : null}
    </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 12 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 8 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  title: { fontSize: 24, fontWeight: '800' },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17 },
  options: { borderWidth: 1, borderRadius: 12, overflow: 'hidden', marginTop: 8 },
  option: { minHeight: 76, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  optionCopy: { flex: 1, gap: 4 },
  optionTitle: { fontSize: 15, fontWeight: '700' },
  description: { fontSize: 13, lineHeight: 18 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { width: 10, height: 10, borderRadius: 5 },
  websiteLink: { minHeight: 52, borderWidth: 1, borderRadius: 12, marginTop: 'auto', paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  websiteLabel: { fontSize: 13, fontWeight: '700' },
  websiteAction: { fontSize: 12, fontWeight: '800' },
});
