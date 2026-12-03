import type {
  AccountStatus,
  AppId,
  MerchantBusinessType,
  MerchantRole,
  PartnerCapability,
  PlatformRole,
  VerificationStatus,
} from '@org/constants';
import {
  customerProfiles,
  eq,
  getDb,
  merchantAccounts,
  merchantMembers,
  mobilityPartnerProfiles,
  partnerAvailability,
  partnerServiceCapabilities,
  platformStaffProfiles,
  userAppAccess,
} from '@org/database';
import type { AuthenticatedIdentity } from '@org/types';
import { isPlaceholderEmail } from '@org/utils';
import { getAuthServer } from './server.js';

export async function resolveAuthenticatedIdentity(
  headers: Headers,
): Promise<AuthenticatedIdentity | null> {
  const auth = getAuthServer();
  const sessionResult = await auth.api.getSession({ headers });
  if (!sessionResult?.user || !sessionResult.session) {
    return null;
  }

  const db = getDb();
  const authUser = sessionResult.user;

  const [appAccessRows, staffRows, customerRows, membershipRows, partnerRows] = await Promise.all([
    db.select().from(userAppAccess).where(eq(userAppAccess.userId, authUser.id)),
    db
      .select()
      .from(platformStaffProfiles)
      .where(eq(platformStaffProfiles.userId, authUser.id))
      .limit(1),
    db.select().from(customerProfiles).where(eq(customerProfiles.userId, authUser.id)).limit(1),
    db
      .select({
        id: merchantMembers.id,
        merchantAccountId: merchantMembers.merchantAccountId,
        role: merchantMembers.role,
        brandId: merchantMembers.brandId,
        storeId: merchantMembers.storeId,
        status: merchantMembers.status,
        merchantName: merchantAccounts.businessName,
        businessType: merchantAccounts.businessType,
        verificationStatus: merchantAccounts.verificationStatus,
      })
      .from(merchantMembers)
      .innerJoin(merchantAccounts, eq(merchantMembers.merchantAccountId, merchantAccounts.id))
      .where(eq(merchantMembers.userId, authUser.id)),
    db
      .select()
      .from(mobilityPartnerProfiles)
      .where(eq(mobilityPartnerProfiles.userId, authUser.id))
      .limit(1),
  ]);

  let mobilityPartnerSummary: AuthenticatedIdentity['mobilityPartner'] = null;
  const partner = partnerRows[0];
  if (partner) {
    const [caps, availRows] = await Promise.all([
      db
        .select()
        .from(partnerServiceCapabilities)
        .where(eq(partnerServiceCapabilities.partnerId, partner.id)),
      db
        .select()
        .from(partnerAvailability)
        .where(eq(partnerAvailability.partnerId, partner.id))
        .limit(1),
    ]);
    const avail = availRows[0];
    mobilityPartnerSummary = {
      id: partner.id,
      fullName: partner.fullName,
      verificationStatus: partner.verificationStatus as VerificationStatus,
      capabilities: caps.map((c) => c.capability as PartnerCapability),
      isOnline: avail?.isOnline ?? false,
      activeCapability: (avail?.activeCapability as PartnerCapability | null) ?? null,
    };
  }

  const staff = staffRows[0];
  const customer = customerRows[0];

  return {
    userId: authUser.id,
    sessionId: sessionResult.session.id,
    name: authUser.name,
    email: authUser.email,
    isPlaceholderEmail: isPlaceholderEmail(authUser.email),
    phoneNumber: (authUser as { phoneNumber?: string | null }).phoneNumber ?? null,
    phoneNumberVerified: Boolean(
      (authUser as { phoneNumberVerified?: boolean | null }).phoneNumberVerified,
    ),
    role: (authUser as { role?: string | null }).role ?? null,
    banned: Boolean((authUser as { banned?: boolean | null }).banned),
    appAccess: appAccessRows.map((a) => ({
      appId: a.appId as AppId,
      status: a.status as AccountStatus,
      onboardingCompleted: a.onboardingCompleted,
    })),
    platformStaff: staff
      ? {
          id: staff.id,
          role: staff.role as PlatformRole,
          department: staff.department,
          status: staff.status as AccountStatus,
        }
      : null,
    customerProfile: customer
      ? {
          id: customer.id,
          displayName: customer.displayName,
          contactEmail: customer.contactEmail,
          defaultLatitude: customer.defaultLatitude,
          defaultLongitude: customer.defaultLongitude,
          status: customer.status as AccountStatus,
        }
      : null,
    merchantMemberships: membershipRows.map((m) => ({
      id: m.id,
      merchantAccountId: m.merchantAccountId,
      merchantName: m.merchantName,
      businessType: m.businessType as MerchantBusinessType,
      role: m.role as MerchantRole,
      brandId: m.brandId,
      storeId: m.storeId,
      status: m.status as AccountStatus,
      verificationStatus: m.verificationStatus as VerificationStatus,
    })),
    mobilityPartner: mobilityPartnerSummary,
  };
}
