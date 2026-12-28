import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { defaultVehicleIcon, getIconEmoji } from '@/constants/icons';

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
  const [showVehiclePicker, setShowVehiclePicker] = useState(false);
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [vehicleSearch, setVehicleSearch] = useState('');
  const [customAmount, setCustomAmount] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  const availableCategories = useMemo(
    () => [...new Set((servicesQuery.data ?? []).flatMap((service) => service.vehicle_categories ?? []))],
    [servicesQuery.data],
  );
  const categoryServices = useMemo(
    () => (servicesQuery.data ?? []).filter((service) => service.vehicle_categories?.includes(category)),
    [category, servicesQuery.data],
  );
  const selectedVehicle = useMemo(() => (vehiclesQuery.data ?? []).find((vehicle) => vehicle.id === vehicleId) ?? null, [vehicleId, vehiclesQuery.data]);
  const selectedCustomer = useMemo(() => (customersQuery.data ?? []).find((customer) => customer.id === customerId) ?? null, [customerId, customersQuery.data]);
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
    return (vehiclesQuery.data ?? []).filter((vehicle) => (!vehicle.vehicle_category || vehicle.vehicle_category === category) &&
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

  const chooseCategory = (next: string) => {
    setCategory(next);
    setVehicleId(null);
    setServiceId(null);
    setErrorMessage(null);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[styles.container, { backgroundColor: colors.background }]} refreshControl={<RefreshControl refreshing={(servicesQuery.isRefetching || categoryIconsQuery.isRefetching) && !servicesQuery.isPending} onRefresh={() => void Promise.all([servicesQuery.refetch(), categoryIconsQuery.refetch()])} tintColor={colors.primary} colors={[colors.primary]}
            progressBackgroundColor={colors.surface} />}>
        <View style={styles.navigationHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => route        <View style={styles.plateCard}>
          <View style={styles.plateCountry}><Text style={styles.plateCountryText}>IND</Text></View>
          <TextInput value={registrationNumber} onChangeText={(value) => { setRegistrationNumber(value.toUpperCase()); if (value.trim()) setVehicleId(null); }} autoCapitalize="characters" placeholder="ENTER NUMBER" placeholderTextColor="#858B95" style={styles.plateInput}/>
        </View>
        {selectedVehicle ? <View style={styles.inlineMeta}>
          <Text numberOfLines={1} style={[styles.inlineMetaText, { color: colors.text }]}><Text style={{ fontWeight: '800' }}>Saved vehicle</Text>{' · '}{selectedVehicle.make_model || 'Vehicle'}{' · '}{'V-' + String(selectedVehicle.vehicle_number).padStart(4, '0')}</Text>
          <Pressable onPress={() => { setVehicleId(null); setShowVehiclePicker(true); }}><Text style={styles.actionText}>Change</Text></Pressable>
        </View> : <>
          <View style={styles.suggestionRow}>
            {filteredVehicles.slice(0, 2).map((v) => <Pressable key={v.id} onPress={() => { setVehicleId(v.id); setRegistrationNumber(''); if (v.vehicle_category) setCategory(v.vehicle_category); if (v.customer_id) setCustomerId(v.customer_id); }} style={[styles.suggestion, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text numberOfLines={1} style={[styles.suggestionText, { color: colors.text }]}>{v.registration_number || v.make_model || ('V-' + String(v.vehicle_number).padStart(4, '0'))}</Text></Pressable>)}
            <Pressable onPress={() => { setRegistrationNumber(''); setVehicleId(null); }} style={[styles.suggestion, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.suggestionText, { color: colors.text }]}>No plate</Text></Pressable>
          </View>
          <Pressable onPress={() => setShowVehiclePicker((open) => !open)}><Text style={styles.actionText}>{showVehiclePicker ? 'Hide saved vehicles' : 'Search saved vehicles'}</Text></Pressable>
          {showVehiclePicker ? <>
            <TextInput value={vehicleSearch} onChangeText={setVehicleSearch} placeholder="Search vehicle no., registration or model" placeholderTextColor={colors.mutedText} style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}/>
            <View style={styles.pickerResults}>{filteredVehicles.map((v) => <Pressable key={v.id} onPress={() => { setVehicleId(v.id); setRegistrationNumber(''); if (v.vehicle_category) setCategory(v.vehicle_category); if (v.customer_id) setCustomerId(v.customer_id); setShowVehiclePicker(false); setVehicleSearch(''); }} style={[styles.pickerOption, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.pickerText, { color: colors.text }]}>{v.registration_number || v.make_model || 'Saved vehicle'} · V-{String(v.vehicle_number).padStart(4, '0')}</Text></Pressable>)}</View>
          </> : null}
        </>}
        <View style={styles.choices}>
          {availableCategories.map((item) => {
            const selected = item === category;
            return <Pressable key={item} onPress={() => chooseCategory(item)} accessibilityRole="radio" accessibilityState={{ checked: selected }} style={[styles.category, { backgroundColor: selected ? colors.primary + '12' : colors.surface, borderColor: selected ? colors.primary : colors.border }]}><Text style={{ color: selected ? colors.primary : colors.text, fontWeight: '700' }}>{categoryLabel(item)}</Text></Pressable>;
          })}
        </View>
rOption, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.primary, fontWeight: '800' }}>＋ Add customer</Text>
          </Pressable>
        </View>
        {customersQuery.error ? <Text style={{ color: colors.danger, fontSize: 11 }}>Couldn't load customers. You can still save this as a walk-in wash.</Text> : null}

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
                {service.vehicle_categories.includes('car') ? (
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

        <Pressable onPress={() => setShowCustomerPicker((open) => !open)} style={[styles.customerRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text numberOfLines={1} style={[styles.customerText, { color: colors.text }]}>{selectedCustomer ? selectedCustomer.name + (selectedCustomer.phone ? ' · ' + selectedCustomer.phone : '') : 'Walk-in customer'}</Text>
          <Text style={styles.actionText}>{selectedCustomer ? 'Change' : 'Add'}</Text>
        </Pressable>
        {showCustomerPicker ? <>
          <TextInput value={customerSearch} onChangeText={setCustomerSearch} placeholder="Search customer no., name or phone" placeholderTextColor={colors.mutedText} style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface }]}/>
          <View style={styles.pickerResults}>
            <Pressable onPress={() => { setCustomerId(null); setShowCustomerPicker(false); }} style={[styles.pickerOption, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.pickerText, { color: colors.text }]}>Walk-in customer</Text></Pressable>
            {filteredCustomers.map((customer) => <Pressable key={customer.id} onPress={() => { setCustomerId(customer.id); setCustomerSearch(''); setShowCustomerPicker(false); }} style={[styles.pickerOption, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={[styles.pickerText, { color: colors.text }]}>{customer.name} · C-{String(customer.customer_number).padStart(4, '0')}</Text></Pressable>)}
            <Pressable onPress={() => router.push('/(tabs)/customers')} style={[styles.pickerOption, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={styles.actionText}>＋ Add customer</Text></Pressable>
          </View>
        </> : null}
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
                  styles.statusOption,
                  { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border },
                ]}
              >
                <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700' }}>{option.label}</Text>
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
        {errorMessage ? <Text style={{ color: colors.danger }}>{errorMessage}</Text> : null}
      </ScrollView>
      <View style={[styles.stickyFooter, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        <View style={styles.footerSummary}>
          <Text numberOfLines={1} style={[styles.footerCaption, { color: colors.mutedText }]}>{selectedService ? selectedService.name + (paymentReceived ? ' · paid by ' + paymentMethod.toUpperCase() : '') : 'No service selected'}</Text>
          <Text style={[styles.footerAmount, { color: colors.text }]}>₹{(customAmount.trim() ? Number(customAmount) : Number(selectedService?.price ?? 0)).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</Text>
          <Pressable onPress={() => { if (selectedService) setCustomAmount(String(selectedService.price)); }}><Text style={styles.actionText}>Edit</Text></Pressable>
        </View>
        <Pressable disabled={!selectedService || saveMutation.isPending} onPress={() => { setErrorMessage(null); saveMutation.mutate(); }} style={[styles.submit, { backgroundColor: colors.primary, opacity: !selectedService || saveMutation.isPending ? 0.5 : 1 }]}>
          {saveMutation.isPending ? <ActivityIndicator color={colors.onPrimary}/> : <Text style={{ color: colors.onPrimary, fontWeight: '800', fontSize: 16 }}>Save wash</Text>}
        </Pressable>
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 12, gap: 10, paddingBottom: 18 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  headerTitle: { fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { fontSize: 11, lineHeight: 15 },
  label: { fontSize: 14, fontWeight: '800', marginTop: 3 },
  choices: { flexDirection: 'row', gap: 8 },
  category: { flex: 1, minHeight: 46, borderWidth: 1.5, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  detailsToggle: { borderWidth: 1, borderRadius: 12, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  detailsCard: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 9 },
  serviceHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  statusChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pickerResults: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  pickerOption: { minHeight: 40, borderWidth: 1, borderRadius: 11, paddingHorizontal: 11, paddingVertical: 7, justifyContent: 'center', gap: 2 },
  paymentSection: { borderWidth: 0, borderRadius: 12, padding: 0, gap: 9, backgroundColor: 'transparent' },
  statusOption: { minWidth: 82, flex: 1, minHeight: 44, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  service: { borderWidth: 1.5, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  serviceVehicleIcon: { width: 34, height: 34, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  serviceVehicleEmoji: { fontSize: 18 },
  serviceName: { fontSize: 14, fontWeight: '700' },
  selectedSummary: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  total: { fontSize: 22, fontWeight: '800', marginTop: 2 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, fontSize: 15 },
  notes: { minHeight: 76, textAlignVertical: 'top', paddingTop: 12 },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 11, padding: 15, gap: 7 },
  submit: { minHeight: 54, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginTop: 5 },
  plateCard: { height: 76, borderWidth: 1.5, borderColor: '#152033', borderRadius: 13, overflow: 'hidden', flexDirection: 'row', backgroundColor: '#FFFFFF' },
  plateCountry: { width: 50, backgroundColor: '#1749A2', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 8 },
  plateCountryText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  plateInput: { flex: 1, textAlign: 'center', fontSize: 24, letterSpacing: 3, fontWeight: '900', color: '#182234', paddingHorizontal: 8 },
  suggestionRow: { flexDirection: 'row', gap: 7 },
  suggestion: { flex: 1, minWidth: 0, minHeight: 42, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 },
  suggestionText: { fontSize: 12, fontWeight: '700' },
  inlineMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 28 },
  inlineMetaText: { flex: 1, fontSize: 12 },
  actionText: { color: '#0868C9', fontWeight: '800', fontSize: 13 },
  customerRow: { minHeight: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  customerText: { flex: 1, fontSize: 13, fontWeight: '600' },
  pickerText: { fontSize: 12, fontWeight: '600' },
  stickyFooter: { borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12 },
  footerSummary: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 42 },
  footerCaption: { flex: 1, fontSize: 12 },
  footerAmount: { fontSize: 23, fontWeight: '900' },
});
