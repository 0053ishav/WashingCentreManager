import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { defaultVehicleIcon, getIconEmoji } from '@/constants/icons';
import CompleteWashModal, { type CompletionPaymentMethod } from '@/components/CompleteWashModal';
type Wash = { id: string; wash_number: number; service_name: string; price: number; status: string; created_at: string; vehicle_category: string | null; vehicle_id: string | null; customer_id: string | null; registration_number?: string | null; make_model?: string | null; customer_name?: string | null; vehicle_number?: number | null; customer_number?: number | null; paid_total?: number; };
export default function WashesScreen() {
  const router = useRouter(); const supabase = useSupabase(); const queryClient = useQueryClient(); const { activeMembership } = useWorkspace(); const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id; const canManage = activeMembership?.role !== 'viewer';
  const [washToComplete, setWashToComplete] = useState<Wash | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const categoryIconsQuery = useQuery({
    queryKey: ['workspace-vehicle-category-icons', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('workspace_vehicle_categories').select('category_key, icon_key').eq('workspace_id', workspaceId!);
      if (error) throw error;
      return Object.fromEntries((data ?? []).map((item) => [item.category_key, item.icon_key])) as Record<string, string>;
    },
  });
  const categoryIcons = categoryIconsQuery.data ?? {};
  const query = useQuery({ queryKey: ['wash-history', workspaceId], enabled: Boolean(workspaceId), queryFn: async () => {
    const { data, error } = await supabase.from('wash_records').select('id, wash_number, service_name, price, status, created_at, vehicle_category, vehicle_id, customer_id').eq('workspace_id', workspaceId!).order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    const washes = (data ?? []) as Wash[];
    const vehicleIds = [...new Set(washes.map((wash) => wash.vehicle_id).filter((id): id is string => Boolean(id)))];
    const vehiclesResult = vehicleIds.length
      ? await supabase.from('vehicles').select('id, vehicle_number, registration_number, make_model, customer_id').eq('workspace_id', workspaceId!).in('id', vehicleIds)
      : { data: [], error: null };
    if (vehiclesResult.error) throw vehiclesResult.error;
    const vehicleById = new Map((vehiclesResult.data ?? []).map((vehicle) => [vehicle.id, vehicle]));
    const customerIds = [...new Set([
      ...washes.map((wash) => wash.customer_id),
      ...(vehiclesResult.data ?? []).map((vehicle) => vehicle.customer_id),
    ].filter((id): id is string => Boolean(id)))];
    const customersResult = customerIds.length
      ? await supabase.from('customers').select('id, customer_number, name').eq('workspace_id', workspaceId!).in('id', customerIds)
      : { data: [], error: null };
    if (customersResult.error) throw customersResult.error;
    const customerById = new Map((customersResult.data ?? []).map((customer) => [customer.id, customer]));
    const washIds = washes.map((wash) => wash.id);
    const paymentsResult = washIds.length
      ? await supabase.from('payments').select('wash_record_id, amount').eq('workspace_id', workspaceId!).in('wash_record_id', washIds).is('reversed_at', null)
      : { data: [], error: null };
    if (paymentsResult.error) throw paymentsResult.error;
    const paidByWash = new Map<string, number>();
    for (const payment of paymentsResult.data ?? []) paidByWash.set(payment.wash_record_id, (paidByWash.get(payment.wash_record_id) ?? 0) + Number(payment.amount));
    return washes.map((wash) => {
      const vehicle = wash.vehicle_id ? vehicleById.get(wash.vehicle_id) : null;
      const customerId = wash.customer_id ?? vehicle?.customer_id ?? null;
      return { ...wash, registration_number: vehicle?.registration_number ?? null, vehicle_number: vehicle?.vehicle_number ?? null, customer_number: customerId ? customerById.get(customerId)?.customer_number ?? null : null, make_model: vehicle?.make_model ?? null, customer_name: customerId ? customerById.get(customerId)?.name ?? null : null, paid_total: paidByWash.get(wash.id) ?? 0 };
    });
  }});
  const filteredWashes = (query.data ?? []).filter(w => {
    const matchesStatus = statusFilter === 'all' || w.status === statusFilter;
    const q = search.trim().toLowerCase();
    const age = Date.now() - new Date(w.created_at).getTime();
    const matchesDate = dateFilter === 'all' || (dateFilter === '7d' && age <= 7 * 86400000) || (dateFilter === '30d' && age <= 30 * 86400000);
    return matchesStatus && matchesDate && (!q || ('W-' + String(w.wash_number).padStart(4, '0')).toLowerCase().includes(q) || (w.vehicle_number ? ('V-' + String(w.vehicle_number).padStart(4, '0')).toLowerCase().includes(q) : false) || (w.customer_number ? ('C-' + String(w.customer_number).padStart(4, '0')).toLowerCase().includes(q) : false) || w.service_name.toLowerCase().includes(q) || (w.vehicle_category ?? '').toLowerCase().includes(q) || w.status.toLowerCase().includes(q) || (w.registration_number ?? '').toLowerCase().includes(q) || (w.make_model ?? '').toLowerCase().includes(q) || (w.customer_name ?? '').toLowerCase().includes(q));
  });
  const completeMutation = useMutation({
    mutationFn: async ({ washId, paid, method }: { washId: string; paid: boolean; method: CompletionPaymentMethod }) => {
      if (!workspaceId) throw new Error('No active workspace.');
      if (paid) {
        const { data: existingPayments, error: paymentsError } = await supabase
          .from('payments').select('amount').eq('workspace_id', workspaceId).eq('wash_record_id', washId).is('reversed_at', null);
        if (paymentsError) throw paymentsError;
        const wash = query.data?.find((item) => item.id === washId);
        if (!wash) throw new Error('Wash record not found. Refresh and try again.');
        const paidSoFar = (existingPayments ?? []).reduce((sum, payment) => sum + Number(payment.amount), 0);
        const due = Math.max(Number(wash.price) - paidSoFar, 0);
        if (due > 0) {
          const { error: insertError } = await supabase.from('payments').insert({
            workspace_id: workspaceId, wash_record_id: washId, amount: due, payment_method: method,
          });
          if (insertError) throw insertError;
        }
      }
      const { error } = await supabase.from('wash_records').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', washId).eq('workspace_id', workspaceId).neq('status', 'cancelled');
      if (error) throw error;
    },
    onSuccess: async () => {
      setWashToComplete(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['wash-history', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['home-dashboard', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['financial-data', workspaceId] }),
      ]);
    },
    onError: (error) => Alert.alert('Could not complete wash', error instanceof Error ? error.message : 'Please try again.'),
  });
  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}><ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]} refreshControl={<RefreshControl refreshing={(query.isRefetching || categoryIconsQuery.isRefetching) && !query.isPending} onRefresh={() => void Promise.all([query.refetch(), categoryIconsQuery.refetch()])} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}>
    <View style={styles.heading}><View><Text style={[styles.title, { color: colors.text }]}>Wash history</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>Recent activity from this workspace.</Text></View>
      {canManage ? <Pressable onPress={() => router.push('/new-wash')} style={[styles.button, { backgroundColor: colors.primary }]}><Text style={{ color: colors.onPrimary, fontWeight: '800' }}>＋ New</Text></Pressable> : null}</View>
    <TextInput value={search} onChangeText={setSearch} placeholder="Search wash no., vehicle, customer or service"
      placeholderTextColor={colors.mutedText} style={[styles.search, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]} />
    <View style={styles.filters}>{[{value:'all',label:'All'},{value:'pending',label:'Pending'},{value:'in_progress',label:'In progress'},{value:'completed',label:'Completed'},{value:'cancelled',label:'Cancelled'}].map(f=>
      <Pressable key={f.value} onPress={()=>setStatusFilter(f.value)} style={[styles.filter,{backgroundColor:statusFilter===f.value?colors.primary:colors.surface,borderColor:colors.border}]}>
        <Text style={{color:statusFilter===f.value?colors.onPrimary:colors.text,fontSize:11,fontWeight:'700'}}>{f.label}</Text>
      </Pressable>)}</View>
    <View style={styles.filters}>{[{value:'all',label:'All time'},{value:'7d',label:'7 days'},{value:'30d',label:'30 days'}].map(f=>
      <Pressable key={f.value} onPress={()=>setDateFilter(f.value)} style={[styles.filter,{backgroundColor:dateFilter===f.value?colors.primary:colors.surface,borderColor:colors.border}]}>
        <Text style={{color:dateFilter===f.value?colors.onPrimary:colors.text,fontSize:11,fontWeight:'700'}}>{f.label}</Text>
      </Pressable>)}</View>
    {query.isPending ? <ActivityIndicator color={colors.primary} /> : null}
    {query.error ? <Text style={{ color: colors.danger }}>Couldn't load washes. Please try again.</Text> : null}
    {!query.isPending && !query.error && !query.data?.length ? <View style={[styles.empty, { borderColor: colors.border }]}><Text style={[styles.name, { color: colors.text }]}>No washes yet</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>Your recorded washes will appear here.</Text></View> : null}
    {filteredWashes.map(w => <View key={w.id} style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open wash details for ${w.service_name}`}
        onPress={() => router.push({ pathname: '/wash/[id]', params: { id: w.id } })}
        style={styles.rowContent}
      >
        <View style={[styles.vehicleIcon, { backgroundColor: colors.background, borderColor: colors.border }]}><Text style={styles.vehicleEmoji}>{getIconEmoji(categoryIcons[w.vehicle_category ?? ''] ?? defaultVehicleIcon(w.vehicle_category ?? ''))}</Text></View>
        <View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.primary, fontSize: 11, fontWeight: "800" }}>{"W-" + String(w.wash_number).padStart(4, "0")}</Text><Text style={[styles.name, { color: colors.text }]}>{w.registration_number || w.make_model || (w.vehicle_category ?? 'Vehicle').toUpperCase()}</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>{[w.customer_number ? 'C-' + String(w.customer_number).padStart(4, '0') : null, w.customer_name, w.vehicle_number ? 'V-' + String(w.vehicle_number).padStart(4, '0') : null, w.make_model, w.service_name].filter(Boolean).join(' · ')}</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>{new Date(w.created_at).toLocaleString()}</Text></View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}><Text style={[styles.name, { color: colors.text }]}>₹{Number(w.price).toFixed(0)}</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>{w.status.replace('_', ' ')}</Text><Text style={[styles.subtitle, { color: (w.paid_total ?? 0) >= Number(w.price) ? '#16A34A' : (w.paid_total ?? 0) > 0 ? '#D97706' : colors.danger, fontWeight: '800' }]}>{(w.paid_total ?? 0) >= Number(w.price) ? 'Paid' : (w.paid_total ?? 0) > 0 ? 'Partially paid' : 'Unpaid'}</Text></View>
      </Pressable>
      {canManage && w.status !== 'completed' && w.status !== 'cancelled' ? <Pressable accessibilityRole="button" accessibilityLabel={'Mark ' + w.service_name + ' as completed'} disabled={completeMutation.isPending} onPress={() => setWashToComplete(w)} hitSlop={6} style={[styles.completeButton, { backgroundColor: colors.primary, opacity: completeMutation.isPending ? 0.55 : 1 }]}><Text style={[styles.completeButtonText, { color: colors.onPrimary }]}>✓</Text></Pressable> : null}
    </View>)}
  </ScrollView>
  <CompleteWashModal
    visible={Boolean(washToComplete)}
    washLabel={washToComplete?.service_name}
    loading={completeMutation.isPending}
    onClose={() => setWashToComplete(null)}
    onConfirm={(paid, method) => {
      if (washToComplete) completeMutation.mutate({ washId: washToComplete.id, paid, method });
    }}
  />
  </SafeAreaView>;
}
const styles = StyleSheet.create({ container: { flexGrow: 1, padding: 16, gap: 12 }, search: { minHeight: 44, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, fontSize: 13 }, filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, filter: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8 }, heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }, title: { fontSize: 24, fontWeight: '800' }, subtitle: { fontSize: 12, lineHeight: 18, marginTop: 4 }, button: { borderRadius: 11, paddingHorizontal: 14, paddingVertical: 11 }, row: { borderWidth: 1, borderRadius: 11, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }, rowContent: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }, vehicleIcon: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, vehicleEmoji: { fontSize: 22 }, name: { fontSize: 12, fontWeight: '700' }, completeButton: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, completeButtonText: { fontSize: 17, fontWeight: '900', lineHeight: 20 }, empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 18, gap: 4 } });