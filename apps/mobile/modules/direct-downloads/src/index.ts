import { requireNativeModule } from 'expo-modules-core';

export type DirectDownloadsModule = {
  saveToDownloads(filename: string, mimeType: string, content: string, isBase64: boolean): Promise<string>;
};

export default requireNativeModule<DirectDownloadsModule>('DirectDownloads');
