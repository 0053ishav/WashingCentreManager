import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { ICON_OPTIONS, defaultVehicleIcon, getIconEmoji } from '@/constants/icons';
import { ContactPicker } from '@/components/ContactPicker';

type Service = {
  id: string;
  name: string;
  vehicle_categories: string[];
  car_sizes: string[];
  car_colors: string[];
  description: string | null;
  price: number;
  icon_key: string;
};

function categoryLabel(value: string) {
  return value.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

function normalizeCategoryKey(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

export default function NewWashScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;

  useEffect(() => {
    if (activeMembership?.role === 'viewer') router.replace('/(tabs)');
  }, [activeMembership?.role, router]);

  const [category, setCategory] = useState('car');
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [status, setStatus] = useState<'pending' | 'in_progress' | 'completed' | 'cancelled'>('pending');
  const [paymentReceived, setPaymentReceived] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card' | 'other'>('cash');
  const [notes, setNotes] = useState('');
  const [vehicleDetailsExpanded, setVehicleDetailsExpanded] = useState(false);
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [customAmount, setCustomAmount] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [vehicleDropdownOpen, setVehicleDropdownOpen] = useState(false);
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [addVehicleExpanded, setAddVehicleExpanded] = useState(false);
  const [addCustomerExpanded, setAddCustomerExpanded] = useState(false);
  const [newVehicleModel, setNewVehicleModel] = useState('');
  const [newVehicleCategory, setNewVehicleCategory] = useState('car');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [contactPickerVisible, setContactPickerVisible] = useState(false);
  const [inlineSaving, setInlineSaving] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('car-front');
  const [showAddCategoryForm, setShowAddCategoryForm] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);

  const servicesQuery = useQuery({
    queryKey: ['wash-services', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wash_services')
        .select('id, name, vehicle_categories, car_sizes, car_colors, description, price, icon_key')
        .eq('workspace_id', workspaceId!)
        .is('archived_at', null)
        .order('name');
      if (error) throw error;
      return (data ?? []) as Service[];
    },
  });

  const customersQuery = useQuery({
    queryKey: ['customers', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('customers')
        .select('id, customer_number, name, phone').eq('workspace_id', workspaceId!)
        .is('archived_at', null).order('name').limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });

  const vehiclesQuery = useQuery({
    queryKey: ['vehicles', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('vehicles')
        .select('id, vehicle_number, registration_number, vehicle_category, make_model, customer_id')
        .eq('workspace_id', workspaceId!).is('archived_at', null)
        .order('created_at', { ascending: false }).limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });

  const vehicleCategoriesQuery = useQuery({
    queryKey: ['workspace-vehicle-categories', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('workspace_vehicle_categories')
        .select('category_key, icon_key').eq('workspace_id', workspaceId!).order('category_key');
      if (error) throw error;
      return data ?? [];
    },
  });
  const categoryIcons = useMemo(
    () => Object.fromEntries((vehicleCategoriesQuery.data ?? []).map((item) => [item.category_key, item.icon_key])) as Record<string, string>,
    [vehicleCategoriesQuery.data],
  );

  // Workspace categories are the source of truth. Include service categories as a
  // compatibility fallback so older workspaces remain usable until categories are seeded.
  const availableCategories = useMemo(() => {
    const values = [
      ...(vehicleCategoriesQuery.data ?? []).map((item) => item.category_key),
      ...(servicesQuery.data ?? []).flatMap((service) => service.vehicle_categories ?? []),
      'car', 'bike', 'other',
    ];
    const unique = new Map<string, string>();
    for (const value of values) {
      const key = normalizeCategoryKey(value);
      if (key && !unique.has(key)) unique.set(key, key);
    }
    return [...unique.values()];
  }, [vehicleCategoriesQuery.data, servicesQuery.data]);
  const categoryServices = useMemo(
    () => (servicesQuery.data ?? []).filter((service) =>
      service.vehicle_categories?.some((serviceCategory) => normalizeCategoryKey(serviceCategory) === category)),
    [category, servicesQuery.data],
  );
  const selectedService = useMemo(
    () => categoryServices.find((service) => service.id === serviceId) ?? null,
    [categoryServices, serviceId],
  );
  const filteredCustomers = useMemo(() => {
    const search = customerSearch.trim().toLowerCase();
    return (customersQuery.data ?? []).filter((customer) => !search || ('C-' + String(customer.customer_number).padStart(4, '0')).toLowerCase().includes(search) || customer.name.toLowerCase().includes(search) || (customer.phone ?? '').includes(search)).slice(0, 8);
  }, [customerSearch, customersQuery.data]);
  const filteredVehicles = useMemo(() => {
    const search = vehicleSearch.trim().toLowerCase();
    return (vehiclesQuery.data ?? []).filter((vehicle) => (!vehicle.vehicle_category || normalizeCategoryKey(vehicle.vehicle_category) === category) &&
      (!search || ('V-' + String(vehicle.vehicle_number).padStart(4, '0')).toLowerCase().includes(search) || (vehicle.registration_number ?? '').toLowerCase().includes(search) || (vehicle.make_model ?? '').toLowerCase().includes(search))).slice(0, 8);
  }, [category, vehicleSearch, vehiclesQuery.data]);

  useEffect(() => {
    if (availableCategories.length && !availableCategories.includes(category)) {
      setCategory(availableCategories[0]);
      setServiceId(null);
    }
  }, [availableCategories, category]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!workspaceId || !selectedService) throw new Error('Select a service before saving.');
      const finalAmount = customAmount.trim() ? Number(customAmount) : Number(selectedService.price);
      if (!Number.isFinite(finalAmount) || finalAmount < 0) throw new Error('Enter a valid wash amount.');
      const { data: washRecordId, error } = await supabase.rpc('create_wash_with_vehicle', {
        p_workspace_id: workspaceId,
        p_wash_service_id: selectedService.id,
        p_vehicle_category: category,
        p_notes: notes.trim() || null,
        p_registration_number: registrationNumber.trim() || null,
        p_customer_id: customerId,
        p_vehicle_id: vehicleId,
      });
      if (error) throw error;
      if (!washRecordId) throw new Error('Wash was created but its ID was not returned.');
      if (finalAmount !== Number(selectedService.price)) {
        const { error: amountError } = await supabase.from('wash_records').update({ price: finalAmount }).eq('id', washRecordId).eq('workspace_id', workspaceId);
        if (amountError) throw amountError;
      }

      if (status !== 'pending') {
        const { error: statusError } = await supabase
          .from('wash_records')
          .update({ status, completed_at: status === 'completed' ? new Date().toISOString() : null })
          .eq('id', washRecordId)
          .eq('workspace_id', workspaceId);
        if (statusError) throw statusError;
      }

      let paymentError: string | null = null;
      if (paymentReceived && status !== 'cancelled' && finalAmount > 0) {
        const { error: insertPaymentError } = await supabase.from('payments').insert({
          workspace_id: workspaceId,
          wash_record_id: washRecordId,
          amount: finalAmount,
          payment_method: paymentMethod,
        });
        if (insertPaymentError) paymentError = insertPaymentError.message;
      }
      return { id: washRecordId as string, paymentError };
    },
    onSuccess: async ({ id: washRecordId, paymentError }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['home-dashboard', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['wash-history', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['financial-data', workspaceId] }),
      ]);
      if (paymentError) Alert.alert('Wash saved, payment not recorded', paymentError + ' You can record the payment from Wash History.');
      router.replace('/(tabs)/washes');
    },
    onError: (error) => setErrorMessage(error instanceof Error ? error.message : 'Could not save this wash.'),
  });

  const addCustomer = async () => {
    const name = newCustomerName.trim();
    if (!name || !workspaceId) { setErrorMessage('Enter a customer name first.'); return; }
    setInlineSaving(true);
    try {
      const { data, error } = await supabase.from('customers').insert({ workspace_id: workspaceId, name, phone: newCustomerPhone.trim() || null }).select('id').single();
      if (error) throw error;
      setCustomerId(data.id);
      setNewCustomerName('');
      setNewCustomerPhone('');
      setAddCustomerExpanded(false);
      await queryClient.invalidateQueries({ queryKey: ['customers', workspaceId] });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not add customer.');
    } finally { setInlineSaving(false); }
  };

  const addVehicle = async () => {
    if (!workspaceId) return;
    setInlineSaving(true);
    try {
      const { data, error } = await supabase.from('vehicles').insert({
        workspace_id: workspaceId,
        registration_number: registrationNumber.trim() || null,
        vehicle_category: newVehicleCategory,
        make_model: newVehicleModel.trim() || null,
        customer_id: customerId,
      }).select('id').single();
      if (error) throw error;
      setVehicleId(data.id);
      setCategory(newVehicleCategory);
      setNewVehicleModel('');
      setAddVehicleExpanded(false);
      await queryClient.invalidateQueries({ queryKey: ['vehicles', workspaceId] });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not add vehicle.');
    } finally { setInlineSaving(false); }
  };

  const chooseCategory = (next: string) => {
    setCategory(next);
    setVehicleId(null);
    setServiceId(null);
    setErrorMessage(null);
  };

  const addCategory = async () => {
    const categoryKey = normalizeCategoryKey(newCategoryName);
    if (!categoryKey) {
      setErrorMessage('Enter a category name first.');
      return;
    }
    if (availableCategories.some(value => normalizeCategoryKey(value) === categoryKey)) {
      setErrorMessage('That vehicle category already exists.');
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
      setVehicleId(null);
      setServiceId(null);
      setNewCategoryName('');
      setNewCategoryIcon('car-front');
      setShowAddCategoryForm(false);
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: ['workspace-vehicle-categories', workspaceId] });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not add vehicle category.');
    } finally {
      setAddingCategory(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[styles.container, { backgroundColor: colors.background }]} refreshControl={<RefreshControl refreshing={(servicesQuery.isRefetching || vehicleCategoriesQuery.isRefetching) && !servicesQuery.isPending} onRefresh={() => void Promise.all([servicesQuery.refetch(), vehicleCategoriesQuery.refetch()])} tintColor={colors.primary} colors={[colors.primary]}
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
          <Text style={[styles.headerTitle, { color: colors.text }]}>New wash</Text>
        </View>
        <View style={styles.plateCard}>
          <View style={styles.plateCountry}>
            <Text style={styles.plateCountryText}>IND</Text>
          </View>
          <TextInput
            value={registrationNumber}
            onChangeText={(value) => { setRegistrationNumber(value.toUpperCase()); if (value.trim()) setVehicleId(null); }}
            autoCapitalize="characters"
            placeholder="HR05 AB 1234"
            placeholderTextColor="#858B95"
            accessibilityLabel="Vehicle registration number"
            style={styles.plateInput}
          />
        </View>

        <View style={styles.vehiclePickerArea}>
          <Pressable
            onPress={() => { setVehicleDropdownOpen(v => !v); setAddVehicleExpanded(false); }}
            accessibilityRole="button"
            accessibilityLabel="Select an existing vehicle"
            style={[styles.vehiclePickerButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>
              {vehicleDropdownOpen ? 'Close' : vehicleId ? 'Change saved vehicle' : 'Select existing vehicle'}
            </Text>
          </Pressable>
          {vehicleId ? (
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>
              {(vehiclesQuery.data ?? []).find(v => v.id === vehicleId)?.make_model || 'Saved vehicle linked'}
            </Text>
          ) : null}
          {vehicleDropdownOpen ? <View style={[styles.dropdownPanel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <TextInput value={vehicleSearch} onChangeText={setVehicleSearch} placeholder="Search vehicle no., registration or model" placeholderTextColor={colors.mutedText}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]} />
            {filteredVehicles.map(v => <Pressable key={v.id} onPress={() => {
              setVehicleId(v.id);
              if (v.vehicle_category) setCategory(normalizeCategoryKey(v.vehicle_category));
              setRegistrationNumber(v.registration_number ?? '');
              if (v.customer_id) setCustomerId(v.customer_id);
              setVehicleSearch('');
              setVehicleDropdownOpen(false);
            }} style={[styles.dropdownOption, { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '900' }}>{'V-' + String(v.vehicle_number).padStart(4, '0')}</Text>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{v.registration_number || 'No registration'} · {v.make_model || categoryLabel(v.vehicle_category ?? 'vehicle')}</Text>
            </Pressable>)}
            {!filteredVehicles.length ? <Text style={[styles.subtitle, { color: colors.mutedText, padding: 8 }]}>No matching saved vehicles.</Text> : null}
            <Pressable onPress={() => { setVehicleId(null); setNewVehicleCategory(category); setAddVehicleExpanded(true); setVehicleDropdownOpen(false); }} style={[styles.addInlineAction, { borderTopColor: colors.border }]}>
              <Text style={{ color: colors.primary, fontWeight: '800' }}>＋ Add details for this vehicle</Text>
            </Pressable>
          </View> : null}
          {addVehicleExpanded ? <View style={[styles.inlineForm, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.label, { color: colors.text }]}>Vehicle details</Text>
            <TextInput value={newVehicleModel} onChangeText={setNewVehicleModel} placeholder="Make / model (optional)" placeholderTextColor={colors.mutedText}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]} />
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Vehicle category</Text>
            <View style={styles.choices}>
              {availableCategories.map(item => <Pressable key={item} onPress={() => setNewVehicleCategory(item)}
                style={[styles.categoryChoice, { backgroundColor: newVehicleCategory === item ? colors.primary : colors.background, borderColor: newVehicleCategory === item ? colors.primary : colors.border }]}>
                <Text style={{ color: newVehicleCategory === item ? colors.onPrimary : colors.text, fontSize: 12, fontWeight: '700' }}>{categoryLabel(item)}</Text>
              </Pressable>)}
            </View>
            <Pressable disabled={inlineSaving} onPress={() => void addVehicle()} style={[styles.inlineSave, { backgroundColor: colors.primary, opacity: inlineSaving ? 0.6 : 1 }]}>
              {inlineSaving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>Save vehicle details</Text>}
            </Pressable>
          </View> : null}
          {vehiclesQuery.error ? <Text style={{ color: colors.danger, fontSize: 11 }}>Could not load saved vehicles. You can enter a registration number instead.</Text> : null}
        </View>

        <View style={{ gap: 8 }}>
          <Text style={[styles.label, { color: colors.text }]}>Customer</Text>
          <View style={styles.customerModeChoices}>
            <Pressable
              onPress={() => { setCustomerId(null); setCustomerDropdownOpen(false); setAddCustomerExpanded(false); setCustomerSearch(''); }}
              accessibilityRole="button"
              accessibilityState={{ selected: !customerId && !customerDropdownOpen && !addCustomerExpanded }}
              style={[styles.customerModeButton, { backgroundColor: !customerId && !customerDropdownOpen && !addCustomerExpanded ? colors.primary : colors.surface, borderColor: !customerId && !customerDropdownOpen && !addCustomerExpanded ? colors.primary : colors.border }]}
            >
              <Text style={{ color: !customerId && !customerDropdownOpen && !addCustomerExpanded ? colors.onPrimary : colors.text, fontSize: 12, fontWeight: '800' }}>Walk-in</Text>
            </Pressable>
            <Pressable
              onPress={() => { setCustomerDropdownOpen(v => !v); setAddCustomerExpanded(false); }}
              accessibilityRole="button"
              accessibilityState={{ selected: Boolean(customerId) || customerDropdownOpen }}
              style={[styles.customerModeButton, { backgroundColor: customerId || customerDropdownOpen ? colors.primary : colors.surface, borderColor: customerId || customerDropdownOpen ? colors.primary : colors.border }]}
            >
              <Text style={{ color: customerId || customerDropdownOpen ? colors.onPrimary : colors.text, fontSize: 12, fontWeight: '800' }}>Existing customer</Text>
            </Pressable>
            <Pressable
              onPress={() => { setCustomerDropdownOpen(false); setAddCustomerExpanded(v => !v); }}
              accessibilityRole="button"
              accessibilityState={{ selected: addCustomerExpanded }}
              style={[styles.customerModeButton, { backgroundColor: addCustomerExpanded ? colors.primary : colors.surface, borderColor: addCustomerExpanded ? colors.primary : colors.border }]}
            >
              <Text style={{ color: addCustomerExpanded ? colors.onPrimary : colors.text, fontSize: 12, fontWeight: '800' }}>New customer</Text>
            </Pressable>
          </View>
          {customerId ? (
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>
              Selected: {(customersQuery.data ?? []).find(customer => customer.id === customerId)?.name || 'Saved customer'}
            </Text>
          ) : null}
          {customerDropdownOpen ? <View style={[styles.dropdownPanel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <TextInput value={customerSearch} onChangeText={setCustomerSearch} placeholder="Search customer no., name or phone" placeholderTextColor={colors.mutedText}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]} />
            {filteredCustomers.map(customer => <Pressable key={customer.id} onPress={() => { setCustomerId(customer.id); setCustomerSearch(''); setCustomerDropdownOpen(false); }} style={[styles.dropdownOption, { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '900' }}>{'C-' + String(customer.customer_number).padStart(4, '0')}</Text>
              <Text style={{ color: colors.text, fontWeight: '700' }}>{customer.name}</Text>
              {customer.phone ? <Text style={{ color: colors.mutedText, fontSize: 10 }}>{customer.phone}</Text> : null}
            </Pressable>)}
            {!filteredCustomers.length ? <Text style={[styles.subtitle, { color: colors.mutedText, padding: 8 }]}>No matching customers.</Text> : null}
          </View> : null}
          {addCustomerExpanded ? <View style={[styles.inlineForm, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.label, { color: colors.text }]}>New customer details</Text>
            <TextInput value={newCustomerName} onChangeText={setNewCustomerName} placeholder="Customer name *" placeholderTextColor={colors.mutedText}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]} />
            <TextInput value={newCustomerPhone} onChangeText={setNewCustomerPhone} keyboardType="phone-pad" placeholder="Phone number (optional)" placeholderTextColor={colors.mutedText}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]} />
            <Pressable accessibilityRole="button" onPress={() => setContactPickerVisible(true)} style={[styles.contactButton, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>Select from phone contacts</Text>
            </Pressable>
            <Pressable disabled={inlineSaving} onPress={() => void addCustomer()} style={[styles.inlineSave, { backgroundColor: colors.primary, opacity: inlineSaving ? 0.6 : 1 }]}>
              {inlineSaving ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>Save customer</Text>}
            </Pressable>
          </View> : null}
          {customersQuery.error ? <Text style={{ color: colors.danger, fontSize: 11 }}>Couldn't load customers. You can still save this as a walk-in wash.</Text> : null}
        </View>

        <Text style={[styles.label, { color: colors.text }]}>1. Vehicle category</Text>
        {servicesQuery.isPending ? <ActivityIndicator color={colors.primary} /> : null}
        <View style={styles.choices}>
          {availableCategories.map((item) => {
            const selected = item === category;
            return (
              <Pressable
                key={item}
                onPress={() => chooseCategory(item)}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[
                  styles.category,
                  { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border },
                ]}
              >
                <Text style={{ fontSize: 13 }}>{getIconEmoji(categoryIcons[item] ?? defaultVehicleIcon(item))}</Text>
                <Text style={{ color: selected ? colors.onPrimary : colors.text, fontSize: 11, fontWeight: '700' }}>{categoryLabel(item)}</Text>
              </Pressable>
            );
          })}
          {activeMembership?.role === 'owner' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add vehicle category"
              onPress={() => { setShowAddCategoryForm(value => !value); setErrorMessage(null); }}
              style={[styles.addCategoryChoice, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Text style={{ color: colors.primary, fontSize: 17, fontWeight: '700' }}>＋</Text>
            </Pressable>
          ) : null}
        </View>


        <View style={styles.serviceHeading}>
          <Text style={[styles.label, { color: colors.text }]}>2. Select service</Text>
          {activeMembership?.role === 'owner' ? (
            <Pressable onPress={() => router.push('/services')}>
              <Text style={{ color: colors.primary, fontWeight: '800' }}>Manage services</Text>
            </Pressable>
          ) : null}
        </View>

        {servicesQuery.error ? <Text style={{ color: colors.danger }}>Couldn't load services.</Text> : null}
        {!servicesQuery.isPending && !servicesQuery.error && !categoryServices.length ? (
          <View style={[styles.empty, { borderColor: colors.border }]}>
            <Text style={[styles.serviceName, { color: colors.text }]}>No {categoryLabel(category).toLowerCase()} services yet</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>The workspace owner needs to add a service for this vehicle category before a wash can be recorded.</Text>
            {activeMembership?.role === 'owner' ? (
              <Pressable onPress={() => router.push('/services')}>
                <Text style={{ color: colors.primary, fontWeight: '800' }}>Add a service</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {categoryServices.map((service) => {
          const selected = service.id === serviceId;
          return (
            <Pressable
              key={service.id}
              onPress={() => { setServiceId(service.id); setErrorMessage(null); }}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={[styles.service, { backgroundColor: colors.surface, borderColor: selected ? colors.primary : colors.border }]}
            >
              <View style={[styles.serviceVehicleIcon, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Text style={styles.serviceVehicleEmoji}>{getIconEmoji(service.icon_key, '✨')}</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.serviceName, { color: colors.text }]}>{service.name}</Text>
                {service.vehicle_categories.some((value) => normalizeCategoryKey(value) === 'car') ? (
                  <Text style={[styles.subtitle, { color: colors.mutedText }]}>
                    Sizes: {service.car_sizes.length ? service.car_sizes.map(categoryLabel).join(', ') : 'All sizes'} · Colours: {service.car_colors.length ? service.car_colors.map(categoryLabel).join(', ') : 'All colours'}
                  </Text>
                ) : null}
                {service.description ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>{service.description}</Text> : null}
              </View>
              <Text style={[styles.serviceName, { color: colors.text }]}>₹{Number(service.price).toFixed(2)}</Text>
            </Pressable>
          );
        })}

        {selectedService ? (
          <View style={[styles.selectedSummary, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.label, { color: colors.text }]}>Selected: {selectedService.name}</Text>
            <Text style={[styles.total, { color: colors.text }]}>₹{Number(customAmount.trim() ? customAmount : selectedService.price).toFixed(2)}</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>You can keep the service price or enter a different amount below.</Text>
            <Text style={[styles.label, { color: colors.text }]}>Custom amount (₹, optional)</Text>
            <TextInput value={customAmount} onChangeText={setCustomAmount} keyboardType="decimal-pad" placeholder={String(selectedService.price)} placeholderTextColor={colors.mutedText}
              style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]} />
          </View>
        ) : null}

        <Text style={[styles.label, { color: colors.text }]}>3. Wash status</Text>
        <View style={styles.statusChoices}>
          {([
            { value: 'pending', label: 'Pending' },
            { value: 'in_progress', label: 'In progress' },
            { value: 'completed', label: 'Completed' },
            { value: 'cancelled', label: 'Cancelled' },
          ] as const).map((option) => {
            const selected = status === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => { setStatus(option.value); if (option.value === 'completed') setPaymentReceived(true); if (option.value === 'cancelled') setPaymentReceived(false); }}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[
                  styles.washStatusOption,
                  { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border },
                ]}
              >
                <Text style={{ color: selected ? colors.onPrimary : colors.text, fontSize: 12, fontWeight: '700' }}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.paymentSection, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={{ gap: 3 }}>
            <Text style={[styles.label, { color: colors.text }]}>4. Payment</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>
              {status === 'completed' ? 'Completed washes are marked paid automatically.' : 'Did you receive the payment now?'}
            </Text>
          </View>
          {status !== 'completed' && status !== 'cancelled' ? (
            <View style={styles.statusChoices}>
              {([{ value: false, label: 'Not paid' }, { value: true, label: 'Paid now' }] as const).map((option) => {
                const selected = paymentReceived === option.value;
                return (
                  <Pressable key={option.label} onPress={() => setPaymentReceived(option.value)} style={[styles.statusOption, { backgroundColor: selected ? colors.primary : colors.background, borderColor: selected ? colors.primary : colors.border }]}>
                    <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700' }}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {paymentReceived && status !== 'cancelled' ? (
            <>
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>Amount: ₹{Number(selectedService?.price ?? 0).toFixed(2)}</Text>
              <Text style={[styles.label, { color: colors.text }]}>Payment method</Text>
              <View style={styles.statusChoices}>
                {([{ value: 'cash', label: 'Cash' }, { value: 'upi', label: 'UPI' }, { value: 'card', label: 'Card' }, { value: 'other', label: 'Other' }] as const).map((option) => {
                  const selected = paymentMethod === option.value;
                  return (
                    <Pressable key={option.value} onPress={() => setPaymentMethod(option.value)} style={[styles.statusOption, { backgroundColor: selected ? colors.primary : colors.background, borderColor: selected ? colors.primary : colors.border }]}>
                      <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700' }}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
          {status === 'cancelled' ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>Cancelled washes cannot have a payment recorded.</Text> : null}
        </View>

        <Text style={[styles.label, { color: colors.text }]}>Notes (optional)</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholder="Any extra details"
          placeholderTextColor={colors.mutedText}
          style={[styles.input, styles.notes, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}
        />

        {errorMessage ? <Text style={{ color: colors.danger }}>{errorMessage}</Text> : null}
        <Pressable
          disabled={!selectedService || saveMutation.isPending}
          onPress={() => { setErrorMessage(null); saveMutation.mutate(); }}
          style={[styles.submit, { backgroundColor: colors.primary, opacity: !selectedService || saveMutation.isPending ? 0.5 : 1 }]}
        >
          {saveMutation.isPending ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800', fontSize: 16 }}>Save wash</Text>}
        </Pressable>
      </ScrollView>
      </KeyboardAvoidingView>
      <Modal visible={showAddCategoryForm && activeMembership?.role === 'owner'} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { if (!addingCategory) setShowAddCategoryForm(false); }}>
        <View style={styles.categoryModalBackdrop}>
          <Pressable accessibilityLabel="Close add category" accessible={false} onPress={() => { if (!addingCategory) setShowAddCategoryForm(false); }} style={StyleSheet.absoluteFill} />
          <View style={[styles.categoryModal, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.categoryModalHeader}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>Add vehicle category</Text>
                <Text style={[styles.subtitle, { color: colors.mutedText }]}>Enter a name and choose an icon.</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" disabled={addingCategory} onPress={() => setShowAddCategoryForm(false)}>
                <Text style={{ color: colors.mutedText, fontSize: 25 }}>×</Text>
              </Pressable>
            </View>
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
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Choose an icon</Text>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.categoryIconChoices}>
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
            </ScrollView>
            {errorMessage ? <Text style={{ color: colors.danger, fontSize: 12 }}>{errorMessage}</Text> : null}
            <Pressable
              accessibilityRole="button"
              disabled={addingCategory || !newCategoryName.trim()}
              onPress={() => void addCategory()}
              style={[styles.addCategoryButton, styles.categoryModalSubmit, { backgroundColor: colors.primary, opacity: addingCategory || !newCategoryName.trim() ? 0.55 : 1 }]}
            >
              {addingCategory ? <ActivityIndicator color={colors.onPrimary} size="small" /> : <Text style={{ color: colors.onPrimary, fontSize: 13, fontWeight: '800' }}>Add category</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>
      <ContactPicker
        visible={contactPickerVisible}
        onClose={() => setContactPickerVisible(false)}
        onSelect={({ name: contactName, phone }) => {
          setNewCustomerName(contactName);
          setNewCustomerPhone(phone);
          setAddCustomerExpanded(true);
          setCustomerDropdownOpen(false);
          setCustomerId(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 14, paddingBottom: 36 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  headerTitle: { fontSize: 24, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17 },
  label: { fontSize: 14, fontWeight: '800' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  categoryChoice: { minHeight: 36, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  category: { minHeight: 30, borderWidth: 1, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5 },
  addCategoryChoice: { width: 30, height: 30, borderWidth: 1, borderStyle: 'dashed', borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  categoryIconChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingBottom: 4 },
  categoryIconChoice: { width: 36, height: 36, borderWidth: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  categoryInput: { flex: 1, minHeight: 42, borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, fontSize: 13 },
  addCategoryButton: { minWidth: 64, minHeight: 42, borderRadius: 9, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  categoryModalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  categoryModal: { width: '100%', maxWidth: 420, maxHeight: '82%', borderRadius: 13, borderWidth: 1, padding: 18, gap: 12 },
  categoryModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  categoryModalSubmit: { width: '100%', minHeight: 48, marginTop: 2 },
  plateCard: { height: 76, borderWidth: 1.5, borderColor: '#172033', borderRadius: 13, overflow: 'hidden', flexDirection: 'row', backgroundColor: '#FFFFFF', marginBottom: 2 },
  plateCountry: { width: 48, backgroundColor: '#1749A2', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 7 },
  plateCountryText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  plateInput: { flex: 1, textAlign: 'center', fontSize: 22, letterSpacing: 2.5, fontWeight: '900', color: '#172033', paddingHorizontal: 8 },
  serviceHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  statusChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pickerResults: { gap: 6 },
  vehiclePickerArea: { alignItems: 'stretch', gap: 5, marginTop: -7, marginBottom: 1 },
  vehiclePickerButton: { alignSelf: 'flex-end', minHeight: 30, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, alignItems: 'center', justifyContent: 'center' },
  customerModeChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  customerModeButton: { minHeight: 36, borderWidth: 1, borderRadius: 9, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center' },
  dropdownTrigger: { minHeight: 58, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 10 },
  dropdownTitle: { fontSize: 13, fontWeight: '800' },
  dropdownPanel: { borderWidth: 1, borderRadius: 11, padding: 9, gap: 5 },
  dropdownOption: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 6, gap: 2 },
  addInlineAction: { minHeight: 42, borderTopWidth: 1, justifyContent: 'center', paddingHorizontal: 8, marginTop: 3 },
  inlineForm: { borderWidth: 1, borderRadius: 11, padding: 11, gap: 9 },
  inlineSave: { minHeight: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  contactButton: { minHeight: 38, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  pickerOption: { minHeight: 42, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center', gap: 2 },
  paymentSection: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 10 },
  statusOption: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 13, alignItems: 'center', justifyContent: 'center' },
  washStatusOption: { minHeight: 34, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, alignItems: 'center', justifyContent: 'center' },
  service: { borderWidth: 1, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  serviceVehicleIcon: { width: 40, height: 40, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  serviceVehicleEmoji: { fontSize: 21 },
  serviceName: { fontSize: 15, fontWeight: '700' },
  selectedSummary: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 4 },
  total: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 16 },
  notes: { minHeight: 76, textAlignVertical: 'top', paddingTop: 12 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 11, padding: 15, gap: 7 },
  submit: { minHeight: 54, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
});
