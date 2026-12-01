// Adds the Google OAuth redirect schemes (reversed client IDs) from .env so you never edit them by hand.
const reverse = (id) => (id ? 'com.googleusercontent.apps.' + id.replace('.apps.googleusercontent.com', '') : null);
module.exports = ({ config }) => ({
  ...config,
  scheme: ['fintrack', reverse(process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID), reverse(process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID)].filter(Boolean),
});
