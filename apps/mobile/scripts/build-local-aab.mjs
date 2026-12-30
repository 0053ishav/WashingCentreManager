import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const mobileRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const versionCodeIndex = args.indexOf("--version-code");
const versionCode = versionCodeIndex >= 0 ? args[versionCodeIndex + 1] : undefined;

if (!versionCode || !/^\d+$/.test(versionCode) || Number(versionCode) < 1) {
  console.error("Usage: pnpm android:bundle:production:local -- --version-code <next-play-store-version-code>");
  process.exit(1);
}

const productionEnvFile = join(mobileRoot, ".env.production.local");
if (!existsSync(productionEnvFile)) {
  console.error("Missing apps/mobile/.env.production.local. Create it with the production EXPO_PUBLIC_* values first.");
  process.exit(1);
}

const signingEnvPath = process.env.ANDROID_SIGNING_ENV_FILE;
if (!signingEnvPath) {
  console.error("Set ANDROID_SIGNING_ENV_FILE to the path of your external signing env file.");
  process.exit(1);
}

const resolvedSigningEnvPath = resolve(signingEnvPath);
if (!existsSync(resolvedSigningEnvPath)) {
  console.error("The file referenced by ANDROID_SIGNING_ENV_FILE does not exist.");
  process.exit(1);
}

const signingValues = {};
for (const line of readFileSync(resolvedSigningEnvPath, "utf8").split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const separator = trimmed.indexOf("=");
  if (separator < 1) continue;
  const key = trimmed.slice(0, separator).trim();
  let value = trimmed.slice(separator + 1).trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  signingValues[key] = value;
}

const requiredSigningValues = [
  "ANDROID_KEYSTORE_FILE",
  "ANDROID_KEYSTORE_PASSWORD",
  "ANDROID_KEY_ALIAS",
  "ANDROID_KEY_PASSWORD",
];
const missing = requiredSigningValues.filter((key) => !signingValues[key]);
if (missing.length > 0) {
  console.error(`Signing env file is missing: ${missing.join(", ")}.`);
  process.exit(1);
}

const keystorePath = isAbsolute(signingValues.ANDROID_KEYSTORE_FILE)
  ? signingValues.ANDROID_KEYSTORE_FILE
  : resolve(dirname(resolvedSigningEnvPath), signingValues.ANDROID_KEYSTORE_FILE);
if (!existsSync(keystorePath)) {
  console.error("The configured Android keystore file does not exist.");
  process.exit(1);
}

const env = {
  ...process.env,
  ...signingValues,
  ANDROID_KEYSTORE_FILE: keystorePath,
  ANDROID_LOCAL_SIGNING: "true",
  ANDROID_VERSION_CODE: versionCode,
  APP_VARIANT: "production",
  NODE_ENV: "production",
};

const expoCli = join(mobileRoot, "node_modules", "expo", "bin", "cli");
if (!existsSync(expoCli)) {
  console.error("Expo CLI not found. Run pnpm install from the workspace root.");
  process.exit(1);
}

function run(command, commandArgs, cwd) {
  const result = spawnSync(command, commandArgs, {
    cwd,
    env,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log("Generating Android native project with production configuration...");
run(process.execPath, [expoCli, "prebuild", "--platform", "android"], mobileRoot);

const androidRoot = join(mobileRoot, "android");
const gradleCommand = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
run(gradleCommand, [":app:bundleRelease"], androidRoot);

const output = join(androidRoot, "app", "build", "outputs", "bundle", "release", "app-release.aab");
if (!existsSync(output)) {
  console.error("Gradle completed, but the expected AAB was not found at:", output);
  process.exit(1);
}

console.log("\nProduction AAB created:", output);
console.log("Version code:", versionCode);
