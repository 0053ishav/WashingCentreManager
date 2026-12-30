# Local production Android AAB

Build a signed production Android App Bundle on Windows without EAS Build credits. Existing EAS cloud-build profiles remain available.

## Keep secrets outside Git

- Store public app configuration in `apps/mobile/.env.production.local`. This file is already ignored by Git.
- Keep the production upload keystore outside the repository.
- Keep signing credentials in a separate file outside the repository, for example `C:\\AndroidSigning\\wcm-production-signing.env`.
- Never commit the keystore or signing env file.

The external signing env file must contain:

```dotenv
ANDROID_KEYSTORE_FILE=C:\\AndroidSigning\\washing-centre-manager\\production-upload-key.jks
ANDROID_KEYSTORE_PASSWORD=your-keystore-password
ANDROID_KEY_ALIAS=your-key-alias
ANDROID_KEY_PASSWORD=your-key-password
```

Protect this file with your Windows account permissions and keep a secure backup. Do not paste its contents into chat or GitHub.

## Build from PowerShell

From the repository root:

```powershell
$env:ANDROID_SIGNING_ENV_FILE = "C:\\AndroidSigning\\wcm-production-signing.env"
```

Find the current `versionCode` in Google Play Console and choose the next unused integer. It must be higher than every version code already uploaded. Then run:

```powershell
pnpm --filter mobile android:bundle:production:local -- --version-code 123
```

Replace `123` with the actual next version code. The script loads the external signing values, runs Expo prebuild with production environment settings, configures local release signing, builds Gradle `:app:bundleRelease`, and verifies the output.

Expected output:

`apps/mobile/android/app/build/outputs/bundle/release/app-release.aab`

## Safety and EAS compatibility

- Local signing is activated only when `ANDROID_LOCAL_SIGNING=true`; EAS cloud builds continue to use EAS-managed credentials.
- Production package ID: `com.strngelabs.washingcentre`.
- Never put a Supabase service-role key in an `EXPO_PUBLIC_*` variable. Only publishable client keys belong in the app.
- This script intentionally does not use `expo prebuild --clean`, which could delete local generated-native changes.
- Local builds do not use EAS remote version auto-increment. Always supply a version code higher than the latest one in Play Console.
