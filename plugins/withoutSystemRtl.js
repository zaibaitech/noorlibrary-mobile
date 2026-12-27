const { withAndroidManifest, AndroidConfig } = require("expo/config-plugins");

/**
 * The app mirrors its own layout for Arabic, following the language chosen in the app. Android must not mirror it
 * a second time on phones whose system language is Arabic.
 */
module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults).$["android:supportsRtl"] = "false";
    return c;
  });
