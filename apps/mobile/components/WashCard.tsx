import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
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
  onDelete?: () => void;
  variant?: 'history' | 'compact';
};

function washStatus(status: string) {
  switch (status) {
    case 'pending': return { label: 'PENDING', color: '#D97706', background: '#D9770618' };
    case 'in_progress': return { label: 'IN PROGRESS', color: '#2563EB', background: '#2563EB18' };
    case 'completed': return { label: 'COMPLETED', color: '#16A34A', background: '#16A34A18' };
    case 'cancelled': return { label: 'CANCELLED', color: '#DC2626', background: '#DC262618' };
    default: return { label: status.replace('_', ' ').toUpperCase(), color: '#64748B', background: '#64748B18' };
  }
}

function formatWashDate(value: string) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const day = sameDay(date, today) ? 'Today' : sameDay(date, yesterday) ? 'Yesterday' : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  return day + ' · ' + date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export default function WashCard({ wash, paidAmount, colors, vehicleEmoji, onPress, onComplete, completeDisabled, onDelete, variant = 'history' }: Props) {
  const price = Number(wash.price) || 0;
  const paid = Math.max(0, paidAmount);
  const due = Math.max(price - paid, 0);
  const payment = due <= 0 ? { label: '✓ PAID', color: '#16A34A', background: '#16A34A18' }
    : paid > 0 ? { label: 'PARTIALLY PAID', color: '#D97706', background: '#D9770618' }
    : { label: 'UNPAID', color: '#DC2626', background: '#DC262618' };
  const status = washStatus(wash.status);
  const registration = wash.registration_number?.trim();
  const vehicleTitle = registration || wash.make_model || (wash.vehicle_category ?? 'Vehicle').replaceAll('_', ' ').toUpperCase();
  const makeModel = wash.make_model && wash.make_model !== registration ? wash.make_model : null;
  const customer = [
    wash.customer_number ? 'C-' + String(wash.customer_number).padStart(4, '0') : null,
    wash.customer_name,
  ].filter(Boolean).join(' · ');
  const vehicleId = wash.vehicle_number ? 'V-' + String(wash.vehicle_number).padStart(4, '0') : null;
  const compact = variant === 'compact';

  return (
    <View style={[styles.card, compact ? styles.compactCard : styles.historyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open wash W-${String(wash.wash_number).padStart(4, '0')} for ${vehicleTitle}`} onPress={onPress} style={compact ? styles.compactContent : styles.historyContent}>
        {compact ? (
          <>
            <View style={styles.compactIcon}><Text style={styles.compactEmoji}>{vehicleEmoji}</Text></View>
            <View style={styles.compactMain}>
              <View style={styles.compactTop}>
                <Text style={[styles.compactWashNo, { color: colors.primary }]}>W-{String(wash.wash_number).padStart(4, '0')}</Text>
                <Text style={[styles.compactDate, { color: colors.mutedText }]}>{formatWashDate(wash.created_at)}</Text>
              </View>
              <Text numberOfLines={1} style={[styles.compactVehicle, { color: colors.text }]}>{vehicleTitle}</Text>
              <Text numberOfLines={1} style={[styles.compactMeta, { color: colors.mutedText }]}>{[makeModel, customer || 'Customer not linked'].filter(Boolean).join(' · ')}</Text>
              <View style={styles.compactBottom}>
                <View style={styles.compactServiceBlock}>
                  <Text style={[styles.compactServiceLabel, { color: colors.mutedText }]}>SERVICE</Text>
                  <Text numberOfLines={1} style={[styles.compactService, { color: colors.mutedText }]}>{wash.service_name}</Text>
                </View>
                <Text style={[styles.compactAmount, { color: colors.text }]}>₹{price.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</Text>
                <Text style={[styles.compactPayment, { color: payment.color }]}>{payment.label}</Text>
              </View>
            </View>
            <View style={[styles.compactStatus, { backgroundColor: status.background }]}>
              <Text style={[styles.compactStatusText, { color: status.color }]}>{status.label}</Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.historyTop}>
              <View style={styles.historyIdentity}>
                <Text style={[styles.historyWashNo, { color: colors.primary }]}>W-{String(wash.wash_number).padStart(4, '0')}</Text>
                <Text style={[styles.historyDate, { color: colors.mutedText }]}>{formatWashDate(wash.created_at)}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: status.background }]}>
                <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
              </View>
            </View>
            <View style={styles.historyVehicle}>
              <View style={[styles.historyIcon, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Text style={styles.historyEmoji}>{vehicleEmoji}</Text>
              </View>
              <View style={styles.historyVehicleText}>
                <Text numberOfLines={1} style={[styles.registration, { color: colors.text }]}>{vehicleTitle}</Text>
                <Text numberOfLines={1} style={[styles.makeModel, { color: colors.mutedText }]}>{[makeModel || (!registration ? null : null), vehicleId].filter(Boolean).join(' · ') || 'Vehicle details not linked'}</Text>
              </View>
            </View>
            <Text numberOfLines={1} style={[styles.historyCustomer, { color: colors.text }]}>{customer || 'Customer not linked'}</Text>
            <View style={[styles.historyDivider, { backgroundColor: colors.border }]} />
            <View style={styles.historyBottom}>
              <View style={styles.serviceBlock}>
                <Text style={[styles.fieldLabel, { color: colors.mutedText }]}>SERVICE</Text>
                <Text numberOfLines={1} style={[styles.serviceName, { color: colors.text }]}>{wash.service_name}</Text>
              </View>
              <View style={styles.amountBlock}>
                <Text style={[styles.fieldLabel, { color: colors.mutedText }]}>TOTAL AMOUNT</Text>
                <Text style={[styles.totalAmount, { color: colors.text }]}>₹{price.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</Text>
              </View>
            </View>
            <View style={styles.historyPaymentRow}>
              <View style={[styles.paymentBadge, { backgroundColor: payment.background }]}>
                <Text style={[styles.paymentText, { color: payment.color }]}>{payment.label}</Text>
              </View>
              {due > 0 ? <Text style={[styles.dueText, { color: payment.color }]}>Due ₹{due.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</Text> : null}
              <Text style={[styles.tapHint, { color: colors.mutedText }]}>Tap card to view details →</Text>
            </View>
          </>
        )}
      </Pressable>
      {(onComplete || onDelete) ? (
        <View style={styles.cardActions}>
          {onDelete ? <Pressable accessibilityRole="button" accessibilityLabel={`Move wash W-${String(wash.wash_number).padStart(4, '0')} to Recycle Bin`} hitSlop={8} onPress={onDelete} style={[styles.deleteButton, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <SymbolView name={{ ios: 'trash.fill', android: 'delete', web: 'delete' }} size={16} tintColor={colors.danger} />
          </Pressable> : null}
          {onComplete ? <Pressable accessibilityRole="button" accessibilityLabel={`Mark wash W-${String(wash.wash_number).padStart(4, '0')} as completed`} disabled={completeDisabled} onPress={onComplete} style={[styles.completeButton, { backgroundColor: colors.primary, opacity: completeDisabled ? 0.55 : 1 }]}>
            <Text style={[styles.completeButtonText, { color: colors.onPrimary }]}>✓  Mark completed</Text>
          </Pressable> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14 },
  historyCard: { padding: 11, gap: 9 },
  historyContent: { gap: 9 },
  historyTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  historyIdentity: { gap: 2 },
  historyWashNo: { fontSize: 13, fontWeight: '900', letterSpacing: 0.4 },
  historyDate: { fontSize: 11, fontWeight: '600' },
  statusBadge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 4 },
  statusText: { fontSize: 9, fontWeight: '900', letterSpacing: 0.5 },
  historyVehicle: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  historyIcon: { width: 44, height: 44, borderWidth: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  historyEmoji: { fontSize: 24 },
  historyVehicleText: { flex: 1, gap: 2 },
  registration: { fontSize: 19, fontWeight: '900', letterSpacing: 0.2 },
  makeModel: { fontSize: 11, fontWeight: '600' },
  historyCustomer: { fontSize: 12, fontWeight: '700', paddingLeft: 53 },
  historyDivider: { height: StyleSheet.hairlineWidth },
  historyBottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  serviceBlock: { flex: 1, gap: 3 },
  amountBlock: { alignItems: 'flex-end', gap: 3 },
  fieldLabel: { fontSize: 8, fontWeight: '800', letterSpacing: 0.8 },
  serviceName: { fontSize: 12, fontWeight: '800' },
  totalAmount: { fontSize: 19, fontWeight: '900' },
  historyPaymentRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  paymentBadge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 4 },
  paymentText: { fontSize: 9, fontWeight: '900' },
  dueText: { fontSize: 10, fontWeight: '800' },
  tapHint: { marginLeft: 'auto', fontSize: 9, fontWeight: '600' },
  compactCard: { padding: 9 },
  compactContent: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  compactIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#64748B14' },
  compactEmoji: { fontSize: 21 },
  compactMain: { flex: 1, gap: 3 },
  compactTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  compactWashNo: { fontSize: 10, fontWeight: '900' },
  compactDate: { fontSize: 9, fontWeight: '600' },
  compactVehicle: { fontSize: 14, fontWeight: '900' },
  compactMeta: { fontSize: 10, fontWeight: '600' },
  compactBottom: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 2 },
  compactServiceBlock: { flex: 1, gap: 1 },
  compactServiceLabel: { fontSize: 7, fontWeight: '900', letterSpacing: 0.7 },
  compactService: { fontSize: 9, fontWeight: '600' },
  compactAmount: { fontSize: 12, fontWeight: '900' },
  compactPayment: { fontSize: 9, fontWeight: '900' },
  compactStatus: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 5, alignSelf: 'flex-start' },
  compactStatusText: { fontSize: 8, fontWeight: '900' },
  cardActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  deleteButton: { width: 32, height: 32, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  completeButton: { alignSelf: 'flex-end', borderRadius: 8, paddingHorizontal: 11, paddingVertical: 7, alignItems: 'center', justifyContent: 'center' },
  completeButtonText: { fontSize: 11, fontWeight: '900' },
});
