import { ApiBearerAuth, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  and,
  catalogItems,
  eq,
  foodItemDetails,
  getDb,
  inventory,
  inventoryMovements,
  isNull,
  stores,
} from '@org/database';
import { assertMerchantAccess } from '@org/permissions';
import type { AuthenticatedIdentity } from '@org/types';
import { slugify, toMoneyString } from '@org/utils';
import { createCatalogItemSchema } from '@org/validation';
import { z } from 'zod';
import { AuthGuard, CurrentIdentity } from '../common/auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';

const updateInventorySchema = z.object({
  delta: z.number().int(),
  reason: z.enum(['restock', 'adjustment']),
});

@ApiTags('Catalog')
@Controller('catalog')
export class CatalogController {
  @Get('stores/:storeId/items')
  async listStoreItems(@Param('storeId') storeId: string) {
    const db = getDb();
    return db
      .select({
        id: catalogItems.id,
        storeId: catalogItems.storeId,
        name: catalogItems.name,
        slug: catalogItems.slug,
        description: catalogItems.description,
        itemType: catalogItems.itemType,
        basePrice: catalogItems.basePrice,
        currency: catalogItems.currency,
        isAvailable: catalogItems.isAvailable,
        quantityOnHand: inventory.quantityOnHand,
      })
      .from(catalogItems)
      .leftJoin(inventory, eq(inventory.catalogItemId, catalogItems.id))
      .where(and(eq(catalogItems.storeId, storeId), isNull(catalogItems.deletedAt)));
  }

  @Post('items')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async createItem(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Body(new ZodValidationPipe(createCatalogItemSchema))
    body: z.infer<typeof createCatalogItemSchema>,
  ) {
    const db = getDb();
    const [store] = await db.select().from(stores).where(eq(stores.id, body.storeId)).limit(1);

    if (!store) {
      throw new NotFoundException('Store not found');
    }

    assertMerchantAccess(identity, store.merchantAccountId, 'catalog:manage', {
      storeId: store.id,
      brandId: store.brandId,
    });

    return db.transaction(async (tx) => {
      const [item] = await tx
        .insert(catalogItems)
        .values({
          storeId: body.storeId,
          categoryId: body.categoryId ?? null,
          name: body.name,
          slug: `${slugify(body.name)}-${Date.now().toString(36)}`,
          description: body.description ?? null,
          itemType: body.itemType,
          basePrice: toMoneyString(body.basePrice),
          sku: body.sku ?? null,
          isAvailable: true,
        })
        .returning();

      if (body.itemType === 'food' || body.itemType === 'home_food') {
        await tx.insert(foodItemDetails).values({
          catalogItemId: item.id,
          preparationTimeMinutes: body.preparationTimeMinutes ?? 20,
          ingredients: body.ingredients ?? [],
          allergens: body.allergens ?? [],
          isVegetarian: body.isVegetarian ?? false,
        });
      }

      const [inv] = await tx
        .insert(inventory)
        .values({
          storeId: body.storeId,
          catalogItemId: item.id,
          quantityOnHand: body.stockQuantity,
          reservedQuantity: 0,
        })
        .returning();

      return { item, inventory: inv };
    });
  }

  @Patch('items/:itemId/inventory')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @ApiCookieAuth('allgo.session_token')
  async updateInventory(
    @CurrentIdentity() identity: AuthenticatedIdentity,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(updateInventorySchema))
    body: z.infer<typeof updateInventorySchema>,
  ) {
    const db = getDb();
    const [item] = await db.select().from(catalogItems).where(eq(catalogItems.id, itemId)).limit(1);

    if (!item) {
      throw new NotFoundException('Catalog item not found');
    }

    const [store] = await db.select().from(stores).where(eq(stores.id, item.storeId)).limit(1);

    if (!store) {
      throw new NotFoundException('Store not found');
    }

    assertMerchantAccess(identity, store.merchantAccountId, 'inventory:manage', {
      storeId: store.id,
    });

    return db.transaction(async (tx) => {
      const [inv] = await tx
        .select()
        .from(inventory)
        .where(eq(inventory.catalogItemId, itemId))
        .limit(1);

      if (!inv) {
        throw new NotFoundException('Inventory record not found');
      }

      const nextQty = Math.max(0, inv.quantityOnHand + body.delta);
      const [updated] = await tx
        .update(inventory)
        .set({ quantityOnHand: nextQty })
        .where(eq(inventory.id, inv.id))
        .returning();

      await tx.insert(inventoryMovements).values({
        inventoryId: inv.id,
        delta: body.delta,
        reason: body.reason,
      });

      return updated;
    });
  }
}
