import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Alert, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { defaultVehicleIcon, getIconEmoji } from '@/constants/icons';
import CompleteWashModal, { type CompletionPaymentMethod } from '@/components/CompleteWashModal';
import { AppAlert, type AppAlertConfig } from '@/components/AppAlert';
import WashCard from '@/components/WashCard';
type Wash = { id: string; wash_number: number; service_name: string; price: number; status: string; created_at: string; vehicle_category: string | null; vehicle_id: string | null; customer_id: string | null; registration_number?: string | null; make_model?: string | null; customer_name?: string | null; vehicle_number?: number | null; customer_number?: number | null; paid_total?: number; };
export default function WashesScreen() {
  const router = useRouter(); const supabase = useSupabase(); const queryClient = useQueryClient(); const { activeMembership } = useWorkspace(); const { colors } = useAppTheme(); const insets = useSafeAreaInsets();
  const workspaceId = activeMembership?.workspace_id; const canManage = activeMembership?.role !== 'viewer';
  const [washToComplete, setWashToComplete] = useState<Wash | null>(null);
  const [appAlert, setAppAlert] = useState<AppAlertConfig | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);
  const [draftStatus, setDraftStatus] = useState('all');
  const [draftPayment, setDraftPayment] = useState('all');
  const [draftDate, setDraftDate] = useState('all');
  const activeFilterCount = [statusFilter !== 'all', paymentFilter !== 'all', dateFilter !== 'all'].filter(Boolean).length;
  const openFilters = () => { setDraftStatus(statusFilter); setDraftPayment(paymentFilter); setDraftDate(dateFilter); setFilterSheetVisible(true); };
  const resetFilters = () => { setDraftStatus('all'); setDraftPayment('all'); setDraftDate('all'); };
  const applyFilters = () => { setStatusFilter(draftStatus); setPaymentFilter(draftPayment); setDateFilter(draftDate); setFilterSheetVisible(false); };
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
    const { data, error } = await supabase.from('wash_records').select('id, wash_number, service_name, price, status, created_at, vehicle_category, vehicle_id, customer_id').eq('workspace_id', workspaceId!).is('deleted_at', null).order('created_at', { ascending: false }).limit(100);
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
    const due = Math.max(Number(w.price) - Number(w.paid_total ?? 0), 0);
    const matchesPayment = paymentFilter === 'all' || (paymentFilter === 'paid' && due <= 0) || (paymentFilter === 'unpaid' && Number(w.paid_total ?? 0) <= 0) || (paymentFilter === 'partial' && Number(w.paid_total ?? 0) > 0 && due > 0);
    const q = search.trim().toLowerCase();
    const age = Date.now() - new Date(w.created_at).getTime();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const matchesDate = dateFilter === 'all' || (dateFilter === 'today' && new Date(w.created_at).getTime() >= todayStart.getTime()) || (dateFilter === '7d' && age <= 7 * 86400000) || (dateFilter === '30d' && age <= 30 * 86400000);
    return matchesStatus && matchesPayment && matchesDate && (!q || ('W-' + String(w.wash_number).padStart(4, '0')).toLowerCase().includes(q) || (w.vehicle_number ? ('V-' + String(w.vehicle_number).padStart(4, '0')).toLowerCase().includes(q) : false) || (w.customer_number ? ('C-' + String(w.customer_number).padStart(4, '0')).toLowerCase().includes(q) : false) || w.service_name.toLowerCase().includes(q) || (w.vehicle_category ?? '').toLowerCase().includes(q) || w.status.toLowerCase().includes(q) || (w.registration_number ?? '').toLowerCase().includes(q) || (w.make_model ?? '').toLowerCase().includes(q) || (w.customer_name ?? '').toLowerCase().includes(q));
  });

  const deleteWash = (wash: Wash) => {
    setAppAlert({
      title: 'Move wash to Recycle Bin?',
      message: `W-${String(wash.wash_number).padStart(4, '0')} will be removed from active wash history. You can restore it later.`,
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Move to Recycle Bin',
          style: 'destructive',
          onPress: async () => {
            if (!workspaceId) return;
            const { error } = await supabase.from('wash_records')
              .update({ deleted_at: new Date().toISOString() })
              .eq('id', wash.id).eq('workspace_id', workspaceId).is('deleted_at', null);
            if (error) {
              setAppAlert({ title: 'Could not move wash to Recycle Bin', message: error.message, variant: 'error' });
              return;
            }
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ['wash-history', workspaceId] }),
              queryClient.invalidateQueries({ queryKey: ['home-dashboard', workspaceId] }),
              queryClient.invalidateQueries({ queryKey: ['financial-data', workspaceId] }),
              queryClient.invalidateQueries({ queryKey: ['wash-detail', workspaceId, wash.id] }),
            ]);
          },
        },
      ],
    });
  };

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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {canManage ? <Pressable accessibilityRole="button" accessibilityLabel="Open wash recycle bin" onPress={() => router.push('/wash-recycle-bin')} style={[styles.filterButton, { backgroundColor: colors.surface, borderColor: colors.border, minWidth: 42, paddingHorizontal: 10 }]}>
          <SymbolView name={{ ios: 'trash.fill', android: 'delete', web: 'delete' }} size={18} tintColor={colors.primary} />
        </Pressable> : null}
        {canManage ? <Pressable onPress={() => router.push('/new-wash')} style={[styles.button, { backgroundColor: colors.primary }]}><Text style={{ color: colors.onPrimary, fontWeight: '800' }}>＋ New</Text></Pressable> : null}
      </View></View>
    <View style={styles.searchRow}>
      <TextInput value={search} onChangeText={setSearch} placeholder="Search wash no., vehicle, customer or service"
        placeholderTextColor={colors.mutedText} style={[styles.search, styles.searchInput, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]} />
      <Pressable onPress={openFilters} style={[styles.filterButton, { backgroundColor: colors.surface, borderColor: activeFilterCount ? colors.primary : colors.border }]}>
        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>☷ Filter{activeFilterCount ? ` · ${activeFilterCount}` : ''}</Text>
      </Pressable>
    </View>
    {activeFilterCount > 0 ? <View style={styles.activeFilters}>
      {statusFilter !== 'all' ? <Pressable onPress={() => setStatusFilter('all')} style={[styles.activeChip, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={{ color: colors.text, fontSize: 11 }}>Status: {statusFilter.replace('_', ' ')} ×</Text></Pressable> : null}
      {paymentFilter !== 'all' ? <Pressable onPress={() => setPaymentFilter('all')} style={[styles.activeChip, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={{ color: colors.text, fontSize: 11 }}>Payment: {paymentFilter} ×</Text></Pressable> : null}
      {dateFilter !== 'all' ? <Pressable onPress={() => setDateFilter('all')} style={[styles.activeChip, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={{ color: colors.text, fontSize: 11 }}>Date: {({today:'Today', '7d':'Last 7 days', '30d':'Last 30 days'} as Record<string,string>)[dateFilter]} ×</Text></Pressable> : null}
      <Pressable onPress={() => { setStatusFilter('all'); setPaymentFilter('all'); setDateFilter('all'); }}><Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>Clear all</Text></Pressable>
    </View> : null}
    {query.isPending ? <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View> : null}
    {query.error ? <Text style={{ color: colors.danger }}>Couldn't load washes. Please try again.</Text> : null}
    {!query.isPending && !query.error && !query.data?.length ? <View style={[styles.empty, { borderColor: colors.border }]}><Text style={[styles.name, { color: colors.text }]}>No washes yet</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>Your recorded washes will appear here.</Text></View> : null}
    <View style={styles.resultSummary}>
      <Text style={[styles.resultCount, { color: colors.text }]}>{filteredWashes.length} {filteredWashes.length === 1 ? 'wash' : 'washes'} found</Text>
      <Text style={[styles.resultHint, { color: colors.mutedText }]}>Newest first</Text>
    </View>
    {filteredWashes.map(w => (
      <WashCard
        key={w.id}
        wash={w}
        paidAmount={w.paid_total ?? 0}
        colors={colors}
        vehicleEmoji={getIconEmoji(categoryIcons[w.vehicle_category ?? ''] ?? defaultVehicleIcon(w.vehicle_category ?? ''))}
        onPress={() => router.push({ pathname: '/wash/[id]', params: { id: w.id } })}
        onComplete={canManage && w.status !== 'completed' && w.status !== 'cancelled' ? () => setWashToComplete(w) : undefined}
        completeDisabled={completeMutation.isPending}
        onDelete={canManage ? () => deleteWash(w) : undefined}
      />
    ))}
  </ScrollView>
  <Modal visible={filterSheetVisible} transparent animationType="slide" onRequestClose={() => setFilterSheetVisible(false)}>
    <View style={styles.sheetOverlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => setFilterSheetVisible(false)} />
      <View style={[styles.filterSheet, { backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
        <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false}>
        <View style={styles.sheetHeading}><View><Text style={[styles.sheetTitle, { color: colors.text }]}>Filters</Text><Text style={[styles.subtitle, { color: colors.mutedText }]}>Narrow down your wash history</Text></View><Pressable onPress={() => setFilterSheetVisible(false)}><Text style={{ color: colors.mutedText, fontSize: 22 }}>×</Text></Pressable></View>
        <Text style={[styles.sectionLabel, { color: colors.text }]}>WASH STATUS</Text>
        <View style={styles.sheetOptions}>{[{value:'all',label:'All'},{value:'pending',label:'Pending'},{value:'in_progress',label:'In progress'},{value:'completed',label:'Completed'},{value:'cancelled',label:'Cancelled'}].map(item => <Pressable key={item.value} onPress={() => setDraftStatus(item.value)} style={[styles.sheetOption, { backgroundColor: draftStatus === item.value ? colors.primary : colors.background, borderColor: draftStatus === item.value ? colors.primary : colors.border }]}><Text style={{ color: draftStatus === item.value ? colors.onPrimary : colors.text, fontSize: 12, fontWeight: '700' }}>{item.label}</Text></Pressable>)}</View>
        <Text style={[styles.sectionLabel, { color: colors.text }]}>PAYMENT STATUS</Text>
        <View style={styles.sheetOptions}>{[{value:'all',label:'All'},{value:'paid',label:'Paid'},{value:'unpaid',label:'Unpaid'},{value:'partial',label:'Partial'}].map(item => <Pressable key={item.value} onPress={() => setDraftPayment(item.value)} style={[styles.sheetOption, { backgroundColor: draftPayment === item.value ? colors.primary : colors.background, borderColor: draftPayment === item.value ? colors.primary : colors.border }]}><Text style={{ color: draftPayment === item.value ? colors.onPrimary : colors.text, fontSize: 12, fontWeight: '700' }}>{item.label}</Text></Pressable>)}</View>
        <Text style={[styles.sectionLabel, { color: colors.text }]}>DATE RANGE</Text>
        <View style={styles.sheetOptions}>{[{value:'all',label:'Any time'},{value:'today',label:'Today'},{value:'7d',label:'Last 7 days'},{value:'30d',label:'Last 30 days'}].map(item => <Pressable key={item.value} onPress={() => setDraftDate(item.value)} style={[styles.sheetOption, { backgroundColor: draftDate === item.value ? colors.primary : colors.background, borderColor: draftDate === item.value ? colors.primary : colors.border }]}><Text style={{ color: draftDate === item.value ? colors.onPrimary : colors.text, fontSize: 12, fontWeight: '700' }}>{item.label}</Text></Pressable>)}</View>
        </ScrollView>
        <View style={styles.sheetActions}><Pressable onPress={resetFilters} style={[styles.resetButton, { borderColor: colors.border }]}><Text style={{ color: colors.text, fontWeight: '800' }}>Reset</Text></Pressable><Pressable onPress={applyFilters} style={[styles.applyButton, { backgroundColor: colors.primary }]}><Text style={{ color: colors.onPrimary, fontWeight: '800' }}>Apply filters</Text></Pressable></View>
      </View>
    </View>
  </Modal>
  <AppAlert alert={appAlert} onDismiss={() => setAppAlert(null)} />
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
const styles = StyleSheet.create({ searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' }, searchInput: { flex: 1 }, filterButton: { minHeight: 44, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }, activeFilters: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 }, activeChip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 9, paddingVertical: 6 }, sheetOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'transparent' }, filterSheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, paddingTop: 18, paddingHorizontal: 18, maxHeight: '88%' }, sheetScroll: { flexShrink: 1 }, sheetContent: { gap: 12, paddingBottom: 14 }, sheetHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, sheetTitle: { fontSize: 20, fontWeight: '800' }, sectionLabel: { fontSize: 10, fontWeight: '900', letterSpacing: 0.8, marginTop: 3 }, sheetOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, sheetOption: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9 }, sheetActions: { flexDirection: 'row', gap: 9, marginTop: 6 }, resetButton: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, applyButton: { flex: 1.5, minHeight: 46, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, resultSummary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }, resultCount: { fontSize: 12, fontWeight: '800' }, resultHint: { fontSize: 11 }, container: { flexGrow: 1, padding: 16, gap: 12 }, loading: { width: '100%', alignItems: 'center', justifyContent: 'center', paddingVertical: 24 }, search: { minHeight: 44, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, fontSize: 13 }, filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, filter: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8 }, heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }, title: { fontSize: 24, fontWeight: '800' }, subtitle: { fontSize: 12, lineHeight: 18, marginTop: 4 }, button: { borderRadius: 11, paddingHorizontal: 14, paddingVertical: 11 }, name: { fontSize: 12, fontWeight: '700' }, completeButton: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, completeButtonText: { fontSize: 17, fontWeight: '900', lineHeight: 20 }, empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 18, gap: 4 } });