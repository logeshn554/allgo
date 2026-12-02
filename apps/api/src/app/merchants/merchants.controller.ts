import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES } from '@org/constants';
import type { AuthUser } from '@org/types';
import { CurrentUser, Public, Roles } from '../../common';
import { CreateMerchantDto, ListMerchantsQueryDto, UpdateMerchantDto } from './merchants.dto';
import { MerchantsService } from './merchants.service';

@ApiTags('merchants')
@Controller('v1/merchants')
export class MerchantsController {
  constructor(private readonly merchantsService: MerchantsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List merchants' })
  list(@Query() query: ListMerchantsQueryDto) {
    return this.merchantsService.list(query);
  }

  @Post()
  @ApiBearerAuth()
  @Roles(ROLES.MERCHANT, ROLES.ADMIN)
  @ApiOperation({ summary: 'Create a merchant profile' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateMerchantDto) {
    return this.merchantsService.create(user.id, dto);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @Roles(ROLES.MERCHANT, ROLES.ADMIN)
  @ApiOperation({ summary: 'Update a merchant profile' })
  update(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body() dto: UpdateMerchantDto) {
    return this.merchantsService.update(id, user.id, user.role, dto);
  }
}
