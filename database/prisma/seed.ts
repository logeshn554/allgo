import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Role, TwoFactorPolicy } from '../src/generated/prisma/client';

config();

async function main() {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to run database seed');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    await prisma.authSettings.upsert({
      where: { id: 'global' },
      update: {},
      create: {
        id: 'global',
        phoneOtpEnabled: true,
        emailOtpEnabled: true,
        emailPasswordEnabled: true,
        oauthEnabled: true,
        allowSelfSignup: true,
        twoFactorPolicy: TwoFactorPolicy.OPTIONAL,
      },
    });

    await Promise.all(
      (['customer', 'merchant', 'driver', 'admin'] as const).map((appId) =>
        prisma.appAuthSettings.upsert({
          where: { appId },
          update: appId === 'admin' ? { phoneEnabled: true, otpEnabled: true } : {},
          create: {
            appId,
            phoneEnabled: true,
            emailEnabled: true,
            passwordEnabled: true,
            otpEnabled: true,
            oauthEnabled: true,
            allowedOAuthProviders: ['google'],
            allowSelfSignup: appId !== 'admin',
            twoFactorPolicy:
              appId === 'admin' ? TwoFactorPolicy.REQUIRED_FOR_ADMINS : TwoFactorPolicy.OPTIONAL,
            twoStepMethods: ['totp', 'phone_otp', 'email_otp'],
          },
        }),
      ),
    );

    await prisma.user.upsert({
      where: { email: 'admin@allgo.local' },
      update: {},
      create: {
        email: 'admin@allgo.local',
        name: 'Allgo Admin',
        passwordHash: 'change-me-on-first-auth-impl',
        role: Role.ADMIN,
      },
    });

    const merchantOwner = await prisma.user.upsert({
      where: { email: 'merchant@allgo.local' },
      update: {},
      create: {
        email: 'merchant@allgo.local',
        name: 'Demo Merchant Owner',
        passwordHash: 'change-me-on-first-auth-impl',
        role: Role.MERCHANT,
      },
    });

    const merchant = await prisma.merchant.upsert({
      where: { ownerId: merchantOwner.id },
      update: {},
      create: {
        ownerId: merchantOwner.id,
        name: 'Allgo Demo Kitchen',
        address: '100 Market Street',
        isOpen: true,
      },
    });

    const existingProducts = await prisma.product.count({
      where: { merchantId: merchant.id },
    });

    if (existingProducts === 0) {
      await prisma.product.createMany({
        data: [
          {
            merchantId: merchant.id,
            sku: 'ALLGO-BURGER-01',
            name: 'Signature Burger',
            description: 'Chargrilled burger with house sauce',
            priceCents: 1299,
            taxRatePercent: 5,
            isAvailable: true,
          },
          {
            merchantId: merchant.id,
            sku: 'ALLGO-FRIES-01',
            name: 'Crispy Fries',
            description: 'Seasoned sea-salt fries',
            priceCents: 499,
            taxRatePercent: 5,
            isAvailable: true,
          },
        ],
      });
    }

    await prisma.user.upsert({
      where: { email: 'customer@allgo.local' },
      update: {},
      create: {
        email: 'customer@allgo.local',
        name: 'Demo Customer',
        passwordHash: 'change-me-on-first-auth-impl',
        role: Role.CUSTOMER,
      },
    });

    process.stdout.write('Seed completed successfully.\n');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
