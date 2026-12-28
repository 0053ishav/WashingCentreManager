import { requireNativeModule } from 'expo-modules-core';

export type DirectDownloadsModule = {
  requestNotificationPermission(): Promise<{ granted?: boolean; canAskAgain?: boolean }>;
  saveToDownloads(
    filename: string,
    mimeType: string,
    content: string,
    isBase64: boolean,
    showNotification?: boolean,
  ): Promise<string>;
};

export default requireNativeModule<DirectDownloadsModule>('DirectDownloads');
