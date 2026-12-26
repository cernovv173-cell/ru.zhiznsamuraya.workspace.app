const mobileConfig = require("../mobile/config/mobile.json");

const apiBaseUrl = (process.env.EXPO_PUBLIC_API_URL || mobileConfig.url).replace(/\/+$/u, "");

module.exports = ({ config }) => ({
  ...config,
  extra: {
    ...config.extra,
    apiBaseUrl,
  },
});
