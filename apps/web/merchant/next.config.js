//@ts-check

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: [
    '@org/ui-web',
    '@org/types',
    '@org/constants',
    '@org/validation',
    '@org/utils',
    '@org/api-client',
  ],
};

module.exports = nextConfig;
