import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@clerk/expo';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';
import { AppAlert, type AppAlertConfig } from '@/components/AppAlert';

type Reminder = {
  id: string;
  workspace_id: string;
  customer_id: string;
  wash_record_id: string;
  reminder_type: 'post_visit' | 'inactive';
  scheduled_at: string;
  status: 'scheduled' | 'due' | 'contacted' | 'snoozed' | 'skipped' | 'cancelled';
  snoozed_until: string | null;
  contacted_at: string | null;
  contact_channel: 'whatsapp' | 'sms' | 'phone' | 'in_person' | null;
};

type Customer = { id: string; name: string; phone: string | null; archived_at: string | null };
type Preference = { customer_id: string; reminders_enabled: boolean; preferred_channel: 'whatsapp' | 'sms'; opted_out_at: string | null };

const FILTERS = [
  { key: 'due', label: 'Due' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'history', label: 'History' },
  { key: 'all', label: 'All' },
] as const;

function phoneForWhatsApp(value: string) {
  let digits = value.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = '91' + digits;
  return digits;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

const DEFAULT_POST_VISIT_MESSAGE = 'Thank you for visiting us for your vehicle wash!\n\nIt has been about a week, and we would be happy to make your vehicle shine again. Whenever your vehicle needs a refresh, drop by — we would love to serve you.';
const DEFAULT_INACTIVE_MESSAGE = 'We hope you are doing well. It has been a little while since your last visit, and we would love to welcome you back.\n\nBring your vehicle in whenever you are ready for a fresh, clean look. We are looking forward to seeing you again!';

type ReminderTemplates = { post_visit_message: string; inactive_message: string };

function messageFor(template: string, name: string, businessName: string, websiteUrl: string | null) {
  const configuredWebsite = websiteUrl?.trim();
  const websiteLine = configuredWebsite && /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(configuredWebsite)
    ? '\n\nExplore our services: ' + configuredWebsite
    : '';
  return ('Hello ' + name + ' 👋\n\n' + template.trim() + '\n\nWarm regards,\n' + businessName + websiteLine)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export default function RemindersScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { userId } = useAuth();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;
  const businessName = activeMembership?.workspace.name ?? 'our washing centre';
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('due');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [testPickerVisible, setTestPickerVisible] = useState(false);
  const [testCustomerId, setTestCustomerId] = useState<string | null>(null);
  const [templatesVisible, setTemplatesVisible] = useState(false);
  const [postVisitDraft, setPostVisitDraft] = useState(DEFAULT_POST_VISIT_MESSAGE);
  const [inactiveDraft, setInactiveDraft] = useState(DEFAULT_INACTIVE_MESSAGE);
  const [activeTemplateTab, setActiveTemplateTab] = useState<'post_visit' | 'inactive'>('post_visit');
  const [savingTemplates, setSavingTemplates] = useState(false);
  const [appAlert, setAppAlert] = useState<AppAlertConfig | null>(null);

  const query = useQuery({
    queryKey: ['customer-reminders', workspaceId],
    enabled: Boolean(workspaceId),
    queryFn: async () => {
      const { data: reminderRows, error: reminderError } = await supabase
        .from('customer_reminders')
        .select('id, workspace_id, customer_id, wash_record_id, reminder_type, scheduled_at, status, snoozed_until, contacted_at, contact_channel')
        .eq('workspace_id', workspaceId!)
        .neq('status', 'cancelled')
        .order('scheduled_at', { ascending: true })
        .limit(500);
      if (reminderError) throw reminderError;
      const reminders = (reminderRows ?? []) as Reminder[];
      const customerIds = [...new Set(reminders.map((item) => item.customer_id))];
      const [customerResult, preferenceResult, templateResult] = await Promise.all([
        supabase.from('customers').select('id, name, phone, archived_at').eq('workspace_id', workspaceId!).is('archived_at', null).order('name').limit(500),
        customerIds.length
          ? supabase.from('customer_reminder_preferences').select('customer_id, reminders_enabled, preferred_channel, opted_out_at').eq('workspace_id', workspaceId!).in('customer_id', customerIds)
          : Promise.resolve({ data: [], error: null }),
        supabase.from('customer_reminder_templates').select('post_visit_message, inactive_message').eq('workspace_id', workspaceId!).maybeSingle(),
      ]);
      if (customerResult.error) throw customerResult.error;
      if (preferenceResult.error) throw preferenceResult.error;
      if (templateResult.error) throw templateResult.error;
      return {
        reminders,
        customers: (customerResult.data ?? []) as Customer[],
        preferences: (preferenceResult.data ?? []) as Preference[],
        templates: (templateResult.data as ReminderTemplates | null) ?? null,
      };
    },
  });

  const customersById = useMemo(() => new Map((query.data?.customers ?? []).map((item) => [item.id, item])), [query.data?.customers]);
  const preferencesById = useMemo(() => new Map((query.data?.preferences ?? []).map((item) => [item.customer_id, item])), [query.data?.preferences]);
  const reminders = query.data?.reminders ?? [];
  const testCustomer = testCustomerId ? customersById.get(testCustomerId) : undefined;
  const savedTemplates = query.data?.templates;

  useEffect(() => {
    setPostVisitDraft(savedTemplates?.post_visit_message || DEFAULT_POST_VISIT_MESSAGE);
    setInactiveDraft(savedTemplates?.inactive_message || DEFAULT_INACTIVE_MESSAGE);
  }, [savedTemplates?.post_visit_message, savedTemplates?.inactive_message, workspaceId]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return reminders.filter((item) => {
      const customer = customersById.get(item.customer_id);
      if (!customer || customer.archived_at) return false;
      const preference = preferencesById.get(item.customer_id);
      if (preference && (!preference.reminders_enabled || preference.opted_out_at)) return false;
      const isHistory = ['contacted', 'skipped'].includes(item.status);
      const isDue = item.status === 'due';
      const isUpcoming = ['scheduled', 'snoozed'].includes(item.status);
      const matchesFilter = filter === 'all' ||
        (filter === 'due' && isDue) ||
        (filter === 'upcoming' && isUpcoming) ||
        (filter === 'history' && isHistory);
      const matchesSearch = !term || customer.name.toLowerCase().includes(term) || (customer.phone ?? '').includes(term);
      return matchesFilter && matchesSearch;
    });
  }, [customersById, filter, preferencesById, reminders, search]);

  async function updateReminder(reminder: Reminder, action: 'contacted' | 'snoozed' | 'skipped', channel?: 'whatsapp' | 'sms' | 'phone' | 'in_person') {
    if (!workspaceId || !userId) return;
    setBusyId(reminder.id);
    try {
      const now = new Date();
      const patch = action === 'contacted'
        ? { status: 'contacted', contacted_at: now.toISOString(), contacted_by: userId, contact_channel: channel ?? null, snoozed_until: null, updated_at: now.toISOString() }
        : action === 'snoozed'
          ? { status: 'snoozed', snoozed_until: new Date(now.getTime() + 3 * 86400000).toISOString(), updated_at: now.toISOString() }
          : { status: 'skipped', skip_reason: 'Skipped by workspace user', updated_at: now.toISOString() };
      const { error } = await supabase.from('customer_reminders').update(patch).eq('id', reminder.id).eq('workspace_id', workspaceId);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ['customer-reminders', workspaceId] });
    } catch (error) {
      setAppAlert({ title: 'Could not update reminder', message: error instanceof Error ? error.message : 'Please try again.', variant: 'error' });
    } finally {
      setBusyId(null);
    }
  }

  async function openMessage(reminder: Reminder, channel: 'whatsapp' | 'sms') {
    const customer = customersById.get(reminder.customer_id);
    if (!customer?.phone) {
      setAppAlert({ title: 'Phone number missing', message: 'Add a phone number to this customer before sending a message.', variant: 'warning' });
      return;
    }
    const template = reminder.reminder_type === 'post_visit'
      ? (savedTemplates?.post_visit_message || DEFAULT_POST_VISIT_MESSAGE)
      : (savedTemplates?.inactive_message || DEFAULT_INACTIVE_MESSAGE);
    const message = messageFor(template, customer.name, businessName, activeMembership?.workspace.website_url ?? null);
    const url = channel === 'whatsapp'
      ? `https://wa.me/${phoneForWhatsApp(customer.phone)}?text=${encodeURIComponent(message)}`
      : `sms:${customer.phone.replace(/[^+0-9]/g, '')}?body=${encodeURIComponent(message)}`;
    try {
      await Linking.openURL(url);
    } catch {
      setAppAlert({ title: 'Could not open messaging app', message: channel === 'whatsapp' ? 'WhatsApp may not be installed. Try SMS instead.' : 'No SMS app is available on this device.', variant: 'error' });
    }
  }

  async function openTestMessage(customer: Customer, channel: 'whatsapp' | 'sms') {
    if (!customer.phone) {
      setAppAlert({ title: 'Phone number missing', message: 'Add a phone number to this customer before testing messages.', variant: 'warning' });
      return;
    }
    const message = messageFor(savedTemplates?.post_visit_message || DEFAULT_POST_VISIT_MESSAGE, customer.name, businessName, activeMembership?.workspace.website_url ?? null);
    const url = channel === 'whatsapp'
      ? `https://wa.me/${phoneForWhatsApp(customer.phone)}?text=${encodeURIComponent(message)}`
      : `sms:${customer.phone.replace(/[^+0-9]/g, '')}?body=${encodeURIComponent(message)}`;
    try {
      await Linking.openURL(url);
    } catch {
      setAppAlert({ title: 'Could not open messaging app', message: channel === 'whatsapp' ? 'WhatsApp may not be installed. Try SMS instead.' : 'No SMS app is available on this device.', variant: 'error' });
    }
  }

  async function saveMessageTemplates() {
    if (!workspaceId) return;
    if (!postVisitDraft.trim() || !inactiveDraft.trim()) {
      setAppAlert({ title: 'Message required', message: 'Both reminder messages must contain some text.', variant: 'warning' });
      return;
    }
    setSavingTemplates(true);
    try {
      const templateValues = {
        post_visit_message: postVisitDraft.trim(),
        inactive_message: inactiveDraft.trim(),
        updated_at: new Date().toISOString(),
      };
      // Avoid PostgREST upsert: it requires table-level UPDATE permission even
      // when the database only grants UPDATE on the editable message columns.
      const saveResult = savedTemplates
        ? await supabase
            .from('customer_reminder_templates')
            .update(templateValues)
            .eq('workspace_id', workspaceId)
        : await supabase
            .from('customer_reminder_templates')
            .insert({ workspace_id: workspaceId, ...templateValues });
      if (saveResult.error) throw saveResult.error;
      await queryClient.invalidateQueries({ queryKey: ['customer-reminders', workspaceId] });
      setTemplatesVisible(false);
      setAppAlert({ title: 'Saved', message: 'Your reminder messages will now be used for this workspace.', variant: 'success' });
    } catch (error) {
      setAppAlert({ title: 'Could not save messages', message: error instanceof Error ? error.message : 'Please try again.', variant: 'error' });
    } finally {
      setSavingTemplates(false);
    }
  }

  async function toggleCustomerReminders(customerId: string, enabled: boolean) {
    if (!workspaceId) return;
    const { error } = await supabase.from('customer_reminder_preferences').upsert({
      workspace_id: workspaceId,
      customer_id: customerId,
      reminders_enabled: enabled,
      opted_out_at: enabled ? null : new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'customer_id' });
    if (error) {
      setAppAlert({ title: 'Could not update preference', message: error.message, variant: 'error' });
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ['customer-reminders', workspaceId] });
  }

  const eligibleReminders = reminders.filter((item) => {
    const customer = customersById.get(item.customer_id);
    const preference = preferencesById.get(item.customer_id);
    return Boolean(customer && !customer.archived_at && preference?.reminders_enabled !== false && !preference?.opted_out_at);
  });
  const dueCount = eligibleReminders.filter((item) => item.status === 'due').length;
  const upcomingCount = eligibleReminders.filter((item) => ['scheduled', 'snoozed'].includes(item.status)).length;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isPending} onRefresh={() => void query.refetch()} tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.surface} />}
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={[styles.back, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontSize: 25 }}>‹</Text>
          </Pressable>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[styles.title, { color: colors.text }]}>Customer reminders</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Follow up and bring customers back.</Text>
          </View>
          <Pressable disabled={query.isPending} onPress={() => setTemplatesVisible(true)} style={[styles.testButton, { borderColor: colors.primary }, query.isPending && { opacity: 0.5 }]}>
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>Message text</Text>
          </Pressable>
          {__DEV__ ? (
            <Pressable onPress={() => setTestPickerVisible(true)} style={[styles.testButton, { borderColor: colors.primary }]}>
              <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>＋ Test</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.stats}>
          <View style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.statValue, { color: colors.warning }]}>{dueCount}</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Due now</Text>
          </View>
          <View style={[styles.stat, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.statValue, { color: colors.primary }]}>{upcomingCount}</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Upcoming</Text>
          </View>
        </View>

        <TextInput value={search} onChangeText={setSearch} placeholder="Search customer or phone" placeholderTextColor={colors.mutedText}
          style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]} />

        <View style={[styles.filters, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {FILTERS.map((item) => (
            <Pressable key={item.key} onPress={() => setFilter(item.key)} style={[styles.filter, filter === item.key && { backgroundColor: colors.primary }]}>
              <Text style={{ color: filter === item.key ? colors.onPrimary : colors.mutedText, fontSize: 11, fontWeight: '800' }}>{item.label}</Text>
            </Pressable>
          ))}
        </View>

        {query.isPending ? <View style={styles.center}><ActivityIndicator color={colors.primary} /></View> : null}
        {query.error ? <Text style={{ color: colors.danger }}>Could not load reminders. Pull down to retry.</Text> : null}
        {__DEV__ && testCustomer && (filter === 'due' || filter === 'all') && (!search.trim() || testCustomer.name.toLowerCase().includes(search.trim().toLowerCase()) || (testCustomer.phone ?? '').includes(search.trim())) ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.primary }]}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '900' }}>TEST · 7-DAY REVISIT</Text>
                <Text style={[styles.customerName, { color: colors.text }]}>{testCustomer.name}</Text>
                <Text style={[styles.subtitle, { color: colors.mutedText }]}>{testCustomer.phone || 'No phone number'} · Preview only</Text>
              </View>
              <View style={[styles.status, { backgroundColor: colors.primary + '18' }]}>
                <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>TEST</Text>
              </View>
            </View>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>This is a local development preview. It is not saved to the database and will not affect real reminder records.</Text>
            <View style={styles.actions}>
              <Pressable disabled={!testCustomer.phone} onPress={() => void openTestMessage(testCustomer, 'whatsapp')} style={[styles.action, { backgroundColor: '#16875B' }, !testCustomer.phone && { opacity: 0.4 }]}><Text style={styles.actionText}>Test WhatsApp</Text></Pressable>
              <Pressable disabled={!testCustomer.phone} onPress={() => void openTestMessage(testCustomer, 'sms')} style={[styles.action, { backgroundColor: colors.primary }, !testCustomer.phone && { opacity: 0.4 }]}><Text style={styles.actionText}>Test SMS</Text></Pressable>
              <Pressable onPress={() => setTestCustomerId(null)} style={[styles.action, { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }]}><Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>Remove test</Text></Pressable>
            </View>
          </View>
        ) : null}

        {!query.isPending && !query.error && visible.length === 0 && !(__DEV__ && testCustomer && (filter === 'due' || filter === 'all')) ? (
          <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: 15 }}>No reminders here</Text>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>New reminders are generated hourly from completed customer visits.</Text>
          </View>
        ) : null}

        {visible.map((reminder) => {
          const customer = customersById.get(reminder.customer_id)!;
          const preference = preferencesById.get(customer.id);
          const dueDate = new Date(reminder.scheduled_at);
          const isDue = reminder.status === 'due';
          const isUpcoming = ['scheduled', 'snoozed'].includes(reminder.status);
          const overdueDays = Math.max(0, Math.floor((Date.now() - dueDate.getTime()) / 86400000));
          const title = reminder.reminder_type === 'post_visit' ? '7-day revisit' : '30-day inactive';
          const canContact = Boolean(customer.phone) && isDue && !preference?.opted_out_at && preference?.reminders_enabled !== false;
          return (
            <View key={reminder.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '900' }}>{title.toUpperCase()}</Text>
                  <Text style={[styles.customerName, { color: colors.text }]}>{customer.name}</Text>
                  <Text style={[styles.subtitle, { color: colors.mutedText }]}>{customer.phone || 'No phone number'} · Due {formatDate(reminder.scheduled_at)}</Text>
                </View>
                <View style={[styles.status, { backgroundColor: isDue ? colors.warning + '20' : colors.background }]}>
                  <Text style={{ color: isDue ? colors.warning : colors.mutedText, fontSize: 10, fontWeight: '800' }}>{reminder.status}</Text>
                </View>
              </View>
              {isDue && overdueDays > 0 ? <Text style={{ color: colors.warning, fontSize: 11, fontWeight: '700' }}>{overdueDays} day{overdueDays === 1 ? '' : 's'} past due</Text> : null}
              {reminder.status === 'contacted' && reminder.contacted_at ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>Contacted {formatDate(reminder.contacted_at)}{reminder.contact_channel ? ' · ' + reminder.contact_channel : ''}</Text> : null}
              {reminder.status === 'snoozed' ? <Text style={[styles.subtitle, { color: colors.mutedText }]}>Postponed until {reminder.snoozed_until ? formatDate(reminder.snoozed_until) : 'later'}</Text> : null}
              {isDue ? (
                <>
                  <View style={styles.actions}>
                    <Pressable disabled={!canContact || busyId === reminder.id} onPress={() => void openMessage(reminder, 'whatsapp')} style={[styles.action, { backgroundColor: '#16875B' }, !canContact && { opacity: 0.4 }]}>
                      <Text style={styles.actionText}>WhatsApp</Text>
                    </Pressable>
                    <Pressable disabled={!canContact || busyId === reminder.id} onPress={() => void openMessage(reminder, 'sms')} style={[styles.action, { backgroundColor: colors.primary }, !canContact && { opacity: 0.4 }]}>
                      <Text style={styles.actionText}>SMS</Text>
                    </Pressable>
                    <Pressable disabled={busyId === reminder.id} onPress={() => setAppAlert({
                      title: 'Mark as contacted?',
                      message: 'Only do this after you have actually contacted the customer.',
                      variant: 'info',
                      buttons: [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'WhatsApp', onPress: () => void updateReminder(reminder, 'contacted', 'whatsapp') },
                        { text: 'SMS', onPress: () => void updateReminder(reminder, 'contacted', 'sms') },
                      ],
                    })} style={[styles.action, { backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1 }]}>
                      <Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>Mark contacted</Text>
                    </Pressable>
                  </View>
                  <View style={styles.secondaryActions}>
                    <Pressable disabled={busyId === reminder.id} onPress={() => void updateReminder(reminder, 'snoozed')}><Text style={{ color: colors.mutedText, fontSize: 11, fontWeight: '700' }}>Snooze 3 days</Text></Pressable>
                    <Pressable disabled={busyId === reminder.id} onPress={() => void toggleCustomerReminders(customer.id, false)}><Text style={{ color: colors.danger, fontSize: 11, fontWeight: '700' }}>Stop reminders</Text></Pressable>
                    <Pressable disabled={busyId === reminder.id} onPress={() => setAppAlert({ title: 'Skip reminder?', message: 'This reminder will move to history.', variant: 'warning', buttons: [{ text: 'Cancel', style: 'cancel' }, { text: 'Skip', style: 'destructive', onPress: () => void updateReminder(reminder, 'skipped') }] })}><Text style={{ color: colors.danger, fontSize: 11, fontWeight: '700' }}>Skip</Text></Pressable>
                  </View>
                </>
              ) : null}
              {isUpcoming ? <View style={styles.secondaryActions}><Pressable onPress={() => router.push({ pathname: '/customer/[id]', params: { id: customer.id } })}><Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>Customer history</Text></Pressable><Pressable onPress={() => void toggleCustomerReminders(customer.id, false)}><Text style={{ color: colors.danger, fontSize: 11, fontWeight: '700' }}>Stop reminders</Text></Pressable></View> : null}
              {!customer.phone ? <Text style={{ color: colors.warning, fontSize: 11 }}>Add a phone number to enable WhatsApp and SMS actions.</Text> : null}
            </View>
          );
        })}
      </ScrollView>
      <AppAlert alert={appAlert} onDismiss={() => setAppAlert(null)} />
      <Modal visible={templatesVisible} transparent animationType="fade" onRequestClose={() => setTemplatesVisible(false)}>
        <View style={styles.testModalBackdrop}>
          <View style={[styles.testModal, { backgroundColor: colors.surface, borderColor: colors.border, maxHeight: '88%' }]}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[styles.customerName, { color: colors.text }]}>Your reminder messages</Text>
                <Text style={[styles.subtitle, { color: colors.mutedText }]}>Saved for this workspace and used in WhatsApp and SMS.</Text>
              </View>
              <Pressable onPress={() => setTemplatesVisible(false)}><Text style={{ color: colors.mutedText, fontSize: 24 }}>×</Text></Pressable>
            </View>
            <View style={[styles.templateTabs, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Pressable onPress={() => setActiveTemplateTab('post_visit')} style={[styles.templateTab, activeTemplateTab === 'post_visit' && { backgroundColor: colors.primary }]}>
                <Text style={{ color: activeTemplateTab === 'post_visit' ? colors.onPrimary : colors.text, fontSize: 12, fontWeight: '800' }}>7-day revisit</Text>
              </Pressable>
              <Pressable onPress={() => setActiveTemplateTab('inactive')} style={[styles.templateTab, activeTemplateTab === 'inactive' && { backgroundColor: colors.primary }]}>
                <Text style={{ color: activeTemplateTab === 'inactive' ? colors.onPrimary : colors.text, fontSize: 12, fontWeight: '800' }}>30-day reminder</Text>
              </Pressable>
            </View>
            <Text style={[styles.subtitle, { color: colors.mutedText }]}>Edit the message below. Customer greeting and your business sign-off are added automatically.</Text>
            <TextInput
              value={activeTemplateTab === 'post_visit' ? postVisitDraft : inactiveDraft}
              onChangeText={activeTemplateTab === 'post_visit' ? setPostVisitDraft : setInactiveDraft}
              multiline
              maxLength={2500}
              textAlignVertical="top"
              style={[styles.templateInput, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text, minHeight: 190 }]}
              placeholder="Write your reminder message..."
              placeholderTextColor={colors.mutedText}
            />
            <View style={styles.actions}>
              <Pressable onPress={() => { setPostVisitDraft(DEFAULT_POST_VISIT_MESSAGE); setInactiveDraft(DEFAULT_INACTIVE_MESSAGE); }} style={[styles.action, { backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1 }]}>
                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '800' }}>Restore defaults</Text>
              </Pressable>
              <Pressable disabled={savingTemplates} onPress={() => void saveMessageTemplates()} style={[styles.action, { backgroundColor: colors.primary }, savingTemplates && { opacity: 0.5 }]}>
                {savingTemplates ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.actionText}>Save messages</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      {__DEV__ ? (
        <Modal visible={testPickerVisible} transparent animationType="fade" onRequestClose={() => setTestPickerVisible(false)}>
          <View style={styles.testModalBackdrop}>
            <View style={[styles.testModal, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.customerName, { color: colors.text }]}>Generate test reminder</Text>
                  <Text style={[styles.subtitle, { color: colors.mutedText }]}>Choose a customer for a local 7-day reminder preview.</Text>
                </View>
                <Pressable onPress={() => setTestPickerVisible(false)}><Text style={{ color: colors.mutedText, fontSize: 24 }}>×</Text></Pressable>
              </View>
              <ScrollView style={{ maxHeight: 340 }} keyboardShouldPersistTaps="handled">
                {(query.data?.customers ?? []).map((customer) => (
                  <Pressable key={customer.id} onPress={() => { setTestCustomerId(customer.id); setFilter('due'); setSearch(''); setTestPickerVisible(false); }} style={[styles.testCustomerRow, { borderBottomColor: colors.border }]}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{customer.name}</Text>
                      <Text style={[styles.subtitle, { color: colors.mutedText }]}>{customer.phone || 'No phone number'}</Text>
                    </View>
                    <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>Select</Text>
                  </Pressable>
                ))}
                {!query.data?.customers.length ? <Text style={[styles.subtitle, { color: colors.mutedText, paddingVertical: 18 }]}>No active customers in this workspace.</Text> : null}
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, gap: 13, paddingBottom: 36 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  back: { width: 40, height: 40, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  testButton: { minHeight: 36, paddingHorizontal: 11, borderWidth: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  testModalBackdrop: { flex: 1, backgroundColor: '#00000088', justifyContent: 'center', padding: 22 },
  testModal: { maxHeight: '75%', borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  testCustomerRow: { minHeight: 54, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, gap: 10 },
  templateInput: { minHeight: 132, borderWidth: 1, borderRadius: 10, padding: 11, fontSize: 12, lineHeight: 18 },
  templateTabs: { flexDirection: 'row', borderWidth: 1, borderRadius: 10, padding: 4, gap: 4 },
  templateTab: { flex: 1, minHeight: 38, borderRadius: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  title: { fontSize: 23, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, borderWidth: 1, borderRadius: 12, padding: 13, gap: 4 },
  statValue: { fontSize: 23, fontWeight: '900' },
  search: { minHeight: 44, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, fontSize: 13 },
  filters: { borderWidth: 1, borderRadius: 11, padding: 4, flexDirection: 'row', gap: 4 },
  filter: { flex: 1, minHeight: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  center: { padding: 28, alignItems: 'center' },
  empty: { borderWidth: 1, borderRadius: 12, padding: 18, alignItems: 'center', gap: 6 },
  card: { borderWidth: 1, borderRadius: 12, padding: 13, gap: 11 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  customerName: { fontSize: 15, fontWeight: '800' },
  status: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  action: { minHeight: 36, paddingHorizontal: 11, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  actionText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  secondaryActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
