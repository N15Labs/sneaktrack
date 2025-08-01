module.exports = {
    root: true,
    parserOptions: {
      project: ['./tsconfig.json'],
      tsconfigRootDir: __dirname,
    },
    extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
  };
  