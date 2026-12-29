import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { AppAlert, type AppAlertConfig } from '@/components/AppAlert';

export default function WorkspaceDetailsScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const { activeMembership, refresh } = useWorkspace();
  const { colors } = useAppTheme();
  const [name, setName] = useState(activeMembership?.workspace.name ?? '');
  const [websiteDomain, setWebsiteDomain] = useState(activeMembership?.workspace.website_url?.replace(/^https?:\/\//i, '') ?? '');
  const [alert, setAlert] = useState<AppAlertConfig | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const isOwner = activeMembership?.role === 'owner';
  const workspace = activeMembership?.workspace;

  useEffect(() => {
    setName(workspace?.name ?? '');
    setWebsiteDomain(workspace?.website_url?.replace(/^https?:\/\//i, '') ?? '');
  }, [workspace?.id, workspace?.name, workspace?.website_url]);

  const onRefresh = async () => {
    setRefreshing(true);
    try { await refresh(); } finally { setRefreshing(false); }
  };

  const save = async () => {
    const nextName = name.trim();
    const domainInput = websiteDomain.trim().toLowerCase()
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '');
    const validDomain = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domainInput);

    if (!workspace || !isOwner || isSaving) return;
    if (!nextName || nextName.length > 120) {
      setAlert({ title: 'Check workspace name', message: 'Enter a name between 1 and 120 characters.', variant: 'warning' });
      return;
    }
    if (domainInput && !validDomain) {
      setAlert({ title: 'Check website domain', message: 'Enter a valid domain such as yourbusiness.com. Do not include a page path or spaces.', variant: 'warning' });
      return;
    }

    const nextWebsiteUrl = domainInput ? `https://${domainInput}` : null;
    if (nextName === workspace.name && nextWebsiteUrl === workspace.website_url) return;

    setIsSaving(true);
    const { data, error } = await supabase
      .from('workspaces')
      .update({ name: nextName, website_url: nextWebsiteUrl, updated_at: new Date().toISOString() })
      .eq('id', workspace.id)
      .select('id')
      .maybeSingle();
    setIsSaving(false);

    if (error || !data) {
      setAlert({ title: 'Could not save changes', message: error?.message ?? 'You do not have permission to edit this workspace.', variant: 'error' });
      return;
    }

    await refresh();
    setAlert({ title: 'Workspace updated', message: 'Your workspace details and website have been saved.', variant: 'success' });
  };

  if (!workspace) {
    return (
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Workspace unavailable</Text>
          <Text style={{ color: colors.mutedText }}>No active workspace is selected.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}>
        <View style={styles.navigationHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')}
            style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.backIcon, { color: colors.text }]}>‹</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>{"Workspace"}</Text>
        </View>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>Business details and workspace access.</Text>

        <View style={[styles.identity, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.icon, { backgroundColor: colors.background }]}>
            <Text style={{ fontSize: 26 }}>🏢</Text>
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[styles.workspaceName, { color: colors.text }]}>{workspace.name}</Text>
            <Text style={[styles.meta, { color: colors.mutedText }]}>{activeMembership.role.toUpperCase()} · {workspace.business_currency}</Text>
          </View>
        </View>

        {isOwner ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/team-members')}
            style={[styles.teamCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={[styles.teamIcon, { backgroundColor: colors.background }]}>
              <Text style={{ fontSize: 20 }}>👥</Text>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.teamTitle, { color: colors.text }]}>Team Members</Text>
              <Text style={[styles.hint, { color: colors.mutedText }]}>Invite managers and viewers, or manage workspace access.</Text>
            </View>
            <Text style={{ color: colors.mutedText, fontSize: 24 }}>›</Text>
          </Pressable>
        ) : null}

        <Text style={[styles.label, { color: colors.text }]}>WORKSPACE NAME</Text>
        <TextInput
          accessibilityLabel="Workspace name"
          autoCapitalize="words"
          editable={isOwner}
          maxLength={120}
          onChangeText={setName}
          value={name}
          placeholder="Business name"
          placeholderTextColor={colors.mutedText}
          style={[styles.input, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border, opacity: isOwner ? 1 : 0.65 }]}
        />
        {!isOwner ? <Text style={[styles.hint, { color: colors.mutedText }]}>Only a workspace owner can change these details.</Text> : null}

        <Text style={[styles.label, { color: colors.text }]}>BUSINESS WEBSITE (OPTIONAL)</Text>
        <View style={[styles.websiteInputRow, { backgroundColor: colors.surface, borderColor: colors.border, opacity: isOwner ? 1 : 0.65 }]}>
          <Text style={[styles.websitePrefix, { color: colors.mutedText }]}>https://</Text>
          <TextInput
            accessibilityLabel="Business website domain"
            autoCapitalize="none"
            autoCorrect={false}
            editable={isOwner}
            keyboardType="url"
            maxLength={253}
            onChangeText={(value) => setWebsiteDomain(value.trim().replace(/^https?:\/\//i, ''))}
            value={websiteDomain}
            placeholder="yourbusiness.com"
            placeholderTextColor={colors.mutedText}
            style={[styles.websiteInput, { color: colors.text }]}
          />
        </View>
        <Text style={[styles.hint, { color: colors.mutedText }]}>
          Enter your domain only. We add https:// automatically. Leave it blank to remove the website from reminder messages.
        </Text>

        <View style={[styles.infoCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.mutedText }]}>Your role</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>{activeMembership.role}</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.mutedText }]}>Business currency</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>{workspace.business_currency}</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: colors.mutedText }]}>Workspace access</Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>Private to members</Text>
          </View>
        </View>

        {isOwner ? (
          <Pressable accessibilityRole="button" disabled={isSaving} onPress={() => void save()} style={[styles.save, { backgroundColor: colors.primary, opacity: isSaving ? 0.65 : 1 }]}>
            {isSaving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '900' }}>Save changes</Text>}
          </Pressable>
        ) : null}
      </ScrollView>
      <AppAlert alert={alert} onDismiss={() => setAlert(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 12, paddingBottom: 36 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  headerTitle: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17 },
  identity: { minHeight: 82, borderWidth: 1, borderRadius: 12, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 8 },
  icon: { width: 48, height: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  workspaceName: { fontSize: 16, fontWeight: '900' },
  meta: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  label: { fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  input: { minHeight: 50, borderWidth: 1, borderRadius: 11, paddingHorizontal: 13, fontSize: 15 },
  websiteInputRow: { minHeight: 50, borderWidth: 1, borderRadius: 11, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 2 },
  websitePrefix: { fontSize: 14, fontWeight: '700' },
  websiteInput: { flex: 1, minHeight: 48, paddingVertical: 0, fontSize: 14 },
  hint: { fontSize: 12, lineHeight: 17 },
  teamCard: { minHeight: 76, borderWidth: 1, borderRadius: 11, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12 },
  teamIcon: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  teamTitle: { fontSize: 14, fontWeight: '900' },
  infoCard: { borderWidth: 1, borderRadius: 11, overflow: 'hidden', marginTop: 8 },
  infoRow: { minHeight: 48, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  infoLabel: { fontSize: 12 },
  infoValue: { fontSize: 13, fontWeight: '700', textTransform: 'capitalize' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 14 },
  save: { minHeight: 50, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
});
