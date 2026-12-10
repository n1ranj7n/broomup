// Expo SDK 52+ detects npm workspaces automatically; this file only exists so the config is explicit.
const { getDefaultConfig } = require('expo/metro-config');
module.exports = getDefaultConfig(__dirname);
