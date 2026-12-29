import { requireNativeModule } from 'expo';

export type PlayUpdateInfo = {
  updateAvailable: boolean;
  storeVersion?: number;
  flexibleAllowed?: boolean;
  immediateAllowed?: boolean;
  updateInProgress?: boolean;
};

export type PlayUpdatesModule = {
  checkForUpdate(): Promise<PlayUpdateInfo>;
  startFlexibleUpdate(): Promise<boolean>;
};

export default requireNativeModule<PlayUpdatesModule>('PlayUpdates');
