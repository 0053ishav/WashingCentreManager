import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { IconPicker } from '@/components/IconPicker';
import { defaultVehicleIcon, getIconEmoji, type IconKey } from '@/constants/icons';

type Service = {
  id: string;
  name: string;
  vehicle_category: string;
  vehicle_categories: string[];
  car_sizes: string[];
  car_colors: string[];
  price: number;
  description: string | null;
  icon_key: string;
};

const DEFAULT_CATEGORIES = ['car', 'bike', 'other'];
const SIZES = [
  { value: 'small', label: 'Small' },
  { value: 'big', label: 'Big' },
];
const COLORS = [
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
  { value: 'other', label: 'Other' },
];

function categoryLabel(value: string) {
  return value.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

function normalizeCategory(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

export default function ServicesScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;

  const [name, setName] = useState('');
  const [categories, setCategories] = useState<string[]>(['car']);
  const [carSizes, setCarSizes] = useState<string[]>([]);
  const [carColors, setCarColors] = useState<string[]>([]);
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [serviceIcon, setServiceIcon] = useState<IconKey>('sparkles');
  const [categoryIcons, setCategoryIcons] = useState<Record<string, string>>({});
  const [iconPickerTarget, setIconPickerTarget] = useState<'service' | { category: string } | null>(null);
  const [iconPickerValue, setIconPickerValue] = useState<IconKey>('sparkles');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingOriginalName, setEditingOriginalName] = useState('');
  const [errorText, setErrorText] = useState<string | null>(null);

  const resetForm = () => {
    setName('');
    setCategories(['car']);
    setCarSizes([]);
    setCarColors([]);
    setPrice('');
    setDescription('');
    setServiceIcon('sparkles');
    setCategoryIcons({});
    setIconPickerTarget(null);
    setIconPickerValue('sparkles');
    setEditingId(null);
    setEditingOriginalName('');
    setErrorText(null);
  };

  const query = useQuery({
    queryKey: ['wash-services-all', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('wash_services')
        .select('id, name, vehicle_category, vehicle_categories, car_sizes, car_colors, price, description, icon_key')
        .eq('workspace_id', workspaceId!)
        .is('archived_at', null)
        .order('name');
      if (error) throw error;
      return (data ?? []) as Service[];
    },
  });

  const categoryIconsQuery = useQuery({
    queryKey: ['workspace-vehicle-category-icons', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data, error } = await supabase.from('workspace_vehicle_categories').select('category_key, icon_key').eq('workspace_id', workspaceId!);
      if (error) throw error;
      const values = [...new Set([...DEFAULT_CATEGORIES, ...(data ?? []).map((item) => normalizeCategory(item.category_key)).filter(Boolean)])];
      const icons = Object.fromEntries((data ?? []).map((item) => [normalizeCategory(item.category_key), item.icon_key])) as Record<string, string>;
      return { values, icons };
    },
  });

  const resolvedCategoryIcons = {
    ...Object.fromEntries(DEFAULT_CATEGORIES.map((category) => [category, defaultVehicleIcon(category)])),
    ...(categoryIconsQuery.data?.icons ?? {}),
    ...categoryIcons,
  };

  const availableCategories = [...new Set([
    ...(categoryIconsQuery.data?.values ?? DEFAULT_CATEGORIES),
    ...(query.data ?? []).flatMap((service) => (service.vehicle_categories ?? [service.vehicle_category]).map(normalizeCategory)),
  ])];

  const save = useMutation({
    mutationFn: async () => {
      if (!workspaceId) throw new Error('No active workspace.');
      if (!name.trim()) throw new Error('Enter a service name.');
      if (!categories.length) throw new Error('Select at least one vehicle category.');
      if (!price.trim()) throw new Error('Enter the service price.');
      const amount = Number(price);
      if (!Number.isFinite(amount) || amount < 0) throw new Error('Enter a valid price.');

      const duplicate = (query.data ?? []).find((service) => {
        if (service.id === editingId || service.name.trim().toLowerCase() !== name.trim().toLowerCase()) {
          return false;
        }

        const existingCategories = service.vehicle_categories ?? [service.vehicle_category];
        const sharedCategories = existingCategories.filter((category) => categories.includes(category));

        return sharedCategories.some((category) => {
          // Non-car categories have no size/colour dimensions.
          if (category !== 'car') return true;

          // Empty selections mean all sizes/colours, so they overlap every selection.
          const sizesOverlap =
            !service.car_sizes.length ||
            !carSizes.length ||
            service.car_sizes.some((size) => carSizes.includes(size));
          const colorsOverlap =
            !service.car_colors.length ||
            !carColors.length ||
            service.car_colors.some((color) => carColors.includes(color));

          return sizesOverlap && colorsOverlap;
        });
      });
      if (duplicate) {
        throw new Error(
          'A service with this name already exists for an overlapping vehicle selection. Change the category, size or colour, or edit the existing service.',
        );
      }

      const values = {
        name: name.trim(),
        vehicle_category: categories[0],
        vehicle_categories: categories,
        car_sizes: categories.includes('car') ? carSizes : [],
        car_colors: categories.includes('car') ? carColors : [],
        car_size: null,
        car_color: null,
        price: amount,
        description: description.trim() || null,
        icon_key: serviceIcon,
      };
      const result = editingId
        ? await supabase.from('wash_services').update(values).eq('id', editingId).eq('workspace_id', workspaceId)
        : await supabase.from('wash_services').insert({ workspace_id: workspaceId, ...values });
      if (result.error) throw result.error;
    },
    onSuccess: async () => {
      resetForm();
      await queryClient.invalidateQueries({ queryKey: ['workspace-vehicle-category-icons', workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ['wash-services-all', workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ['wash-services', workspaceId] });
    },
    onError: (error) => {
      const message =
        typeof error === 'object' &&
        error !== null &&
        'message' in error &&
        typeof error.message === 'string'
          ? error.message
          : 'Could not save service.';
      setErrorText(message);
    },
  });

  const saveCategoryIcon = useMutation({
    mutationFn: async ({ category, icon }: { category: string; icon: IconKey }) => {
      if (!workspaceId) throw new Error('No active workspace.');
      const { error } = await supabase.from('workspace_vehicle_categories').upsert({ workspace_id: workspaceId, category_key: category, icon_key: icon }, { onConflict: 'workspace_id,category_key' });
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['workspace-vehicle-category-icons', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['workspace-vehicle-categories', workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ['vehicle-form-categories', workspaceId] }),
      ]);
    },
  });

  const archive = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('wash_services')
        .update({ archived_at: new Date().toISOString() })
        .eq('id', id)
        .eq('workspace_id', workspaceId!);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['wash-services-all', workspaceId] });
      await queryClient.invalidateQueries({ queryKey: ['wash-services', workspaceId] });
    },
  });

  const toggle = (value: string, selected: string[], setter: (next: string[]) => void) => {
    setter(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  };

  const openServiceIconPicker = () => { setIconPickerValue(serviceIcon); setIconPickerTarget('service'); };
  const openVehicleIconPicker = (category: string) => { setIconPickerValue((resolvedCategoryIcons[category] ?? defaultVehicleIcon(category)) as IconKey); setIconPickerTarget({ category }); };
  const confirmIconPicker = async () => {
    if (iconPickerTarget === 'service') { setServiceIcon(iconPickerValue); setIconPickerTarget(null); return; }
    if (iconPickerTarget && typeof iconPickerTarget === 'object') {
      const category = iconPickerTarget.category;
      try {
        await saveCategoryIcon.mutateAsync({ category, icon: iconPickerValue });
        setCategoryIcons((current) => ({ ...current, [category]: iconPickerValue }));
        setIconPickerTarget(null);
      } catch (error) { setErrorText(error instanceof Error ? error.message : 'Could not save vehicle icon.'); }
    }
  };

  const renderOption = (
    value: string,
    selected: string[],
    label: string,
    onToggle: (value: string) => void,
  ) => {
    const isSelected = selected.includes(value);
    return (
      <Pressable
        key={value}
        onPress={() => onToggle(value)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: isSelected }}
        style={[
          styles.choice,
          {
            backgroundColor: isSelected ? colors.primary : colors.background,
            borderColor: isSelected ? colors.primary : colors.border,
          },
        ]}
      >
        <Text style={{ color: isSelected ? colors.onPrimary : colors.text, fontWeight: '700' }}>
          {label}
        </Text>
      </Pressable>
    );
  };

  if (activeMembership?.role !== 'owner') {
    return (
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[styles.container, { backgroundColor: colors.background }]}>
          <Text style={[styles.title, { color: colors.text }]}>Owner access required</Text>
          <Text style={{ color: colors.mutedText }}>Only workspace owners can manage wash services.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={0}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[styles.container, { backgroundColor: colors.background }]} refreshControl={<RefreshControl refreshing={(query.isRefetching || categoryIconsQuery.isRefetching) && !query.isPending} onRefresh={() => void Promise.all([query.refetch(), categoryIconsQuery.refetch()])} tintColor={colors.primary} colors={[colors.primary]}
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
          <Text style={[styles.headerTitle, { color: colors.text }]}>Wash services</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View archived services"
            onPress={() => router.push('/services/archive')}
            style={[styles.archiveLink, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.archiveIcon, { color: colors.primary }]}>▤</Text>
            <Text style={[styles.archiveLinkText, { color: colors.text }]}>Archived</Text>
          </Pressable>
        </View>
        <Text style={[styles.subtitle, { color: colors.mutedText }]}>
          One service can cover multiple vehicle categories, sizes and colours. Set one price for the service.
        </Text>

        <View style={[styles.form, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.label, { color: colors.text }]}>Service name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Full Wash"
            placeholderTextColor={colors.mutedText}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          />

          <Text style={[styles.label, { color: colors.text }]}>Service icon</Text>
          <Pressable accessibilityRole="button" onPress={openServiceIconPicker} style={[styles.iconPreview, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Text style={styles.iconPreviewEmoji}>{getIconEmoji(serviceIcon)}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Choose service icon</Text>
              <Text style={{ color: colors.mutedText, fontSize: 11 }}>Tap to change</Text>
            </View>
            <Text style={{ color: colors.primary, fontSize: 18 }}>›</Text>
          </Pressable>

          <Text style={[styles.label, { color: colors.text }]}>Vehicle categories (select all that apply)</Text>
          <View style={styles.categoryChoices}>
            {availableCategories.map((item) => {
              const selected = categories.includes(item);
              return (
                <View key={item} style={[styles.categoryChoice, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary : colors.background }]}>
                  <Pressable onPress={() => toggle(item, categories, setCategories)} accessibilityRole="checkbox" accessibilityState={{ checked: selected }} style={styles.categorySelect}>
                    <Text style={{ fontSize: 19 }}>{getIconEmoji(resolvedCategoryIcons[item] ?? defaultVehicleIcon(item))}</Text>
                    <Text style={{ color: selected ? colors.onPrimary : colors.text, fontWeight: '700', fontSize: 12 }}>{categoryLabel(item)}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={'Choose icon for ' + categoryLabel(item)} onPress={() => openVehicleIconPicker(item)} style={[styles.categoryIconEdit, { borderColor: selected ? colors.onPrimary : colors.border }]}>
                    <SymbolView name={{ ios: 'pencil', android: 'edit' }} size={14} tintColor={selected ? colors.onPrimary : colors.primary} />
                  </Pressable>
                </View>
              );
            })}
          </View>


          {categories.includes('car') ? (
            <>
              <Text style={[styles.label, { color: colors.text }]}>Applicable car sizes (optional)</Text>
              <View style={styles.choices}>
                {SIZES.map((item) => renderOption(item.value, carSizes, item.label, (value) => toggle(value, carSizes, setCarSizes)))}
              </View>
              <Text style={[styles.label, { color: colors.text }]}>Applicable car colours (optional)</Text>
              <View style={styles.choices}>
                {COLORS.map((item) => renderOption(item.value, carColors, item.label, (value) => toggle(value, carColors, setCarColors)))}
              </View>
            </>
          ) : null}

          <Text style={[styles.label, { color: colors.text }]}>Price (₹)</Text>
          <TextInput
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            placeholder="Enter actual price"
            placeholderTextColor={colors.mutedText}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          />

          <Text style={[styles.label, { color: colors.text }]}>Description (optional)</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="What's included"
            placeholderTextColor={colors.mutedText}
            style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
          />

          {errorText ? <Text style={{ color: colors.danger }}>{errorText}</Text> : null}
          <Pressable
            disabled={save.isPending}
            onPress={() => save.mutate()}
            style={[styles.submit, { backgroundColor: colors.primary, opacity: save.isPending ? 0.6 : 1 }]}
          >
            {save.isPending ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>
                {editingId ? 'Save changes' : 'Add service'}
              </Text>
            )}
          </Pressable>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Active services</Text>
          {editingId ? (
            <Pressable onPress={resetForm}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>Cancel edit</Text>
            </Pressable>
          ) : null}
        </View>

        {query.isPending ? <ActivityIndicator color={colors.primary} /> : null}
        {query.error ? <Text style={{ color: colors.danger }}>Couldn't load services.</Text> : null}
        {query.data?.map((service) => {
          const serviceCategories = service.vehicle_categories ?? [service.vehicle_category];
          const hasCarCategory = serviceCategories.includes('car');
          const sizes = service.car_sizes ?? [];
          const vehicleColors = service.car_colors ?? [];
          const colorDots: Record<string, string> = {
            white: '#F4F4F5',
            black: '#27272A',
            other: '#A1A1AA',
          };

          return (
            <View
              key={service.id}
              style={[
                styles.serviceCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.serviceCardBody}>
                <View style={styles.vehicleIconColumn}>
                  <Text style={styles.serviceIconEmoji}>{getIconEmoji(service.icon_key, '✨')}</Text>
                </View>
                <View style={styles.serviceContent}>
                  <View style={styles.serviceCardTop}>
                    <View style={styles.serviceIdentity}>
                      <Text style={[styles.serviceName, { color: colors.text }]}>{service.name}</Text>
                      {service.description ? (
                        <Text style={[styles.serviceDescription, { color: colors.mutedText }]} numberOfLines={1}>
                          {service.description}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[styles.priceAmount, { color: colors.primary }]}>
                      ₹{Number(service.price).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </Text>
                  </View>
                  <View style={styles.serviceMeta}>
                    <View style={styles.serviceChips}>
                      {serviceCategories.map((category) => (
                        <View
                          key={category}
                          style={[styles.categoryChip, { backgroundColor: colors.background, borderColor: colors.border }]}
                        >
                          <Text style={{ fontSize: 12 }}>{getIconEmoji(resolvedCategoryIcons[category] ?? defaultVehicleIcon(category))}</Text>
                          <Text style={[styles.categoryChipText, { color: colors.text }]}>
                            {categoryLabel(category)}
                          </Text>
                        </View>
                      ))}
                    </View>
                    {hasCarCategory ? (
                      <View style={styles.carOptions}>
                        <View style={styles.compactOption}>
                          <Text style={[styles.compactOptionLabel, { color: colors.mutedText }]}>Size</Text>
                          <Text style={[styles.compactOptionValue, { color: colors.text }]}>
                            {sizes.length ? sizes.map(categoryLabel).join(', ') : 'All'}
                          </Text>
                        </View>
                        <View style={styles.compactOption}>
                          <Text style={[styles.compactOptionLabel, { color: colors.mutedText }]}>Colour</Text>
                          <View style={styles.colorOptionValue}>
                            {vehicleColors.length ? (
                              vehicleColors.map((color) => (
                                <View key={color} style={styles.colorToken}>
                                  <View
                                    style={[
                                      styles.colorDot,
                                      { backgroundColor: colorDots[color] ?? '#A1A1AA', borderColor: colors.border },
                                    ]}
                                  />
                                  <Text style={[styles.compactOptionValue, { color: colors.text }]}>{categoryLabel(color)}</Text>
                                </View>
                              ))
                            ) : (
                              <Text style={[styles.compactOptionValue, { color: colors.text }]}>All</Text>
                            )}
                          </View>
                        </View>
                      </View>
                    ) : null}
                  </View>
                </View>
                <View style={styles.serviceActionColumn}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${service.name}`}
                    onPress={() => {
                      setEditingId(service.id);
                      setEditingOriginalName(service.name);
                      setName(service.name);
                      setCategories(serviceCategories);
                      setCarSizes(sizes);
                      setCarColors(vehicleColors);
                      setPrice(String(service.price));
                      setDescription(service.description ?? '');
                      setServiceIcon((service.icon_key || 'sparkles') as IconKey);
                      setErrorText(null);
                    }}
                    style={[styles.iconActionButton, { backgroundColor: colors.background, borderColor: colors.border }]}
                  >
                    <SymbolView name={{ ios: 'pencil', android: 'edit' }} size={16} tintColor={colors.primary} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Archive ${service.name}`}
                    disabled={archive.isPending}
                    onPress={() => archive.mutate(service.id)}
                    style={[styles.iconActionButton, { backgroundColor: colors.background, borderColor: colors.border, opacity: archive.isPending ? 0.5 : 1 }]}
                  >
                    <SymbolView name={{ ios: 'trash', android: 'delete' }} size={16} tintColor={colors.danger} />
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
        {!query.isPending && !query.data?.length ? (
          <Text style={[styles.subtitle, { color: colors.mutedText }]}>No services yet. Add your first service above.</Text>
        ) : null}
      </ScrollView>
      </KeyboardAvoidingView>
      <Modal visible={Boolean(iconPickerTarget)} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setIconPickerTarget(null)}>
        <View style={styles.iconModalBackdrop}>
          <Pressable accessibilityLabel="Close icon picker" accessible={false} onPress={() => setIconPickerTarget(null)} style={StyleSheet.absoluteFill} />
          <View style={[styles.iconModal, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.iconPickerHeader}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>{iconPickerTarget === 'service' ? 'Choose service icon' : `Choose ${iconPickerTarget && typeof iconPickerTarget === 'object' ? categoryLabel(iconPickerTarget.category) : 'vehicle'} icon`}</Text>
                <Text style={[styles.subtitle, { color: colors.mutedText }]}>Select an icon below.</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close icon picker" onPress={() => setIconPickerTarget(null)}><Text style={{ color: colors.mutedText, fontSize: 25 }}>×</Text></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 8 }}><IconPicker value={iconPickerValue} groups={iconPickerTarget === 'service' ? ['Services'] : ['Vehicles']} onChange={setIconPickerValue} /></ScrollView>
            <Pressable accessibilityRole="button" disabled={saveCategoryIcon.isPending} onPress={() => void confirmIconPicker()} style={[styles.submit, { backgroundColor: colors.primary, opacity: saveCategoryIcon.isPending ? 0.6 : 1 }]}>
              {saveCategoryIcon.isPending ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>Done</Text>}
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '800' },
  container: { flexGrow: 1, padding: 16, gap: 12, paddingBottom: 36 },
  navigationHeader: { flexDirection: 'row', alignItems: 'center', gap: 13, marginBottom: 2 },
  backButton: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  backIcon: { fontSize: 32, lineHeight: 34, marginTop: -4 },
  headerTitle: { fontSize: 24, fontWeight: '800', flex: 1 },
  archiveLink: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderWidth: 1, borderRadius: 10 },
  archiveIcon: { fontSize: 17, fontWeight: '800' },
  archiveLinkText: { fontSize: 12, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17 },
  form: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 9, marginTop: 6 },
  label: { fontSize: 13, fontWeight: '800' },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { minWidth: 68, paddingHorizontal: 9, borderWidth: 1, borderRadius: 8, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  iconModalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.58)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  iconModal: { width: '100%', maxWidth: 420, maxHeight: '82%', borderRadius: 13, borderWidth: 1, padding: 18, gap: 14 },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  submit: { minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '800', marginTop: 8 },
  serviceCard: { borderWidth: 1, borderRadius: 12, padding: 11, gap: 8 },
  serviceCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  serviceIdentity: { flex: 1, gap: 2 },
  serviceName: { fontSize: 16, fontWeight: '800', letterSpacing: 0.1 },
  serviceDescription: { fontSize: 11, lineHeight: 14 },
  priceAmount: { fontSize: 19, fontWeight: '900', fontVariant: ['tabular-nums'] },
  serviceCardBody: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  vehicleIconColumn: { alignItems: 'center', justifyContent: 'center', minWidth: 34 },
  serviceIconEmoji: { fontSize: 26 },
  iconPreview: { minHeight: 50, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconPreviewEmoji: { fontSize: 24 },
  categoryChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  categoryChoice: { borderWidth: 1, borderRadius: 8, flexDirection: 'row', alignItems: 'center', paddingLeft: 7, paddingRight: 4, minHeight: 34 },
  categorySelect: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 3 },
  categoryIconEdit: { marginLeft: 5, borderLeftWidth: 1, paddingLeft: 6, paddingVertical: 3, minWidth: 22, alignItems: 'center' },
  iconPickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  serviceContent: { flex: 1, minWidth: 0, gap: 7 },
  serviceActionColumn: { alignItems: 'center', justifyContent: 'center', gap: 7, paddingLeft: 2 },
  serviceMeta: { gap: 7 },
  serviceChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  categoryChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
  categoryChipText: { fontSize: 9, fontWeight: '700' },
  carOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  compactOption: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  compactOptionLabel: { fontSize: 10, fontWeight: '600' },
  compactOptionValue: { fontSize: 11, fontWeight: '700' },
  colorOptionValue: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7 },
  colorToken: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  colorDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1 },
  iconActionButton: { width: 32, height: 32, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  iconActionText: { fontSize: 20, fontWeight: '800', lineHeight: 23 },
});
