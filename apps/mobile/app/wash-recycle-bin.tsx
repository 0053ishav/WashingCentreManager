import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useState } from 'react';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { AppAlert, type AppAlertConfig } from '@/components/AppAlert';

type DeletedWash = {
  id: string;
  wash_number: number;
  service_name: string;
  price: number | string;
  status: string;
  created_at: string;
  deleted_at: string;
  vehicle_id: string;
  customer_id: string | null;
  vehicle_category: string | null;
  registration_number?: string | null;
  make_model?: string | null;
  customer_name?: string | null;
};

export default function WashRecycleBinScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const [appAlert, setAppAlert] = useState<AppAlertConfig | null>(null);
  const insets = useSafeAreaInsets();
  const workspaceId = activeMembership?.workspace_id;
  const canManage = activeMembership?.role === 'owner' || activeMembership?.role === 'manager';

  const query = useQuery({
    queryKey: ['wash-recycle-bin', workspaceId],
    enabled: Boolean(workspaceId && canManage),
    queryFn: async () => {
      const { data, error } = await supabase.from('wash_records')
        .select('id, wash_number, service_name, price, status, created_at, deleted_at, vehicle_id, customer_id, vehicle_category')
        .eq('workspace_id', workspaceId!)
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      const washes = (data ?? []) as DeletedWash[];
      const vehicleIds = [...new Set(washes.map(w => w.vehicle_id).filter(Boolean))];
      const customerIds = [...new Set(washes.map(w => w.customer_id).filter((id): id is string => Boolean(id)))];
      const [vehiclesResult, customersResult] = await Promise.all([
        vehicleIds.length
          ? supabase.from('vehicles').select('id, registration_number, make_model, customer_id').eq('workspace_id', workspaceId!).in('id', vehicleIds)
          : Promise.resolve({ data: [], error: null }),
        customerIds.length
          ? supabase.from('customers').select('id, name').eq('workspace_id', workspaceId!).in('id', customerIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (vehiclesResult.error) throw vehiclesResult.error;
      if (customersResult.error) throw customersResult.error;
      const vehicles = new Map((vehiclesResult.data ?? []).map(v => [v.id, v]));
      const customers = new Map((customersResult.data ?? []).map(c => [c.id, c]));
      return washes.map(w => {
        const vehicle = vehicles.get(w.vehicle_id);
        const customerId = w.customer_id ?? vehicle?.customer_id ?? null;
        return {
          ...w,
          registration_number: vehicle?.registration_number ?? null,
          make_model: vehicle?.make_model ?? null,
          customer_name: customerId ? customers.get(customerId)?.name ?? null : null,
        };
      });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: async (wash: DeletedWash) => {
      if (!workspaceId) throw new Error('No active workspace.');
      const { error } = await supabase.from('wash_records')
        .update({ deleted_at: null })
        .eq('id', wash.id)
        .eq('workspace_id', workspaceId)
        .not('deleted_at', 'is', null);
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['wash-recycle-bin', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['wash-history', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['home-dashboard', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['financial-data', workspaceId] }),
      ]);
    },
    onError: error => setAppAlert({ title: 'Could not restore wash', message: error instanceof Error ? error.message : 'Please try again.', variant: 'error' }),
  });

  if (!canManage) {
    return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Text style={{ color: colors.text, fontWeight: '700' }}>You don't have permission to access the Recycle Bin.</Text>
      <Pressable onPress={() => router.back()} style={{ marginTop: 14 }}><Text style={{ color: colors.primary, fontWeight: '800' }}>Go back</Text></Pressable>
    </SafeAreaView>;
  }

  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView
      contentContainerStyle={[styles.container, { paddingBottom: Math.max(insets.bottom, 24) + 16 }]}
      refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isPending} onRefresh={() => void query.refetch()} tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.surface} />}
    >
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to wash history" onPress={() => router.back()} style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.backIcon, { color: colors.text }]}>‹</Text>
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.title, { color: colors.text }]}>Recycle Bin</Text>
          <Text style={[styles.subtitle, { color: colors.mutedText }]}>Deleted washes can be restored from here.</Text>
        </View>
        <SymbolView name={{ ios: 'trash.fill', android: 'delete', web: 'delete' }} size={21} tintColor={colors.mutedText} />
      </View>

      {query.isPending ? <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} /> : null}
      {query.error ? <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={{ color: colors.danger, fontWeight: '700' }}>Couldn't load deleted washes.</Text><Pressable onPress={() => void query.refetch()}><Text style={{ color: colors.primary, fontWeight: '800' }}>Try again</Text></Pressable></View> : null}
      {!query.isPending && !query.error && !query.data?.length ? (
        <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <SymbolView name={{ ios: 'trash.fill', android: 'delete', web: 'delete' }} size={30} tintColor={colors.mutedText} />
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Recycle Bin is empty</Text>
          <Text style={[styles.subtitle, { color: colors.mutedText }]}>Washes you delete from history will appear here.</Text>
        </View>
      ) : null}
      {query.data?.map(wash => (
        <View key={wash.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/wash/[id]', params: { id: wash.id } })} style={{ flex: 1, gap: 5 }}>
            <View style={styles.cardTop}>
              <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '900' }}>W-{String(wash.wash_number).padStart(4, '0')}</Text>
              <Text style={{ color: colors.mutedText, fontSize: 10 }}>Deleted {new Date(wash.deleted_at).toLocaleDateString('en-IN')}</Text>
            </View>
            <Text style={[styles.vehicle, { color: colors.text }]}>{wash.registration_number || wash.make_model || (wash.vehicle_category ?? 'Vehicle').replaceAll('_', ' ').toUpperCase()}</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>{wash.customer_name || 'Customer not linked'} · {wash.service_name}</Text>
            <View style={styles.cardBottom}>
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>₹{Number(wash.price).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</Text>
              <Text style={{ color: colors.mutedText, fontSize: 10 }}>{wash.status.replace('_', ' ')}</Text>
            </View>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Restore wash W-${String(wash.wash_number).padStart(4, '0')}`} disabled={restoreMutation.isPending} onPress={() => setAppAlert({
              title: 'Restore wash?',
              message: `W-${String(wash.wash_number).padStart(4, '0')} will return to active wash history.`,
              buttons: [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Restore', onPress: () => restoreMutation.mutate(wash) },
              ],
            })} style={[styles.restoreButton, { backgroundColor: colors.primary, opacity: restoreMutation.isPending ? 0.6 : 1 }]}>
            <SymbolView name={{ ios: 'arrow.uturn.backward', android: 'restore', web: 'undo' }} size={15} tintColor={colors.onPrimary} />
            <Text style={{ color: colors.onPrimary, fontSize: 11, fontWeight: '800' }}>Restore</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
    <AppAlert alert={appAlert} onDismiss={() => setAppAlert(null)} />
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 5 },
  backButton: { width: 40, height: 40, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  title: { fontSize: 23, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 16 },
  empty: { marginTop: 12, borderWidth: 1, borderStyle: 'dashed', borderRadius: 13, padding: 20, alignItems: 'center', gap: 9 },
  emptyTitle: { fontSize: 15, fontWeight: '800' },
  card: { borderWidth: 1, borderRadius: 12, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  vehicle: { fontSize: 15, fontWeight: '900' },
  cardBottom: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  restoreButton: { minHeight: 36, borderRadius: 9, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
});
