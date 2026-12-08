import { z } from 'zod';
import { PARTNER_CAPABILITIES } from '@org/constants';

export const partnerOnboardingSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  serviceLatitude: z.number().min(-90).max(90),
  serviceLongitude: z.number().min(-180).max(180),
  capabilities: z.array(z.enum([PARTNER_CAPABILITIES.DELIVERY, PARTNER_CAPABILITIES.RIDE])).min(1),
  vehicle: z.object({
    vehicleType: z.enum(['bicycle', 'scooter', 'motorcycle', 'car', 'van']),
    make: z.string().trim().min(1).max(60),
    model: z.string().trim().min(1).max(60),
    registrationNumber: z.string().trim().min(4).max(30),
    color: z.string().trim().max(30).optional(),
  }),
});

export const partnerAvailabilitySchema = z.object({
  isOnline: z.boolean(),
  activeCapability: z.enum([PARTNER_CAPABILITIES.DELIVERY, PARTNER_CAPABILITIES.RIDE]).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export const uploadPartnerDocumentSchema = z.object({
  documentType: z.enum(['driving_license', 'national_id', 'police_clearance']),
  documentNumber: z.string().trim().min(2).max(60).optional(),
  documentUrl: z.string().url(),
});

export const requestPayoutSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().trim().length(3).optional(),
});

export const deliveryProofSchema = z.object({
  recipientName: z.string().trim().min(1).max(120).optional(),
  photoUrl: z.string().url().optional(),
  otpVerified: z.string().trim().min(4).max(12).optional(),
  notes: z.string().trim().max(300).optional(),
});
