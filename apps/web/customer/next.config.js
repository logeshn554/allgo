//@ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  compress: true,
  productionBrowserSourceMaps: false,
  images: {
    unoptimized: true,
  },
  experimental: {
    optimizePackageImports: [
      '@heroui/react',
      '@org/ui-web',
      '@org/app-core',
      '@org/utils',
      '@org/constants',
    ],
  },
  transpilePackages: [
    '@org/ui-web',
    '@org/app-core',
    '@org/auth',
    '@org/api-client',
    '@org/constants',
    '@org/types',
    '@org/utils',
  ],
};

module.exports = nextConfig;
