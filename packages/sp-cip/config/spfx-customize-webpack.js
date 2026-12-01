const path = require('path');
const DuplicatePackageCheckerPlugin = require('duplicate-package-checker-webpack-plugin');

module.exports = (webpackConfig) => {
  webpackConfig.resolve.alias = {
    ...webpackConfig.resolve.alias,
    '@fluentui': path.resolve(__dirname, '../node_modules/@fluentui'),
    react: path.resolve(__dirname, '../node_modules/react'),
    'react-dom': path.resolve(__dirname, '../node_modules/react-dom'),
    tslib: path.resolve(__dirname, '../node_modules/tslib')
  };

  webpackConfig.plugins.push(new DuplicatePackageCheckerPlugin({
    emitError: true,
    exclude: (instance) => instance.name.includes('@fluentui') || instance.name.includes('@microsoft')
  }));
};
