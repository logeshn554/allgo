import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES } from '@org/constants';
import type { AuthUser } from '@org/types';
import { CurrentUser, Roles } from '../../common';
import { CreateOrderDto, OrderFilterDto, UpdateOrderStatusDto } from './orders.dto';
import { OrdersService } from './orders.service';

@ApiTags('orders')
@ApiBearerAuth()
@Controller('v1/orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @ApiOperation({ summary: 'Place an order with authoritative server-side pricing' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto) {
    return this.ordersService.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List orders scoped to caller role' })
  list(@CurrentUser() user: AuthUser, @Query() filter: OrderFilterDto) {
    return this.ordersService.list(user.id, user.role, filter);
  }

  @Patch(':id/status')
  @Roles(ROLES.MERCHANT, ROLES.DRIVER, ROLES.ADMIN)
  @ApiOperation({ summary: 'Transition order status through validated FSM' })
  updateStatus(@Param('id') id: string, @Body() dto: UpdateOrderStatusDto) {
    return this.ordersService.updateStatus(id, dto);
  }
}
