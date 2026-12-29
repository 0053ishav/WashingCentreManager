import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSupabase } from '@/providers/supabase-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { useAppTheme } from '@/theme';

function formatVisitDate(value: string) {
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function CustomerHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const supabase = useSupabase();
  const queryClient = useQueryClient();
  const { activeMembership } = useWorkspace();
  const { colors } = useAppTheme();
  const workspaceId = activeMembership?.workspace_id;
  const businessName = activeMembership?.workspace.name ?? 'our washing centre';

  async function openDevTestMessage(channel: 'whatsapp' | 'sms') {
    const customer = query.data?.customer;
    if (!customer?.phone) {
      Alert.alert('Phone number missing', 'Add a phone number to this customer first.');
      return;
    }
    const message = `Hello ${customer.name}! This is a quick message from ${businessName}. We would love to see you again for your next vehicle wash. Thank you!`;
    const digits = customer.phone.replace(/\\D/g, '');
    const whatsappPhone = digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits.length === 10 ? '91' + digits : digits;
    const url = channel === 'whatsapp'
      ? `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(message)}`
      : `sms:${customer.phone.replace(/[^+0-9]/g, '')}?body=${encodeURIComponent(message)}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Could not open messaging app', channel === 'whatsapp' ? 'WhatsApp may not be installed. Try SMS instead.' : 'No SMS app is available on this device.');
    }
  }

  const query = useQuery({
    queryKey: ['customer-history', workspaceId, id],
    enabled: Boolean(workspaceId && id),
    queryFn: async () => {
      const [customerResult, vehicleResult, directResult] = await Promise.all([
        supabase.from('customers').select('id,customer_number,name,phone').eq('workspace_id', workspaceId!).eq('id', id!).maybeSingle(),
        supabase.from('vehicles').select('id,vehicle_number,registration_number,vehicle_category,make_model').eq('workspace_id', workspaceId!).eq('customer_id', id!).is('archived_at', null),
        supabase.from('wash_records').select('id,wash_number,service_name,price,status,created_at,completed_at,vehicle_category,vehicle_id')
          .eq('workspace_id', workspaceId!).eq('customer_id', id!).is('deleted_at', null).order('created_at', { ascending: false }).limit(200),
      ]);
      if (customerResult.error) throw customerResult.error;
      if (vehicleResult.error) throw vehicleResult.error;
      if (directResult.error) throw directResult.error;
      const vehicles = vehicleResult.data ?? [];
      const vehicleIds = vehicles.map(v => v.id);
      let linked: typeof directResult.data = [];
      if (vehicleIds.length) {
        const { data, error } = await supabase.from('wash_records')
          .select('id,wash_number,service_name,price,status,created_at,completed_at,vehicle_category,vehicle_id')
          .eq('workspace_id', workspaceId!).in('vehicle_id', vehicleIds).is('deleted_at', null)
          .order('created_at', { ascending: false }).limit(200);
        if (error) throw error;
        linked = data ?? [];
      }
      const byId = new Map<string, NonNullable<typeof directResult.data>[number]>();
      for (const wash of directResult.data ?? []) byId.set(wash.id, wash);
      for (const wash of linked) byId.set(wash.id, wash);
      const washes = Array.from(byId.values()).sort((a,b) => new Date(b.created_at).getTime()-new Date(a.created_at).getTime());
      return { customer: customerResult.data, vehicles, washes };
    },
  });

  const reminderPreferenceQuery = useQuery({
    queryKey: ['customer-reminder-preference', workspaceId, id],
    enabled: Boolean(workspaceId && id),
    queryFn: async () => {
      const { data, error } = await supabase.from('customer_reminder_preferences')
        .select('reminders_enabled, opted_out_at, preferred_channel')
        .eq('workspace_id', workspaceId!).eq('customer_id', id!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const remindersQuery = useQuery({
    queryKey: ['customer-reminders-profile', workspaceId, id],
    enabled: Boolean(workspaceId && id),
    queryFn: async () => {
      const { data, error } = await supabase.from('customer_reminders')
        .select('id, reminder_type, scheduled_at, status, contacted_at')
        .eq('workspace_id', workspaceId!).eq('customer_id', id!)
        .neq('status', 'cancelled').order('scheduled_at', { ascending: false }).limit(10);
      if (error) throw error;
      return data ?? [];
    },
  });

  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isPending} onRefresh={() => void query.refetch()}
        tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.surface} />}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={[styles.back,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={{color:colors.text,fontSize:25}}>‹</Text></Pressable>
        <View style={{flex:1,gap:2}}><Text style={[styles.title,{color:colors.text}]}>Customer history</Text><Text style={[styles.sub,{color:colors.mutedText}]}>Previous visits and vehicles</Text></View>
      </View>
      {query.isPending ? <ActivityIndicator color={colors.primary}/> : null}
      {query.error ? <Text style={{color:colors.danger}}>Couldn't load customer history. Pull to refresh.</Text> : null}
      {query.data ? <>
        <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>
          <Text style={{color:colors.primary,fontSize:11,fontWeight:'900'}}>{query.data.customer ? 'C-' + String(query.data.customer.customer_number).padStart(4,'0') : ''}</Text>
          <Text style={[styles.name,{color:colors.text}]}>{query.data.customer?.name ?? 'Customer not found'}</Text>
          <Text style={[styles.sub,{color:colors.mutedText}]}>{query.data.customer?.phone || 'No phone number'}</Text>
          {__DEV__ && query.data.customer?.phone ? (
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 7 }}>
              <Pressable onPress={() => void openDevTestMessage('whatsapp')} style={{ backgroundColor: '#16875B', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>Dev: Test WhatsApp</Text>
              </Pressable>
              <Pressable onPress={() => void openDevTestMessage('sms')} style={{ backgroundColor: colors.primary, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9 }}>
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>Dev: Test SMS</Text>
              </Pressable>
            </View>
          ) : null}
          <Text style={[styles.sub,{color:colors.mutedText}]}>{query.data.vehicles.length} saved vehicles · {query.data.washes.length} visits</Text>
        </View>
        <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>
          <Text style={[styles.section,{color:colors.text, marginTop:0}]}>Customer retention</Text>
          <Text style={[styles.sub,{color:colors.mutedText}]}>
            {(() => {
              const lastVisit = query.data.washes.filter(w => w.status === 'completed').sort((a, b) => new Date(b.completed_at ?? b.created_at).getTime() - new Date(a.completed_at ?? a.created_at).getTime())[0];
              if (!lastVisit) return 'No completed wash recorded yet.';
              const days = Math.max(0, Math.floor((Date.now() - new Date(lastVisit.completed_at ?? lastVisit.created_at).getTime()) / 86400000));
              return `Last completed visit: ${days === 0 ? 'today' : `${days} days ago`} · ${formatVisitDate(lastVisit.completed_at ?? lastVisit.created_at)}`;
            })()}
          </Text>
          <Text style={[styles.sub,{color:colors.mutedText}]}>
            {query.data.washes.filter(w => w.status === 'completed').length} completed visits · {remindersQuery.data?.filter(r => ['scheduled','due','snoozed'].includes(r.status)).length ?? 0} active reminders
          </Text>
          <Text style={[styles.sub,{color:colors.mutedText}]}>
            {reminderPreferenceQuery.data?.reminders_enabled === false || reminderPreferenceQuery.data?.opted_out_at ? 'Customer reminders are paused.' : 'Customer reminders are enabled by default.'}
          </Text>
          <Pressable onPress={async () => {
            if (!workspaceId || !id) return;
            const enabled = reminderPreferenceQuery.data?.reminders_enabled !== false && !reminderPreferenceQuery.data?.opted_out_at;
            const { error } = await supabase.from('customer_reminder_preferences').upsert({
              workspace_id: workspaceId,
              customer_id: id,
              reminders_enabled: !enabled,
              opted_out_at: enabled ? new Date().toISOString() : null,
              updated_at: new Date().toISOString(),
            }, { onConflict: 'customer_id' });
            if (error) {
              Alert.alert('Could not update reminder preference', error.message);
              return;
            }
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ['customer-reminder-preference', workspaceId, id] }),
              queryClient.invalidateQueries({ queryKey: ['customer-reminders', workspaceId] }),
            ]);
          }}>
            <Text style={{color: reminderPreferenceQuery.data?.reminders_enabled === false || reminderPreferenceQuery.data?.opted_out_at ? colors.primary : colors.danger,fontSize:12,fontWeight:'800'}}>
              {reminderPreferenceQuery.data?.reminders_enabled === false || reminderPreferenceQuery.data?.opted_out_at ? 'Enable reminders' : 'Pause reminders'}
            </Text>
          </Pressable>
          {remindersQuery.isError ? <Text style={{color:colors.danger,fontSize:11}}>Reminder history is temporarily unavailable.</Text> : null}
          {(remindersQuery.data ?? []).slice(0,3).map(reminder => (
            <View key={reminder.id} style={{flexDirection:'row',justifyContent:'space-between',gap:8}}>
              <Text style={[styles.sub,{color:colors.text}]}>{reminder.reminder_type === 'post_visit' ? '7-day revisit' : '30-day inactive'}</Text>
              <Text style={[styles.sub,{color:colors.mutedText}]}>{reminder.status.replace('_',' ')} · {formatVisitDate(reminder.scheduled_at)}</Text>
            </View>
          ))}
          <Pressable onPress={() => router.push('/reminders')} style={{paddingTop:5}}>
            <Text style={{color:colors.primary,fontSize:12,fontWeight:'800'}}>Open reminders ›</Text>
          </Pressable>
        </View>
        <Text style={[styles.section,{color:colors.text}]}>Vehicles</Text>
        {!query.data.vehicles.length ? <Text style={[styles.sub,{color:colors.mutedText}]}>No vehicles linked to this customer.</Text> : null}
        {query.data.vehicles.map(v=><View key={v.id} style={[styles.row,{backgroundColor:colors.surface,borderColor:colors.border}]}>
          <Text style={{color:colors.primary,fontSize:11,fontWeight:'900'}}>{'V-' + String(v.vehicle_number).padStart(4,'0')}</Text>
          <Text style={[styles.name,{color:colors.text}]}>{v.registration_number || 'Unregistered vehicle'}</Text>
          <Text style={[styles.sub,{color:colors.mutedText}]}>{(v.vehicle_category || 'Vehicle').toUpperCase()} · {v.make_model || 'Model not added'}</Text>
        </View>)}
        <Text style={[styles.section,{color:colors.text}]}>Visit history</Text>
        {!query.data.washes.length ? <Text style={[styles.sub,{color:colors.mutedText}]}>No visits recorded yet.</Text> : null}
        {query.data.washes.map(w=><Pressable key={w.id} onPress={()=>router.push({pathname:'/wash/[id]',params:{id:w.id}})}
          style={[styles.row,{backgroundColor:colors.surface,borderColor:colors.border}]}>
          <View style={{flex:1,gap:4}}><Text style={{color:colors.primary,fontSize:11,fontWeight:'900'}}>W-{String(w.wash_number).padStart(4,'0')}</Text><Text style={[styles.name,{color:colors.text}]}>{w.service_name}</Text>
            <Text style={[styles.sub,{color:colors.mutedText}]}>{new Date(w.created_at).toLocaleString('en-IN')} · {(w.vehicle_category || 'Vehicle').toUpperCase()}</Text></View>
          <View style={{alignItems:'flex-end',gap:4}}><Text style={[styles.name,{color:colors.text}]}>₹{Number(w.price).toFixed(0)}</Text>
            <Text style={[styles.sub,{color:colors.primary,fontWeight:'700'}]}>{w.status.replace('_',' ')} ›</Text></View>
        </Pressable>)}
      </> : null}
    </ScrollView>
  </SafeAreaView>;
}
const styles=StyleSheet.create({container:{flexGrow:1,padding: 16,gap:12,paddingBottom:35},header:{flexDirection:'row',alignItems:'center',gap:11},back:{width:40,height:40,borderWidth:1,borderRadius:12,alignItems:'center',justifyContent:'center'},title:{fontSize: 24, fontWeight: '800'},sub:{fontSize:11,lineHeight:17},card:{borderWidth:1,borderRadius: 12,padding:14,gap:5},section:{fontSize:15,fontWeight:'800',marginTop:4},row:{borderWidth:1,borderRadius:12,padding:12,gap:4},name:{fontSize:13,fontWeight:'800'}});
