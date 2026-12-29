import { requireNativeModule } from 'expo';
import type { ContactPickerModule } from './index';

export default requireNativeModule<ContactPickerModule>('WcmContactPicker');
