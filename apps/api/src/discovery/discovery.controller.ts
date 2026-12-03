import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  and,
  brands,
  eq,
  getDb,
  gte,
  ilike,
  isNull,
  lte,
  merchantAccounts,
  storeLocations,
  stores,
} from '@org/database';
import { getBoundingBox } from '@org/location';
import { haversineDistanceKm } from '@org/utils';
import { nearbyDiscoverySchema } from '@org/validation';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

@ApiTags('Discovery')
@Controller('discovery')
export class DiscoveryController {
  @Get('nearby')
  async findNearbyStores(
    @Query(new ZodValidationPipe(nearbyDiscoverySchema))
    query: z.infer<typeof nearbyDiscoverySchema>,
  ) {
    const db = getDb();
    const bbox = getBoundingBox(
      { latitude: query.latitude, longitude: query.longitude },
      query.radiusKm,
    );

    const conditions = [
      eq(stores.isDiscoverable, true),
      eq(stores.verificationStatus, 'approved'),
      isNull(stores.deletedAt),
      gte(storeLocations.latitude, bbox.minLat),
      lte(storeLocations.latitude, bbox.maxLat),
      gte(storeLocations.longitude, bbox.minLon),
      lte(storeLocations.longitude, bbox.maxLon),
    ];

    if (query.businessType) {
      conditions.push(eq(merchantAccounts.businessType, query.businessType));
    }
    if (query.brandId) {
      conditions.push(eq(stores.brandId, query.brandId));
    }
    if (query.search) {
      conditions.push(ilike(stores.name, `%${query.search}%`));
    }

    const rows = await db
      .select({
        storeId: stores.id,
        storeName: stores.name,
        slug: stores.slug,
        merchantAccountId: stores.merchantAccountId,
        businessType: merchantAccounts.businessType,
        brandId: stores.brandId,
        brandName: brands.name,
        latitude: storeLocations.latitude,
        longitude: storeLocations.longitude,
        city: storeLocations.city,
        hideExactAddress: storeLocations.hideExactAddress,
        addressLine1: storeLocations.addressLine1,
        serviceRadiusKm: stores.serviceRadiusKm,
        isOpen: stores.isOpen,
        ratingAverage: stores.ratingAverage,
        ratingCount: stores.ratingCount,
      })
      .from(stores)
      .innerJoin(merchantAccounts, eq(stores.merchantAccountId, merchantAccounts.id))
      .innerJoin(storeLocations, eq(storeLocations.storeId, stores.id))
      .leftJoin(brands, eq(stores.brandId, brands.id))
      .where(and(...conditions))
      .limit(100);

    return rows
      .map((row) => {
        const distanceKm = haversineDistanceKm(
          { latitude: query.latitude, longitude: query.longitude },
          { latitude: row.latitude, longitude: row.longitude },
        );
        return {
          storeId: row.storeId,
          storeName: row.storeName,
          slug: row.slug,
          merchantAccountId: row.merchantAccountId,
          businessType: row.businessType,
          brandId: row.brandId,
          brandName: row.brandName,
          city: row.city,
          // Never expose exact address when hideExactAddress is enabled (e.g. home kitchens)
          publicArea: row.hideExactAddress ? row.city : row.addressLine1,
          distanceKm,
          serviceRadiusKm: row.serviceRadiusKm,
          isServiceable: distanceKm <= row.serviceRadiusKm,
          isOpen: row.isOpen,
          ratingAverage: row.ratingAverage,
          ratingCount: row.ratingCount,
        };
      })
      .filter((item) => item.distanceKm <= query.radiusKm)
      .toSorted((a, b) => a.distanceKm - b.distanceKm);
  }

  @Get('brands')
  async listBrands() {
    const db = getDb();
    return db
      .select()
      .from(brands)
      .where(and(eq(brands.isActive, true), isNull(brands.deletedAt)));
  }
}
