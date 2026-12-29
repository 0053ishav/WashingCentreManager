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

// Android uses index.android.ts. Other platforms safely report no store update.
const PlayUpdates: PlayUpdatesModule = {
  async checkForUpdate() {
    return { updateAvailable: false };
  },
  async startFlexibleUpdate() {
    return false;
  },
};

export default PlayUpdates;
