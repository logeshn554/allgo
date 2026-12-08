//@ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {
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
