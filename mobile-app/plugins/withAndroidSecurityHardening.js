const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

/**
 * Hardens AndroidManifest.xml for House Of Munch Owner App:
 * - Explicitly disables Android Auto Backup (`android:allowBackup="false"`) so cached files
 *   are not backed up to cloud/ADB.
 * - Explicitly disables cleartext HTTP traffic (`android:usesCleartextTraffic="false"`)
 *   for release/production builds, allowing HTTP only when building in development mode.
 */
function withAndroidSecurityHardening(config) {
  return withAndroidManifest(config, (modConfig) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(modConfig.modResults);
    app.$["android:allowBackup"] = "false";

    const buildProfile = process.env.EAS_BUILD_PROFILE ?? "";
    const appEnv = process.env.EXPO_PUBLIC_APP_ENV ?? "";
    const isDevBuild = buildProfile === "development" || appEnv === "development";

    app.$["android:usesCleartextTraffic"] = isDevBuild ? "true" : "false";
    return modConfig;
  });
}

module.exports = withAndroidSecurityHardening;
