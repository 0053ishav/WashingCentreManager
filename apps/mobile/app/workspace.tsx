import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

export default function WorkspaceScreen() {
  const router = useRouter();
  const { memberships, activeMembership, setActiveWorkspaceId, refresh } = useWorkspace();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  };
  const { colors } = useAppTheme();

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.container} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}>
      <View style={styles.navigationHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/more')}
          style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.backIcon, { color: colors.text }]}>‹</Text>
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>Your workspaces</Text>
      </View>
      <Text style={[styles.subtitle, { color: colors.mutedText }]}>
        Switch between the workspaces you belong to.
      </Text>

      {memberships.map((membership) => {
        const isActive = membership.workspace_id === activeMembership?.workspace_id;

        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            key={membership.id}
            onPress={() => setActiveWorkspaceId(membership.workspace_id)}
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: isActive ? colors.primary : colors.border,
              },
            ]}
          >
            <View style={styles.cardContent}>
              <Text style={[styles.workspaceName, { color: colors.text }]}>
                {membership.workspace.name}
              </Text>
              <Text style={[styles.meta, { color: colors.mutedText }]}>
                {membership.role} · {membership.workspace.business_currency}
              </Text>
            </View>
            {isActive ? <Text style={[styles.activeLabel, { color: colors.primary }]}>ACTIVE</Text> : null}
          </Pressable>
        );
      })}
    </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 12 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17, marginBottom: 4 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  cardContent: { flex: 1, gap: 5 },
  workspaceName: { fontSize: 13, fontWeight: '700' },
  meta: { fontSize: 11, textTransform: 'capitalize' },
  activeLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
});
