import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import ContactPickerNative from '@/modules/contact-picker/src';

export type PickedPhoneContact = {
  name: string;
  phone: string;
};

type ContactPickerProps = {
  visible: boolean;
  onClose: () => void;
  onSelect: (contact: PickedPhoneContact) => void;
};

/** Opens Android's native phone-number contact picker; no full address-book read. */
export function ContactPicker({ visible, onClose, onSelect }: ContactPickerProps) {
  const launched = useRef(false);
  const callbacks = useRef({ onClose, onSelect });
  callbacks.current = { onClose, onSelect };

  useEffect(() => {
    if (!visible || launched.current) return;
    launched.current = true;
    let active = true;

    void ContactPickerNative.pickPhoneContact()
      .then((contact) => {
        if (active && contact) callbacks.current.onSelect(contact);
      })
      .catch((error: unknown) => {
        if (active) {
          Alert.alert(
            'Could not open contacts',
            error instanceof Error ? error.message : 'Please try again or enter the number manually.',
          );
        }
      })
      .finally(() => {
        if (active) {
          launched.current = false;
          callbacks.current.onClose();
        }
      });

    return () => {
      active = false;
    };
  }, [visible]);

  return null;
}
