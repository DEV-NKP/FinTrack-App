const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
// The Google Sheet template is bundled as a binary asset.
config.resolver.assetExts.push('xlsx');
module.exports = config;
