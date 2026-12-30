const { withAppBuildGradle } = require("@expo/config-plugins");

const SIGNING_MARKER = "// WCM_LOCAL_RELEASE_SIGNING";

module.exports = function withAndroidLocalSigning(config) {
  if (process.env.ANDROID_LOCAL_SIGNING !== "true") {
    return config;
  }

  const required = [
    "ANDROID_KEYSTORE_FILE",
    "ANDROID_KEYSTORE_PASSWORD",
    "ANDROID_KEY_ALIAS",
    "ANDROID_KEY_PASSWORD",
  ];
  const missing = required.filter((key) => !process.env[key]?.trim());

  if (missing.length > 0) {
    throw new Error(
      `Local Android signing is enabled, but these variables are missing: ${missing.join(", ")}.`,
    );
  }

  return withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;

    if (contents.includes(SIGNING_MARKER)) {
      return modConfig;
    }

    const androidBlock = /android\s*\{/;
    if (!androidBlock.test(contents)) {
      throw new Error("Could not find the android { } block in app/build.gradle.");
    }

    const signingConfig = `
    ${SIGNING_MARKER}
    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_FILE"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
`;

    contents = contents.replace(androidBlock, (match) => `${match}${signingConfig}`);

    const buildTypesIndex = contents.indexOf("buildTypes");
    const releaseIndex = contents.indexOf("release {", buildTypesIndex);
    if (buildTypesIndex < 0 || releaseIndex < 0) {
      throw new Error("Could not find the release build type in app/build.gradle.");
    }

    const releaseSigningMatch = contents.slice(releaseIndex).match(/signingConfig\s+signingConfigs\.debug/);
    if (!releaseSigningMatch || releaseSigningMatch.index === undefined) {
      throw new Error(
        "Could not find the default release signingConfig to replace. Review the generated app/build.gradle template before building.",
      );
    }

    const absoluteIndex = releaseIndex + releaseSigningMatch.index;
    contents =
      contents.slice(0, absoluteIndex) +
      "signingConfig signingConfigs.release" +
      contents.slice(absoluteIndex + releaseSigningMatch[0].length);

    modConfig.modResults.contents = contents;
    return modConfig;
  });
};
