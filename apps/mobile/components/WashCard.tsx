import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/theme';

export type WashCardRecord = {
  id: string;
  wash_number: number;
  service_name: string;
  price: number | string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled' | string;
  created_at: string;
  vehicle_category: string | null;
  registration_number?: string | null;
  make_model?: string | null;
  customer_name?: string | null;
  vehicle_number?: number | null;
  customer_number?: number | null;
};

type Props = {
  wash: WashCardRecord;
  paidAmount: number;
  colors: ReturnType<typeof useAppTheme>['colors'];
  vehicleEmoji: string;
  onPress: () => void;
  onComplete?: () => void;
  completeDisabled?: boolean;
};

function washStatus(status: string) {
  switch (status) {
    case 'pending': return { label: 'Pending', color: '#D97706', background: '#D9770618' };
    case 'in_progress': return { label: 'In progress', color: '#2563EB', background: '#2563EB18' };
    case 'completed': return { label: 'Completed', color: '#16A34A', background: '#16A34A18' };
    case 'cancelled': return { label: 'Cancelled', color: '#DC2626', background: '#DC262618' };
    default: return { label: status.replace('_', ' '), color: '#64748B', background: '#64748B18' };
  }
}

export default function WashCard({ wash, paidAmount, colors, vehicleEmoji, onPress, onComplete, completeDisabled }: Props) {
  const price = Number(wash.price) || 0;
  const paid = Math.max(0, paidAmount);
  const due = Math.max(price - paid, 0);
  const payment = due <= 0 ? { label: 'Paid', color: '#16A34A', background: '#16A34A18' }
    : paid > 0 ? { label: 'Partially paid', color: '#D97706', background: '#D9770618' }
    : { label: 'Unpaid', color: '#DC2626', background: '#DC262618' };
  const status = washStatus(wash.status);
  const vehicleTitle = wash.registration_number || wash.make_model || (wash.vehicle_category ?? 'Vehicle').replaceAll('_', ' ').toUpperCase();
  const customer = [
    wash.customer_number ? 'C-' + String(wash.customer_number).padStart(4, '0') : null,
    wash.customer_name,
  ].filter(Boolean).join(' · ');
  const vehicleId = wash.vehicle_number ? 'V-' + String(wash.vehicle_number).padStart(4, '0') : null;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open wash ${wash.wash_number} for ${vehicleTitle}`} onPress={onPress} style={styles.content}>
        <View style={styles.topLine}>
          <Text style={[styles.washNumber, { color: colors.primary }]}>W-{String(wash.wash_number).padStart(4, '0')}</Text>
          <Text style={[styles.date, { color: colors.mutedText }]}>{new Date(wash.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text>
        </View>
        <View style={styles.vehicleLine}>
          <View style={[styles.vehicleIcon, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Text style={styles.vehicleEmoji}>{vehicleEmoji}</Text>
          </View>
          <View style={styles.vehicleText}>
            <Text numberOfLines={1} style={[styles.vehicleTitle, { color: colors.text }]}>{vehicleTitle}</Text>
            <Text numberOfLines={1} style={[styles.secondary, { color: colors.mutedText }]}>{[vehicleId, wash.make_model && wash.make_model !== vehicleTitle ? wash.make_model : null].filter(Boolean).join(' · ') || 'Vehicle details not linked'}</Text>
          </View>
          <Text style={[styles.price, { color: colors.text }]}>₹{price.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</Text>
        </View>
        <View style={styles.infoLine}>
          <Text numberOfLines={1} style={[styles.customer, { color: colors.text }]}>{customer || 'Customer not linked'}</Text>
          {wash.customer_name ? null : null}
        </View>
        <View style={styles.bottomLine}>
          <Text numberOfLines={1} style={[styles.service, { color: colors.mutedText }]}>{wash.service_name}</Text>
          <View style={styles.badges}>
            <View style={[styles.badge, { backgroundColor: status.background }]}><Text style={[styles.badgeText, { color: status.color }]}>{status.label}</Text></View>
            <View style={[styles.badge, { backgroundColor: payment.background }]}><Text style={[styles.badgeText, { color: payment.color }]}>{payment.label}</Text></View>
          </View>
        </View>
        {due > 0 ? <Text style={[styles.due, { color: payment.color }]}>Due: ₹{due.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</Text> : null}
      </Pressable>
      {onComplete ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Mark wash W-${String(wash.wash_number).padStart(4, '0')} as completed`} disabled={completeDisabled} onPress={onComplete} style={[styles.completeButton, { backgroundColor: colors.primary, opacity: completeDisabled ? 0.55 : 1 }]}>
          <Text style={[styles.completeButtonText, { color: colors.onPrimary }]}>✓</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 9 },
  content: { gap: 9 },
  topLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  washNumber: { fontSize: 12, fontWeight: '900', letterSpacing: 0.3 },
  date: { fontSize: 10, fontWeight: '600' },
  vehicleLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  vehicleIcon: { width: 42, height: 42, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  vehicleEmoji: { fontSize: 22 },
  vehicleText: { flex: 1, gap: 3 },
  vehicleTitle: { fontSize: 17, fontWeight: '900' },
  secondary: { fontSize: 11 },
  price: { fontSize: 16, fontWeight: '900' },
  infoLine: { paddingLeft: 52 },
  customer: { fontSize: 12, fontWeight: '700' },
  bottomLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  service: { flex: 1, fontSize: 11, fontWeight: '600' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 5 },
  badge: { borderRadius: 7, paddingHorizontal: 8, paddingVertical: 5 },
  badgeText: { fontSize: 10, fontWeight: '800' },
  due: { paddingLeft: 52, fontSize: 11, fontWeight: '800' },
  completeButton: { position: 'absolute', right: 0, top: 0, width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  completeButtonText: { fontSize: 17, fontWeight: '900', lineHeight: 20 },
});
