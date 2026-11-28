import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { DiscoveryService } from './discovery.service.js';
import { SearchQueryDto, SearchSuggestionsDto } from './dto/discovery.dto.js';

@Controller('v1/discovery')
export class DiscoveryController {
  constructor(private readonly discoveryService: DiscoveryService) {}

  @Get('search')
  async search(@Request() req: any, @Query() query: any) {
    const dto: SearchQueryDto = {
      q: query.q || '',
      verticalType: query.verticalType,
      latitude: query.latitude ? Number.parseFloat(query.latitude) : undefined,
      longitude: query.longitude ? Number.parseFloat(query.longitude) : undefined,
      radiusKm: query.radiusKm ? Number.parseFloat(query.radiusKm) : undefined,
      isVeg: query.isVeg === 'true' || query.isVeg === true,
      openNow: query.openNow === 'true' || query.openNow === true,
      minPrice: query.minPrice ? Number.parseFloat(query.minPrice) : undefined,
      maxPrice: query.maxPrice ? Number.parseFloat(query.maxPrice) : undefined,
      sortBy: query.sortBy,
      page: query.page ? Number.parseInt(query.page, 10) : 1,
      limit: query.limit ? Number.parseInt(query.limit, 10) : 20,
    };

    // Extract customer ID if Authorization header was sent
    let customerId: string | undefined;
    if (req.headers?.authorization?.startsWith('Bearer ')) {
      try {
        const token = req.headers.authorization.substring(7);
        const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString('utf8'));
        customerId = payload.userId || payload.id;
      } catch (err) {
        // Ignore unverified token for anonymous search
      }
    }

    return this.discoveryService.search(dto, customerId);
  }

  @Get('suggestions')
  async getSuggestions(@Query() query: any) {
    const dto: SearchSuggestionsDto = {
      q: query.q || '',
      verticalType: query.verticalType,
      limit: query.limit ? Number.parseInt(query.limit, 10) : 10,
    };
    return this.discoveryService.getSuggestions(dto);
  }

  @Get('outlets')
  async listOutlets(
    @Request() req: any,
    @Query('verticalType') verticalType?: string,
    @Query('latitude') latStr?: string,
    @Query('longitude') lngStr?: string,
    @Query('radiusKm') radiusKmStr?: string,
  ) {
    const lat = latStr ? Number.parseFloat(latStr) : undefined;
    const lng = lngStr ? Number.parseFloat(lngStr) : undefined;
    const radiusKm = radiusKmStr ? Number.parseFloat(radiusKmStr) : 15.0;
    let customerId: string | undefined;
    if (req.headers?.authorization?.startsWith('Bearer ')) {
      try {
        const token = req.headers.authorization.substring(7);
        const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString('utf8'));
        customerId = payload.userId || payload.id;
      } catch {
        // Ignore unverified token for anonymous browse
      }
    }
    return this.discoveryService.listOutlets(
      verticalType || 'FOOD',
      lat,
      lng,
      radiusKm,
      customerId,
    );
  }

  @Get('categories')
  async listCategories(@Query('verticalType') verticalType?: string) {
    return this.discoveryService.listCategories(verticalType || 'FOOD');
  }

  @Get('history')
  @UseGuards(JwtAuthGuard)
  async getSearchHistory(@Request() req: any) {
    const customerId = req.user?.userId || req.user?.id;
    return this.discoveryService.getSearchHistory(customerId);
  }

  @Delete('history')
  @UseGuards(JwtAuthGuard)
  async clearSearchHistory(@Request() req: any) {
    const customerId = req.user?.userId || req.user?.id;
    return this.discoveryService.clearSearchHistory(customerId);
  }

  @Get('favorites')
  @UseGuards(JwtAuthGuard)
  async getFavoriteStores(@Request() req: any) {
    const customerId = req.user?.userId || req.user?.id;
    return this.discoveryService.getFavoriteStores(customerId);
  }

  @Post('favorites/:outletId')
  @UseGuards(JwtAuthGuard)
  async toggleFavoriteStore(@Request() req: any, @Param('outletId') outletId: string) {
    const customerId = req.user?.userId || req.user?.id;
    return this.discoveryService.toggleFavoriteStore(customerId, outletId);
  }

  @Get('recently-viewed')
  @UseGuards(JwtAuthGuard)
  async getRecentlyViewedStores(@Request() req: any) {
    const customerId = req.user?.userId || req.user?.id;
    return this.discoveryService.getRecentlyViewedStores(customerId);
  }

  @Post('recently-viewed/:outletId')
  @UseGuards(JwtAuthGuard)
  async recordStoreView(@Request() req: any, @Param('outletId') outletId: string) {
    const customerId = req.user?.userId || req.user?.id;
    await this.discoveryService.recordStoreView(customerId, outletId);
    return { success: true };
  }

  @Get('resolve/:handle')
  async resolveHandle(@Param('handle') handle: string) {
    return this.discoveryService.resolveHandle(handle);
  }

  @Get('channels/:handle')
  async getChannelByHandle(@Request() req: any, @Param('handle') handle: string) {
    let customerId: string | undefined;
    if (req.headers?.authorization?.startsWith('Bearer ')) {
      try {
        const token = req.headers.authorization.substring(7);
        const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString('utf8'));
        customerId = payload.userId || payload.id;
      } catch {
        // Ignore unverified token
      }
    }
    return this.discoveryService.getChannelByHandle(handle, customerId);
  }

  @Get('subscriptions/feed')
  @UseGuards(JwtAuthGuard)
  async getSubscriptionsFeed(
    @Request() req: any,
    @Query('channelId') channelId?: string,
    @Query('verticalType') verticalType?: string,
    @Query('limit') limitStr?: string,
  ) {
    const customerId = req.user?.userId || req.user?.id;
    const limit = limitStr ? Number.parseInt(limitStr, 10) : undefined;
    return this.discoveryService.getSubscriptionsFeed(customerId, {
      channelId,
      verticalType,
      limit,
    });
  }

  @Get('subscriptions')
  @UseGuards(JwtAuthGuard)
  async listSubscriptions(@Request() req: any) {
    const customerId = req.user?.userId || req.user?.id;
    return this.discoveryService.listSubscriptions(customerId);
  }

  @Post('subscriptions')
  @UseGuards(JwtAuthGuard)
  async subscribe(
    @Request() req: any,
    @Body()
    body: {
      targetType?: 'MERCHANT' | 'OUTLET';
      targetId: string;
      notificationLevel?: 'ALL' | 'OFFERS' | 'NONE';
    },
  ) {
    const customerId = req.user?.userId || req.user?.id;
    return this.discoveryService.subscribe(customerId, {
      targetType: body.targetType || 'OUTLET',
      targetId: body.targetId,
      notificationLevel: body.notificationLevel,
    });
  }

  @Patch('subscriptions/:targetId/notifications')
  @UseGuards(JwtAuthGuard)
  async updateSubscriptionNotifications(
    @Request() req: any,
    @Param('targetId') targetId: string,
    @Body() body: { notificationLevel: 'ALL' | 'OFFERS' | 'NONE' },
  ) {
    const customerId = req.user?.userId || req.user?.id;
    return this.discoveryService.updateSubscriptionNotifications(
      customerId,
      targetId,
      body.notificationLevel,
    );
  }

  @Delete('subscriptions/:targetId')
  @UseGuards(JwtAuthGuard)
  async unsubscribe(@Request() req: any, @Param('targetId') targetId: string) {
    const customerId = req.user?.userId || req.user?.id;
    return this.discoveryService.unsubscribe(customerId, targetId);
  }
}
