export type AccessMode = 'full' | 'picker';

export const CONFIG = {
  appName: 'FinTrack',
  accessMode: (process.env.EXPO_PUBLIC_ACCESS_MODE ?? 'full') as AccessMode,
  google: {
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? '',
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',
  },
  template: { name: 'FinanceTrackerPro', version: '1.2.0' },
  website: (process.env.EXPO_PUBLIC_WEBSITE_URL || 'https://getfintrack.pages.dev').replace(/\/+$/, ''),
  /** Public pages. These exact URLs go in the Play Console / App Store Connect listing and the Google OAuth consent screen. */
  links: {
    privacy: `${(process.env.EXPO_PUBLIC_WEBSITE_URL || 'https://getfintrack.pages.dev').replace(/\/+$/, '')}/privacy`,
    terms: `${(process.env.EXPO_PUBLIC_WEBSITE_URL || 'https://getfintrack.pages.dev').replace(/\/+$/, '')}/terms`,
    deleteData: `${(process.env.EXPO_PUBLIC_WEBSITE_URL || 'https://getfintrack.pages.dev').replace(/\/+$/, '')}/delete-data`,
  },
  developer: { name: 'Niloy Kanti Paul', url: 'https://dev-nkp.github.io/' },
  supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? 'support@fintrack.example.com',
  api: {
    sheets: 'https://sheets.googleapis.com/v4/spreadsheets',
    drive: 'https://www.googleapis.com/drive/v3',
    upload: 'https://www.googleapis.com/upload/drive/v3/files',
    userinfo: 'https://openidconnect.googleapis.com/v1/userinfo',
  },
} as const;

export const SCOPES: string[] =
  CONFIG.accessMode === 'full'
    ? [
        'openid',
        'email',
        'profile',
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/spreadsheets',
      ]
    : ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/drive.file'];
