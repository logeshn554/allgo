const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');
const { join } = require('path');
const webpack = require('webpack');

const optionalNestLazyImports = new Set([
  'class-validator',
  'class-transformer',
  'class-transformer/storage',
  'class-transformer/cjs/storage',
  '@fastify/static',
]);

module.exports = {
  output: {
    path: join(__dirname, 'dist'),
    clean: true,
    ...(process.env.NODE_ENV !== 'production' && {
      devtoolModuleFilenameTemplate: '[absolute-resource-path]',
    }),
  },
  externals: {
    '@nestjs/swagger': 'commonjs @nestjs/swagger',
    'swagger-ui-express': 'commonjs swagger-ui-express',
    'swagger-ui-dist': 'commonjs swagger-ui-dist',
  },
  resolve: {
    conditionNames: ['@org/source', 'import', 'require', 'node', 'default'],
    extensionAlias: {
      '.js': ['.ts', '.js'],
    },
  },
  plugins: [
    new webpack.IgnorePlugin({
      checkResource(resource) {
        if (optionalNestLazyImports.has(resource)) {
          try {
            require.resolve(resource);
          } catch {
            return true;
          }
        }
        return false;
      },
    }),
    new NxAppWebpackPlugin({
      target: 'node',
      compiler: 'tsc',
      main: './src/main.ts',
      tsConfig: './tsconfig.app.json',
      assets: ['./src/assets'],
      optimization: process.env.NODE_ENV === 'production',
      outputHashing: 'none',
      generatePackageJson: false,
      sourceMap: process.env.NODE_ENV !== 'production',
    }),
  ],
};
