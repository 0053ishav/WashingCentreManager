export type PickedPhoneContact = {
  name: string;
  phone: string;
};

export type ContactPickerModule = {
  pickPhoneContact(): Promise<PickedPhoneContact | null>;
};

const ContactPicker: ContactPickerModule = {
  async pickPhoneContact() {
    return null;
  },
};

export default ContactPicker;
