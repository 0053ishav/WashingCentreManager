import { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { ICON_OPTIONS, getIconEmoji, defaultVehicleIcon } from '@/constants/icons';

type Vehicle = {
  id: string;
  vehicle_number: number;
  registration_number: string | null;
  vehicle_category: string | null;
  make_model: string | null;
  customer_id: string | null;
  notes: string | null;
};
type Customer = { id: string; customer_number: number; name: string; phone: string | null };

export default function VehiclesScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const workspaceId = activeMembership?.workspace_id;
  const canManage = activeMembership?.role !== 'viewer';

  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [registration, setRegistration] = useState('');
  const [category, setCategory] = useState('car');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('car-front');
  const [showAddCategoryForm, setShowAddCategoryForm] = useState(false);
  const [categoryManagerVisible, setCategoryManagerVisible] = useState(false);
  const [editingCategoryKey, setEditingCategoryKey] = useState<string | null>(null);
  const [categoryEditorName, setCategoryEditorName] = useState('');
  const [categoryEditorIcon, setCategoryEditorIcon] = useState('car-front');
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [model, setModel] = useState('');
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [dialog, setDialog] = useState<{ title: string; message: string; confirmLabel?: string; destructive?: boolean; onConfirm?: () => Promise<void> } | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);

  const vehiclesQuery = useQuery({
    queryKey: ['vehicles', workspaceId, showArchived],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('vehicles')
        .select('id, vehicle_number, registration_number, vehicle_category, make_model, customer_id, notes')
        .eq('workspace_id', workspaceId!)
        .filter('archived_at', showArchived ? 'not.is' : 'is', null)
        .order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      return (data ?? []) as Vehicle[];
    },
  });
  const customersQuery = useQuery({
    queryKey: ['customers', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('customers')
        .select('id, customer_number, name, phone').eq('workspace_id', workspaceId!)
        .is('archived_at', null).order('name').limit(500);
      if (error) throw error;
      return (data ?? []) as Customer[];
    },
  });
  const categoriesQuery = useQuery({
    queryKey: ['vehicle-form-categories', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('workspace_vehicle_categories')
        .select('category_key, icon_key').eq('workspace_id', workspaceId!).order('category_key');
      if (error) throw error;
      // Normalize category keys before rendering so legacy values such as "Car",
      // "car", and " CAR " appear as one selectable category.
      const unique = new Map<string, string>();
      const icons: Record<string, string> = {};
      const records: { category_key: string; icon_key: string | null }[] = [];
      for (const value of data ?? []) {
        const key = value.category_key.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        if (key && !unique.has(key)) unique.set(key, key);
        if (key && value.icon_key) icons[key] = value.icon_key;
        if (key) records.push({ category_key: key, icon_key: value.icon_key ?? null });
      }
      for (const value of ['car', 'bike', 'other']) {
        if (!unique.has(value)) unique.set(value, value);
      }
      return { values: [...unique.values()], icons, records };
    },
  });
  const historyQuery = useQuery({
    queryKey: ['vehicle-history', workspaceId, expandedHistoryId],
    enabled: Boolean(workspaceId && expandedHistoryId),
    queryFn: async () => {
      const { data, error } = await supabase.from('wash_records')
        .select('id, wash_number, service_name, status, price, created_at')
        .eq('workspace_id', workspaceId!).eq('vehicle_id', expandedHistoryId!)
        .is('deleted_at', null)
        .order('created_at', { ascending: false }).limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const customerLookup = new Map((customersQuery.data ?? []).map(c => [c.id, ('C-' + String(c.customer_number).padStart(4, '0') + ' ' + c.name).toLowerCase()]));
    const rows = vehiclesQuery.data ?? [];
    if (!q) return rows;
    return rows.filter(v =>
      ('V-' + String(v.vehicle_number).padStart(4, '0')).toLowerCase().includes(q) ||
      (v.registration_number ?? '').toLowerCase().includes(q) ||
      (v.make_model ?? '').toLowerCase().includes(q) ||
      (v.vehicle_category ?? '').toLowerCase().includes(q) ||
      (v.customer_id ? customerLookup.get(v.customer_id)?.includes(q) : false)
    );
  }, [search, vehiclesQuery.data, customersQuery.data]);

  function resetForm() {
    setEditing(null); setRegistration(''); setCategory('car'); setModel(''); setCustomerId(null); setNotes('');
  }
  function openNew() {
    resetForm();
    setModalVisible(true);
  }
  function openEdit(vehicle: Vehicle) {
    setEditing(vehicle);
    setRegistration(vehicle.registration_number ?? '');
    setCategory(vehicle.vehicle_category ?? 'car');
    setModel(vehicle.make_model ?? '');
    setCustomerId(vehicle.customer_id);
    setNotes(vehicle.notes ?? '');
    setModalVisible(true);
  }

  const addCategory = async () => {
    const categoryKey = newCategoryName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    if (!categoryKey) {
      setDialog({ title: 'Enter a category name', message: 'Category name cannot be empty.' });
      return;
    }
    if ((categoriesQuery.data?.values ?? []).some(value => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') === categoryKey)) {
      setDialog({ title: 'Category already exists', message: 'Choose the existing category from the list.' });
      return;
    }
    if (!workspaceId) return;
    setAddingCategory(true);
    try {
      const { error } = await supabase.from('workspace_vehicle_categories').insert({
        workspace_id: workspaceId,
        category_key: categoryKey,
        icon_key: newCategoryIcon,
      });
      if (error) throw error;
      setCategory(categoryKey);
      setNewCategoryName('');
      setNewCategoryIcon('car-front');
      setShowAddCategoryForm(false);
      await queryClient.invalidateQueries({ queryKey: ['vehicle-form-categories', workspaceId] });
    } catch (error) {
      setDialog({ title: 'Could not add category', message: error instanceof Error ? error.message : 'Please try again.' });
    } finally {
      setAddingCategory(false);
    }
  };

  const isBuiltInCategory = (key: string) => ['car', 'bike', 'other'].includes(key);

  function openCategoryEditor(key: string) {
    setEditingCategoryKey(key);
    setCategoryEditorName(key.split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' '));
    setCategoryEditorIcon(categoriesQuery.data?.icons[key] ?? defaultVehicleIcon(key));
  }

  async function saveCategoryChanges() {
    if (!workspaceId || !editingCategoryKey) return;
    const oldKey = editingCategoryKey;
    const newKey = categoryEditorName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    if (!newKey) { setDialog({ title: 'Enter a category name', message: 'Category name cannot be empty.' }); return; }
    if (newKey !== oldKey && (categoriesQuery.data?.values ?? []).includes(newKey)) { setDialog({ title: 'Category already exists', message: 'Choose a different category name.' }); return; }
    setCategoryBusy(true);
    try {
      if (newKey !== oldKey && !isBuiltInCategory(oldKey)) {
        const [{ data: vehicles, error: vehiclesError }, { data: services, error: servicesError }] = await Promise.all([
          supabase.from('vehicles').select('id, vehicle_category').eq('workspace_id', workspaceId),
          supabase.from('wash_services').select('id, vehicle_category, vehicle_categories').eq('workspace_id', workspaceId),
        ]);
        if (vehiclesError) throw vehiclesError;
        if (servicesError) throw servicesError;
        for (const vehicle of vehicles ?? []) {
          if (normalizeCategoryKey(vehicle.vehicle_category ?? '') === oldKey) {
            const { error } = await supabase.from('vehicles').update({ vehicle_category: newKey }).eq('workspace_id', workspaceId).eq('id', vehicle.id);
            if (error) throw error;
          }
        }
        for (const service of services ?? []) {
          const current = service.vehicle_categories ?? (service.vehicle_category ? [service.vehicle_category] : []);
          const next = current.map((value: string) => normalizeCategoryKey(value) === oldKey ? newKey : value);
          const legacyCategory = normalizeCategoryKey(service.vehicle_category ?? '') === oldKey ? newKey : service.vehicle_category;
          if (next.some((value: string, index: number) => value !== current[index]) || legacyCategory !== service.vehicle_category) {
            const { error } = await supabase.from('wash_services').update({ vehicle_categories: next, vehicle_category: legacyCategory }).eq('workspace_id', workspaceId).eq('id', service.id);
            if (error) throw error;
          }
        }
        const { error } = await supabase.from('workspace_vehicle_categories').update({ category_key: newKey, icon_key: categoryEditorIcon }).eq('workspace_id', workspaceId).eq('category_key', oldKey);
        if (error) throw error;
        if (category === oldKey) setCategory(newKey);
        if (newVehicleCategory === oldKey) setNewVehicleCategory(newKey);
      } else {
        const { error } = await supabase.from('workspace_vehicle_categories').upsert({ workspace_id: workspaceId, category_key: oldKey, icon_key: categoryEditorIcon }, { onConflict: 'workspace_id,category_key' });
        if (error) throw error;
      }
      setEditingCategoryKey(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['vehicle-form-categories', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['workspace-vehicle-categories', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['workspace-vehicle-category-icons', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['vehicles', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['wash-services', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['wash-services-all', workspaceId] }),
      ]);
    } catch (error) {
      setDialog({ title: 'Could not update category', message: error instanceof Error ? error.message : 'Please try again.' });
    } finally { setCategoryBusy(false); }
  }

  function confirmDeleteCategory(key: string) {
    if (isBuiltInCategory(key)) { setDialog({ title: 'Built-in category', message: 'Car, Bike and Other are built-in categories and cannot be deleted.' }); return; }
    setDialog({
      title: 'Delete vehicle category?',
      message: 'Delete ' + key.split('_').join(' ') + '? This is only allowed when no vehicles or wash services use this category.',
      confirmLabel: 'Delete category', destructive: true,
      onConfirm: async () => {
        if (!workspaceId) return;
        const [{ data: vehicles, error: vehiclesError }, { data: services, error: servicesError }] = await Promise.all([
          supabase.from('vehicles').select('id, vehicle_category').eq('workspace_id', workspaceId),
          supabase.from('wash_services').select('id, vehicle_category, vehicle_categories').eq('workspace_id', workspaceId),
        ]);
        if (vehiclesError) throw vehiclesError;
        if (servicesError) throw servicesError;
        const usedByVehicle = (vehicles ?? []).some(vehicle => normalizeCategoryKey(vehicle.vehicle_category ?? '') === key);
        const usedByService = (services ?? []).some(service => (service.vehicle_categories ?? (service.vehicle_category ? [service.vehicle_category] : [])).some((value: string) => normalizeCategoryKey(value) === key) || normalizeCategoryKey(service.vehicle_category ?? '') === key);
        if (usedByVehicle || usedByService) { setDialog({ title: 'Category is in use', message: 'Reassign the vehicles and wash services using this category before deleting it.' }); return; }
        const { error } = await supabase.from('workspace_vehicle_categories').delete().eq('workspace_id', workspaceId).eq('category_key', key);
        if (error) throw error;
        setDialog(null);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['vehicle-form-categories', workspaceId] }),
          queryClient.invalidateQueries({ queryKey: ['workspace-vehicle-categories', workspaceId] }),
          queryClient.invalidateQueries({ queryKey: ['workspace-vehicle-category-icons', workspaceId] }),
        ]);
      },
    });
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!workspaceId) throw new Error('Workspace not ready. Please try again.');
      const payload = {
        registration_number: registration.trim() || null,
        vehicle_category: category.trim().toLowerCase() || 'other',
        make_model: model.trim() || null,
        customer_id: customerId,
        notes: notes.trim() || null,
      };
      const result = editing
        ? await supabase.from('vehicles').update(payload).eq('workspace_id', workspaceId).eq('id', editing.id)
        : await supabase.from('vehicles').insert({ ...payload, workspace_id: workspaceId });
      if (result.error) throw result.error;
    },
    onSuccess: async () => {
      setModalVisible(false);
      resetForm();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['vehicles', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['vehicle-history', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['financial-data', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['wash-detail', workspaceId] }),
      ]);
    },
    onError: error => setDialog({ title: 'Could not save vehicle', message: error instanceof Error ? error.message : 'Please try again.' }),
  });

  function confirmArchive(vehicle: Vehicle) {
    setDialog({
      title: 'Archive vehicle?',
      message: `${vehicle.registration_number || 'This vehicle'} will be hidden from the active vehicle list. Existing wash records will remain unchanged.`,
      confirmLabel: 'Archive vehicle',
      destructive: true,
      onConfirm: async () => {
        if (!workspaceId) return;
        const { error } = await supabase.from('vehicles').update({ archived_at: new Date().toISOString() })
          .eq('workspace_id', workspaceId).eq('id', vehicle.id);
        if (error) {
          setDialog({ title: 'Could not archive vehicle', message: error.message });
          return;
        }
        setDialog(null);
        if (expandedHistoryId === vehicle.id) setExpandedHistoryId(null);
        await queryClient.invalidateQueries({ queryKey: ['vehicles', workspaceId] });
      },
    });
  }
  function confirmRestore(vehicle: Vehicle) {
    setDialog({
      title: 'Restore vehicle?',
      message: `${vehicle.registration_number || 'This vehicle'} will return to the active vehicle list.`,
      confirmLabel: 'Restore vehicle',
      onConfirm: async () => {
        if (!workspaceId) return;
        const { error } = await supabase.from('vehicles').update({ archived_at: null })
          .eq('workspace_id', workspaceId).eq('id', vehicle.id);
        if (error) {
          setDialog({ title: 'Could not restore vehicle', message: error.message });
          return;
        }
        setDialog(null);
        await queryClient.invalidateQueries({ queryKey: ['vehicles', workspaceId] });
      },
    });
  }
  async function runDialogAction() {
    if (!dialog?.onConfirm) { setDialog(null); return; }
    setDialogBusy(true);
    try { await dialog.onConfirm(); }
    catch (error) { setDialog({ title: 'Something went wrong', message: error instanceof Error ? error.message : 'Please try again.' }); }
    finally { setDialogBusy(false); }
  }

  const customerLabel = (id: string | null) => {
    const customer = customersQuery.data?.find(c => c.id === id);
    return customer ? 'C-' + String(customer.customer_number).padStart(4, '0') + ' · ' + customer.name : 'No customer linked';
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={(vehiclesQuery.isRefetching || customersQuery.isRefetching) && !vehiclesQuery.isPending} onRefresh={() => void Promise.all([vehiclesQuery.refetch(), customersQuery.refetch()])} tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.surface} />}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.container, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 24) + 18 }]}
      >
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[styles.title, { color: colors.text }]}>Vehicles</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Keep vehicle details ready for the next visit.</Text>
          </View>
          {canManage ? <Pressable accessibilityRole="button" onPress={openNew} style={[styles.addButton, { backgroundColor: colors.primary }]}><Text style={[styles.addButtonText, { color: colors.onPrimary }]}>＋ Add</Text></Pressable> : null}
        </View>

        <View style={[styles.categorySummary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[styles.label, { color: colors.text }]}>Vehicle categories</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>{categoriesQuery.data?.values.length ?? 3} categories · Manage names and icons</Text>
          </View>
          {activeMembership?.role === 'owner' ? <Pressable accessibilityRole="button" onPress={() => { setEditingCategoryKey(null); setCategoryManagerVisible(true); }} style={[styles.manageCategoriesButton, { borderColor: colors.border }]}><Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>Manage</Text></Pressable> : null}
        </View>

        <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={{ color: colors.mutedText, fontSize: 17 }}>⌕</Text>
          <TextInput value={search} onChangeText={setSearch} placeholder="Search vehicle no., registration, model or customer" placeholderTextColor={colors.mutedText} returnKeyType="search" style={[styles.searchInput, { color: colors.text }]} />
          {search ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch('')}><Text style={{ color: colors.mutedText, fontSize: 20 }}>×</Text></Pressable> : null}
        </View>

        <View style={[styles.listToggle, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: !showArchived }} onPress={() => setShowArchived(false)} style={[styles.listToggleButton, !showArchived && { backgroundColor: colors.primary }]}>
            <Text style={{ color: !showArchived ? colors.onPrimary : colors.mutedText, fontSize: 12, fontWeight: '800' }}>Active</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityState={{ selected: showArchived }} onPress={() => setShowArchived(true)} style={[styles.listToggleButton, showArchived && { backgroundColor: colors.primary }]}>
            <Text style={{ color: showArchived ? colors.onPrimary : colors.mutedText, fontSize: 12, fontWeight: '800' }}>Archived</Text>
          </Pressable>
        </View>

        {vehiclesQuery.data ? <Text style={[styles.count, { color: colors.mutedText }]}>{vehiclesQuery.data.length} {vehiclesQuery.data.length === 1 ? 'vehicle' : 'vehicles'} {showArchived ? 'archived' : 'active'}</Text> : null}
        {vehiclesQuery.isPending ? <View style={styles.loading}><ActivityIndicator color={colors.primary} /></View> : null}
        {vehiclesQuery.error ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>Couldn't load vehicles</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Check your connection and try again.</Text>
            <Pressable onPress={() => void vehiclesQuery.refetch()}><Text style={{ color: colors.primary, fontWeight: '800' }}>Try again</Text></Pressable>
          </View>
        ) : null}

        {!vehiclesQuery.isPending && !vehiclesQuery.error && !visible.length ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.background }]}><SymbolView name={{ ios: 'car.side.fill', android: 'directions_car', web: 'directions_car' }} size={25} tintColor={colors.primary} /></View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>{search.trim() ? 'No matching vehicles' : showArchived ? 'No archived vehicles' : 'No vehicles yet'}</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>{search.trim() ? 'Try another vehicle number, registration or customer.' : showArchived ? 'Vehicles you archive will appear here. You can restore them whenever needed.' : 'Save a vehicle to quickly find its details and visit history later.'}</Text>
            {canManage && !search.trim() && !showArchived ? <Pressable onPress={openNew} style={[styles.emptyAction, { backgroundColor: colors.primary }]}><Text style={[styles.addButtonText, { color: colors.onPrimary }]}>＋ Add first vehicle</Text></Pressable> : null}
          </View>
        ) : null}

        {visible.map(vehicle => (
          <View key={vehicle.id} style={[styles.vehicleCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.avatar, { backgroundColor: colors.primary + '18' }]}>
              <SymbolView name={{ ios: 'car.side.fill', android: 'directions_car', web: 'directions_car' }} size={21} tintColor={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>{'V-' + String(vehicle.vehicle_number).padStart(4, '0')}</Text>
              <Text style={[styles.vehicleName, { color: colors.text }]}>{vehicle.registration_number || 'Unregistered vehicle'}</Text>
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>{(vehicle.vehicle_category ?? 'Vehicle').toUpperCase()} · {vehicle.make_model || 'Model not added'}</Text>
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>{customerLabel(vehicle.customer_id)}</Text>
              {vehicle.notes ? <Text numberOfLines={2} style={[styles.note, { color: colors.mutedText }]}>{vehicle.notes}</Text> : null}
            </View>
            {canManage ? (
              <View style={styles.actions}>
                <Pressable accessibilityRole="button" accessibilityLabel={`View visits for ${vehicle.registration_number || 'vehicle'}`} hitSlop={7} onPress={() => setExpandedHistoryId(current => current === vehicle.id ? null : vehicle.id)}>
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>History</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${vehicle.registration_number || 'vehicle'}`} hitSlop={7} onPress={() => openEdit(vehicle)}>
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>Edit</Text>
                </Pressable>
                {showArchived ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Restore ${vehicle.registration_number || 'vehicle'}`} hitSlop={7} onPress={() => confirmRestore(vehicle)}>
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>Restore</Text>
                  </Pressable>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Archive ${vehicle.registration_number || 'vehicle'}`} hitSlop={7} onPress={() => confirmArchive(vehicle)}>
                    <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '800' }}>Archive</Text>
                  </Pressable>
                )}
              </View>
            ) : null}
            {expandedHistoryId === vehicle.id ? (
              <View style={styles.history}>
                <Text style={[styles.label, { color: colors.text }]}>Recent visits</Text>
                {historyQuery.isPending ? <ActivityIndicator color={colors.primary} /> : null}
                {historyQuery.error ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>Couldn't load visit history.</Text> : null}
                {(historyQuery.data ?? []).map(wash => (
                  <Pressable key={wash.id} onPress={() => router.push({ pathname: '/wash/[id]', params: { id: wash.id } })} style={[styles.historyRow, { borderTopColor: colors.border }]}>
                    <Text style={{ color: colors.text, fontSize: 12, flex: 1 }}>W-{String(wash.wash_number).padStart(4, '0')} · {wash.service_name} · {wash.status.replace('_', ' ')}</Text>
                    <Text style={{ color: colors.primary, fontSize: 12 }}>₹{Number(wash.price).toFixed(0)} ›</Text>
                  </Pressable>
                ))}
                {!historyQuery.isPending && !historyQuery.error && !historyQuery.data?.length ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>No visits recorded yet.</Text> : null}
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>

      <Modal visible={categoryManagerVisible} transparent animationType="fade" onRequestClose={() => { if (!categoryBusy) { setCategoryManagerVisible(false); setEditingCategoryKey(null); } }}>
        <View style={styles.categoryManagerBackdrop}>
          <View style={[styles.categoryManagerModal, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>{editingCategoryKey ? 'Edit category' : 'Manage categories'}</Text>
                <Text style={[styles.subtitle, { color: colors.mutedText }]}>{editingCategoryKey ? 'Change the category name and icon.' : 'Edit or delete custom vehicle categories.'}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" disabled={categoryBusy} onPress={() => { setCategoryManagerVisible(false); setEditingCategoryKey(null); }}><Text style={{ color: colors.mutedText, fontSize: 25 }}>×</Text></Pressable>
            </View>
            {editingCategoryKey ? <>
              <TextInput value={categoryEditorName} onChangeText={setCategoryEditorName} editable={!categoryBusy && !isBuiltInCategory(editingCategoryKey)} placeholder="Category name" placeholderTextColor={colors.mutedText} style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} />
              {isBuiltInCategory(editingCategoryKey) ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>Built-in category names are fixed, but you can change their icons.</Text> : null}
              <Text style={[styles.label, { color: colors.text }]}>Choose icon</Text>
              <ScrollView contentContainerStyle={styles.categoryIconChoices} keyboardShouldPersistTaps="handled">
                {ICON_OPTIONS.filter(option => option.group === 'Vehicles').map(option => <Pressable key={option.key} accessibilityRole="radio" accessibilityLabel={option.label} accessibilityState={{ checked: categoryEditorIcon === option.key }} disabled={categoryBusy} onPress={() => setCategoryEditorIcon(option.key)} style={[styles.categoryIconChoice, { backgroundColor: categoryEditorIcon === option.key ? colors.primary : colors.background, borderColor: categoryEditorIcon === option.key ? colors.primary : colors.border }]}><Text style={{ fontSize: 18 }}>{option.emoji}</Text></Pressable>)}
              </ScrollView>
              <View style={styles.categoryManagerActions}>
                <Pressable disabled={categoryBusy} onPress={() => setEditingCategoryKey(null)} style={[styles.dialogButton, { backgroundColor: colors.background, borderColor: colors.border }]}><Text style={{ color: colors.text, fontWeight: '700' }}>Back</Text></Pressable>
                <Pressable disabled={categoryBusy || !categoryEditorName.trim()} onPress={() => void saveCategoryChanges()} style={[styles.dialogButton, { backgroundColor: colors.primary, borderColor: colors.primary }]}>{categoryBusy ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>Save changes</Text>}</Pressable>
              </View>
            </> : <ScrollView contentContainerStyle={{ gap: 8 }}>
              {(categoriesQuery.data?.values ?? ['car', 'bike', 'other']).map(key => <View key={key} style={[styles.categoryManagerRow, { borderColor: colors.border, backgroundColor: colors.background }]}>
                <Text style={{ fontSize: 20 }}>{getIconEmoji(categoriesQuery.data?.icons[key] ?? defaultVehicleIcon(key))}</Text>
                <Text style={[styles.categoryManagerName, { color: colors.text }]}>{key.split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')}</Text>
                {isBuiltInCategory(key) ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>Built-in</Text> : null}
                <Pressable accessibilityRole="button" accessibilityLabel={'Edit ' + key + ' category'} onPress={() => openCategoryEditor(key)}><Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>Edit</Text></Pressable>
                {!isBuiltInCategory(key) ? <Pressable accessibilityRole="button" accessibilityLabel={'Delete ' + key + ' category'} onPress={() => confirmDeleteCategory(key)}><Text style={{ color: colors.danger, fontSize: 12, fontWeight: '800' }}>Delete</Text></Pressable> : null}
              </View>)}
            </ScrollView>}
          </View>
        </View>
      </Modal>

      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => { if (!save.isPending) setModalVisible(false); }}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Pressable accessibilityLabel="Dismiss keyboard" accessible={false} onPress={Keyboard.dismiss} style={StyleSheet.absoluteFill} />
          <View style={[styles.modal, { backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, 18) }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>{editing ? 'Edit vehicle' : 'Add vehicle'}</Text>
                <Text style={[styles.subtitle, { color: colors.mutedText }]}>Registration is optional. Add the details you have.</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" disabled={save.isPending} onPress={() => setModalVisible(false)}><Text style={{ color: colors.mutedText, fontSize: 25 }}>×</Text></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ gap: 14 }}>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>Registration number</Text>
                <TextInput value={registration} onChangeText={setRegistration} autoCapitalize="characters" placeholder="HR06AB1234" placeholderTextColor={colors.mutedText} style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} />
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>Vehicle category</Text>
                <View style={styles.choices}>
                  {(categoriesQuery.data?.values ?? ['car', 'bike', 'other']).map(value => (
                    <Pressable key={value} onPress={() => setCategory(value)} accessibilityRole="radio" accessibilityState={{ checked: category === value }} style={[styles.choice, { backgroundColor: category === value ? colors.primary : colors.background, borderColor: category === value ? colors.primary : colors.border }]}>
                      <Text style={{ fontSize: 13 }}>{getIconEmoji(categoriesQuery.data?.icons[value] ?? defaultVehicleIcon(value))}</Text>
                      <Text style={{ color: category === value ? colors.onPrimary : colors.text, fontSize: 11, fontWeight: '700' }}>{value.split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')}</Text>
                    </Pressable>
                  ))}
                  {activeMembership?.role === 'owner' ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Add vehicle category"
                      onPress={() => setShowAddCategoryForm(value => !value)}
                      style={[styles.addCategoryChoice, { backgroundColor: colors.background, borderColor: colors.border }]}
                    >
                      <Text style={{ color: colors.primary, fontSize: 17, fontWeight: '700' }}>＋</Text>
                    </Pressable>
                  ) : null}
                </View>
                {activeMembership?.role === 'owner' && showAddCategoryForm ? (
                  <View style={styles.addCategoryForm}>
                    <View style={styles.addCategoryRow}>
                      <TextInput
                        value={newCategoryName}
                        onChangeText={setNewCategoryName}
                        placeholder="New category name"
                        placeholderTextColor={colors.mutedText}
                        editable={!addingCategory}
                        returnKeyType="done"
                        onSubmitEditing={() => void addCategory()}
                        style={[styles.categoryInput, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]}
                      />
                      <Pressable
                        accessibilityRole="button"
                        disabled={addingCategory || !newCategoryName.trim()}
                        onPress={() => void addCategory()}
                        style={[styles.addCategoryButton, { backgroundColor: colors.primary, opacity: addingCategory || !newCategoryName.trim() ? 0.55 : 1 }]}
                      >
                        {addingCategory ? <ActivityIndicator color={colors.onPrimary} size="small" /> : <Text style={{ color: colors.onPrimary, fontSize: 12, fontWeight: '800' }}>Add</Text>}
                      </Pressable>
                    </View>
                    <Text style={[styles.subtitle, { color: colors.mutedText }]}>Choose an icon</Text>
                    <View style={styles.categoryIconChoices}>
                      {ICON_OPTIONS.filter(option => option.group === 'Vehicles').map(option => {
                        const selected = newCategoryIcon === option.key;
                        return (
                          <Pressable
                            key={option.key}
                            accessibilityRole="radio"
                            accessibilityLabel={option.label}
                            accessibilityState={{ checked: selected }}
                            disabled={addingCategory}
                            onPress={() => setNewCategoryIcon(option.key)}
                            style={[styles.categoryIconChoice, { backgroundColor: selected ? colors.primary : colors.background, borderColor: selected ? colors.primary : colors.border }]}
                          >
                            <Text style={{ fontSize: 18 }}>{option.emoji}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : null}
                {categoriesQuery.error ? <Text style={{ color: colors.danger, fontSize: 11 }}>Couldn't load saved categories.</Text> : null}
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>Make / model</Text>
                <TextInput value={model} onChangeText={setModel} placeholder="e.g. Swift, Activa" placeholderTextColor={colors.mutedText} style={[styles.input, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} />
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>Customer</Text>
                <View style={styles.choices}>
                  <Pressable onPress={() => setCustomerId(null)} style={[styles.choice, { backgroundColor: !customerId ? colors.primary : colors.background, borderColor: colors.border }]}>
                    <Text style={{ color: !customerId ? colors.onPrimary : colors.text, fontSize: 12 }}>None</Text>
                  </Pressable>
                  {(customersQuery.data ?? []).map(customer => (
                    <Pressable key={customer.id} onPress={() => setCustomerId(customer.id)} style={[styles.choice, { backgroundColor: customerId === customer.id ? colors.primary : colors.background, borderColor: colors.border }]}>
                      <Text style={{ color: customerId === customer.id ? colors.onPrimary : colors.text, fontSize: 12 }}>{'C-' + String(customer.customer_number).padStart(4, '0') + ' · ' + customer.name}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>Notes (optional)</Text>
                <TextInput value={notes} onChangeText={setNotes} multiline maxLength={500} placeholder="Optional details" placeholderTextColor={colors.mutedText} style={[styles.input, styles.notesInput, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]} />
              </View>
            </ScrollView>
            <Pressable accessibilityRole="button" disabled={save.isPending} onPress={() => save.mutate()} style={[styles.saveButton, { backgroundColor: colors.primary, opacity: save.isPending ? 0.6 : 1 }]}>
              {save.isPending ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={[styles.addButtonText, { color: colors.onPrimary }]}>{editing ? 'Save changes' : 'Save vehicle'}</Text>}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={Boolean(dialog)} transparent animationType="fade" onRequestClose={() => { if (!dialogBusy) setDialog(null); }}>
        <View style={styles.dialogBackdrop}>
          <View style={[styles.dialog, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{dialog?.title}</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>{dialog?.message}</Text>
            <View style={styles.dialogActions}>
              <Pressable disabled={dialogBusy} onPress={() => setDialog(null)} style={[styles.dialogButton, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{dialog?.confirmLabel ? 'Cancel' : 'Okay'}</Text>
              </Pressable>
              {dialog?.confirmLabel ? <Pressable disabled={dialogBusy} onPress={() => void runDialogAction()} style={[styles.dialogButton, { backgroundColor: dialog.destructive ? colors.danger : colors.primary, borderColor: dialog.destructive ? colors.danger : colors.primary }]}>
                {dialogBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{dialog.confirmLabel}</Text>}
              </Pressable> : null}
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 13 },
  loading: { width: '100%', alignItems: 'center', justifyContent: 'center', paddingVertical: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 3 },
  title: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17 },
  addButton: { minHeight: 44, borderRadius: 11, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  addButtonText: { fontSize: 13, fontWeight: '800' },
  searchBox: { minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 9 },
  searchInput: { flex: 1, minHeight: 46, fontSize: 14 },
  listToggle: { flexDirection: 'row', borderWidth: 1, borderRadius: 11, padding: 3, gap: 3 },
  listToggleButton: { flex: 1, minHeight: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  count: { fontSize: 12, fontWeight: '700', marginTop: 1 },
  categorySummary: { borderWidth: 1, borderRadius: 11, padding: 11, flexDirection: 'row', alignItems: 'center', gap: 10 },
  manageCategoriesButton: { minHeight: 34, borderWidth: 1, borderRadius: 8, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center' },
  categoryManagerBackdrop: { flex: 1, backgroundColor: '#00000088', alignItems: 'center', justifyContent: 'center', padding: 22 },
  categoryManagerModal: { width: '100%', maxWidth: 430, maxHeight: '82%', borderWidth: 1, borderRadius: 16, padding: 16, gap: 14 },
  categoryManagerRow: { minHeight: 48, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  categoryManagerName: { flex: 1, fontSize: 13, fontWeight: '700' },
  categoryManagerActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  vehicleCard: { borderWidth: 1, borderRadius: 11, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 11, flexWrap: 'wrap' },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  vehicleName: { fontSize: 12, fontWeight: '700' },
  note: { fontSize: 12, lineHeight: 17 },
  actions: { alignItems: 'flex-end', gap: 12, paddingLeft: 4 },
  emptyCard: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 18, gap: 9, alignItems: 'flex-start', marginTop: 5 },
  emptyIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptyAction: { minHeight: 44, borderRadius: 10, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', marginTop: 3 },
  history: { width: '100%', gap: 6 },
  historyRow: { paddingVertical: 6, borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  modalBackdrop: { flex: 1, backgroundColor: 'transparent', justifyContent: 'flex-end' },
  modal: { maxHeight: '88%', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, padding: 16, gap: 17 },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  modalTitle: { fontSize: 19, fontWeight: '800' },
  field: { gap: 7 },
  label: { fontSize: 13, fontWeight: '800' },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, fontSize: 15 },
  notesInput: { minHeight: 90, paddingTop: 12, textAlignVertical: 'top' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  addCategoryChoice: { width: 30, height: 30, borderWidth: 1, borderStyle: 'dashed', borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  addCategoryForm: { gap: 8 },
  addCategoryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoryIconChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  categoryIconChoice: { width: 36, height: 36, borderWidth: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  categoryInput: { flex: 1, minHeight: 42, borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, fontSize: 13 },
  addCategoryButton: { minWidth: 64, minHeight: 42, borderRadius: 9, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  choice: { minHeight: 30, borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5, justifyContent: 'center' },
  saveButton: { minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dialogBackdrop: { flex: 1, backgroundColor: '#00000088', justifyContent: 'center', padding: 24 },
  dialog: { borderWidth: 1, borderRadius: 18, padding: 18, gap: 13 },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 9, marginTop: 4 },
  dialogButton: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' },
});
