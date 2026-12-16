
// Dynamically configure Google OAuth redirect schemes from .env.

const reverseGoogleClientId = (clientId) => {
  if (!clientId || typeof clientId !== "string") {
    return null;
  }

  const normalizedId = clientId.trim();

  const reversedId = normalizedId.replace(
    /\.apps\.googleusercontent\.com$/,
    ""
  );

  if (!reversedId || reversedId === normalizedId) {
    return null;
  }

  return `com.googleusercontent.apps.${reversedId}`;
};

module.exports = ({ config }) => {
  const androidScheme = reverseGoogleClientId(
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID
  );

  const iosScheme = reverseGoogleClientId(
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
  );

  return {
    ...config,
    scheme: [
      "fintrack",
      androidScheme,
      iosScheme,
    ].filter(Boolean),
  };
};
