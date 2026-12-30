import { type ConfigContext, type ExpoConfig } from "expo/config";

type AppVariant = "development" | "preview" | "production";

const variants: Record<AppVariant, { name: string; androidPackage: string; scheme: string }> = {
  development: {
    name: "Washing Centre Dev",
    androidPackage: "com.strngelabs.washingcentre.dev",
    scheme: "washingcentre-dev",
  },
  preview: {
    name: "Washing Centre Preview",
    androidPackage: "com.strngelabs.washingcentre.preview",
    scheme: "washingcentre-preview",
  },
  production: {
    name: "Washing Centre Manager",
    androidPackage: "com.strngelabs.washingcentre",
    scheme: "washingcentre",
  },
};

const productionRequiredEnv = [
  "EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "EXPO_PUBLIC_SUPABASE_URL",
  "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "EXPO_PUBLIC_PRIVACY_POLICY_URL",
  "EXPO_PUBLIC_TERMS_OF_SERVICE_URL",
] as const;

export default ({ config }: ConfigContext): ExpoConfig => {
  const requestedVariant = process.env.APP_VARIANT ?? "development";

  if (!Object.hasOwn(variants, requestedVariant)) {
    throw new Error(
      `Invalid APP_VARIANT "${requestedVariant}". Choose development, preview, or production.`,
    );
  }

  const variant = requestedVariant as AppVariant;
  const identity = variants[variant];

  if (variant === "production" && process.env.NODE_ENV === "production") {
    const missing = productionRequiredEnv.filter((key) => {
      const value = process.env[key];
      return !value?.trim() || value.includes("replace_me");
    });

    if (missing.length > 0) {
      throw new Error(
        `Production build is missing valid environment variables: ${missing.join(", ")}. Check apps/mobile/.env.production.local for local builds or the EAS production environment for cloud builds.`,
      );
    }
  }

  const configuredVersionCode = process.env.ANDROID_VERSION_CODE;
  const versionCode = configuredVersionCode
    ? Number(configuredVersionCode)
    : config.android?.versionCode;

  if (
    configuredVersionCode &&
    (!Number.isSafeInteger(versionCode) || Number(versionCode) < 1)
  ) {
    throw new Error("ANDROID_VERSION_CODE must be a positive integer.");
  }

  return {
    ...config,
    name: identity.name,
    slug: "washing-centre-manager",
    scheme: identity.scheme,
    plugins: [...(config.plugins ?? []), "./plugins/withAndroidLocalSigning"],
    android: {
      ...config.android,
      package: identity.androidPackage,
      ...(versionCode ? { versionCode } : {}),
    },
    extra: {
      ...config.extra,
      appVariant: variant,
    },
  };
};
