module.exports = {
  preset: 'react-native',
  // React Navigation ships ES modules; jest must transpile them like it does
  // react-native's own packages (needed by __tests__/linking.test.ts).
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation)/)',
  ],
};
