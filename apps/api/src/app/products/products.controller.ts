import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES } from '@org/constants';
import type { AuthUser } from '@org/types';
import { CurrentUser, Public, Roles } from '../../common';
import { CreateProductDto, ProductFilterDto, UpdateProductDto } from './products.dto';
import { ProductsService } from './products.service';

@ApiTags('products')
@Controller('v1/products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List products with optional merchant/availability/search filters' })
  list(@Query() filter: ProductFilterDto) {
    return this.productsService.list(filter);
  }

  @Post()
  @ApiBearerAuth()
  @Roles(ROLES.MERCHANT, ROLES.ADMIN)
  @ApiOperation({ summary: 'Create a product' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProductDto) {
    return this.productsService.create(user.id, user.role, dto);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @Roles(ROLES.MERCHANT, ROLES.ADMIN)
  @ApiOperation({ summary: 'Update a product' })
  update(@Param('id') id: string, @CurrentUser() user: AuthUser, @Body() dto: UpdateProductDto) {
    return this.productsService.update(id, user.id, user.role, dto);
  }
}
