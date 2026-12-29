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

  useEffect(() => {
    if (!visible || launched.current) return;
    launched.current = true;
    let active = true;

    void ContactPickerNative.pickPhoneContact()
      .then((contact) => {
        if (active && contact) onSelect(contact);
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
        if (active) onClose();
      });

    return () => {
      active = false;
      launched.current = false;
    };
  }, [visible, onClose, onSelect]);

  return null;
}
