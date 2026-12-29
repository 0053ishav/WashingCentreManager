import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Contact, requestPermissionsAsync } from 'expo-contacts';
import { useAppTheme } from '@/theme';

export type PickedPhoneContact = {
  name: string;
  phone: string;
};

type ContactPickerProps = {
  visible: boolean;
  onClose: () => void;
  onSelect: (contact: PickedPhoneContact) => void;
};

type ContactOption = {
  id: string;
  name: string;
  phoneNumbers: string[];
};

export function ContactPicker({ visible, onClose, onSelect }: ContactPickerProps) {
  const { colors } = useAppTheme();
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setLoading(true);
    setError(null);
    setSearch('');

    void (async () => {
      try {
        const permission = await requestPermissionsAsync();
        if (!permission.granted) {
          if (active) setError('Contacts permission was not granted. You can still enter customer details manually.');
          return;
        }

        const result = await Contact.getAll({ limit: 1000 });
        const contactOptions = await Promise.all(result.map(async (contact, index) => {
          const [name, phones] = await Promise.all([
            contact.getFullName(),
            contact.getPhones(),
          ]);

          // Android contacts can expose the same number more than once (for
          // example, through duplicated phone entries or differently formatted
          // values). Keep the first display value and deduplicate by digits.
          const seenPhoneNumbers = new Set<string>();
          const phoneNumbers = phones
            .map((item) => item.number?.trim() ?? '')
            .filter((number) => {
              if (!number) return false;
              let canonical = number.replace(/\\D/g, '');
              if (canonical.length === 12 && canonical.startsWith('91')) {
                canonical = canonical.slice(2);
              } else if (canonical.length === 11 && canonical.startsWith('0')) {
                canonical = canonical.slice(1);
              }
              if (!canonical || seenPhoneNumbers.has(canonical)) return false;
              seenPhoneNumbers.add(canonical);
              return true;
            });

          return {
            id: contact.id || String(index),
            name: name?.trim() || 'Unnamed contact',
            phoneNumbers,
          };
        }));
        if (!active) return;
        setContacts(contactOptions.sort((a, b) => a.name.localeCompare(b.name)));
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load phone contacts.');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => { active = false; };
  }, [visible]);

  const filteredContacts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return contacts;
    return contacts.filter((contact) =>
      contact.name.toLowerCase().includes(term) ||
      contact.phoneNumbers.some((phone) => phone.toLowerCase().includes(term)),
    );
  }, [contacts, search]);

  const choose = (contact: ContactOption, phone: string) => {
    onSelect({ name: contact.name, phone });
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.title, { color: colors.text }]}>Select phone contact</Text>
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>Choose a contact and phone number to fill in customer details.</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close contacts" onPress={onClose} hitSlop={8}>
              <Text style={{ color: colors.mutedText, fontSize: 25 }}>×</Text>
            </Pressable>
          </View>

          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search name or phone number"
            placeholderTextColor={colors.mutedText}
            autoCorrect={false}
            style={[styles.search, { color: colors.text, backgroundColor: colors.background, borderColor: colors.border }]}
          />

          {loading ? <ActivityIndicator color={colors.primary} style={{ marginVertical: 28 }} /> : null}
          {!loading && error ? (
            <View style={styles.message}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>Can't access contacts</Text>
              <Text style={[styles.subtitle, { color: colors.mutedText }]}>{error}</Text>
            </View>
          ) : null}
          {!loading && !error && !filteredContacts.length ? (
            <Text style={[styles.subtitle, { color: colors.mutedText, paddingVertical: 20, textAlign: 'center' }]}>
              {contacts.length ? 'No matching contacts.' : 'No contacts with available details were found.'}
            </Text>
          ) : null}

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
            {!loading && !error ? filteredContacts.map((contact) => (
              <View key={contact.id} style={[styles.contactRow, { borderColor: colors.border }]}>
                <Text style={[styles.contactName, { color: colors.text }]}>{contact.name}</Text>
                {contact.phoneNumbers.length ? contact.phoneNumbers.map((phone, index) => (
                  <Pressable key={index} accessibilityRole="button" onPress={() => choose(contact, phone)} style={styles.phoneOption}>
                    <Text style={{ color: colors.mutedText, fontSize: 12 }}>{phone}</Text>
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>Select</Text>
                  </Pressable>
                )) : (
                  <Pressable accessibilityRole="button" onPress={() => choose(contact, '')} style={styles.phoneOption}>
                    <Text style={{ color: colors.mutedText, fontSize: 12 }}>No phone number</Text>
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>Select name</Text>
                  </Pressable>
                )}
              </View>
            )) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000088' },
  sheet: { maxHeight: '88%', minHeight: '55%', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, padding: 16, gap: 13 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { fontSize: 18, fontWeight: '800' },
  subtitle: { fontSize: 11, lineHeight: 17 },
  search: { minHeight: 46, borderWidth: 1, borderRadius: 11, paddingHorizontal: 12, fontSize: 14 },
  message: { gap: 6, paddingVertical: 14 },
  contactRow: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8, gap: 5 },
  contactName: { fontSize: 13, fontWeight: '800' },
  phoneOption: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, borderRadius: 8 },
});
