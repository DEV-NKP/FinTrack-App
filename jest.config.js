/** Screen tests: render real screens with React Native Testing Library. Pure logic is tested separately with `tsx` in __tests__/. */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/__screens__/**/*.test.tsx'],
  setupFiles: ['<rootDir>/__screens__/setup.ts'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg|react-native-safe-area-context|zustand))',
  ],
};
