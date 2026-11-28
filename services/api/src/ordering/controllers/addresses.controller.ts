import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { CreateAddressDto, UpdateAddressDto } from '../dto/ordering.dto.js';
import { AddressService } from '../services/address.service.js';

@Controller('v1/addresses')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AddressesController {
  constructor(private readonly addressService: AddressService) {}

  private getUserId(req: any): string {
    return req.user?.userId || req.user?.sub || req.user?.id;
  }

  @Get()
  @Roles('CUSTOMER', 'MERCHANT', 'PARTNER', 'HUB_OPERATOR', 'ADMIN')
  async listAddresses(@Request() req: any) {
    return this.addressService.listSavedAddresses(this.getUserId(req));
  }

  @Post()
  @Roles('CUSTOMER', 'MERCHANT', 'PARTNER', 'HUB_OPERATOR', 'ADMIN')
  async createAddress(@Request() req: any, @Body() dto: CreateAddressDto) {
    return this.addressService.createSavedAddress(this.getUserId(req), dto);
  }

  @Put(':id')
  @Roles('CUSTOMER', 'MERCHANT', 'PARTNER', 'HUB_OPERATOR', 'ADMIN')
  async updateAddress(
    @Request() req: any,
    @Param('id') addressId: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.addressService.updateSavedAddress(addressId, this.getUserId(req), dto);
  }

  @Patch(':id/default')
  @Roles('CUSTOMER', 'MERCHANT', 'PARTNER', 'HUB_OPERATOR', 'ADMIN')
  async setDefaultAddress(@Request() req: any, @Param('id') addressId: string) {
    return this.addressService.setDefaultAddress(addressId, this.getUserId(req));
  }

  @Delete(':id')
  @Roles('CUSTOMER', 'MERCHANT', 'PARTNER', 'HUB_OPERATOR', 'ADMIN')
  async deleteAddress(@Request() req: any, @Param('id') addressId: string) {
    await this.addressService.deleteSavedAddress(addressId, this.getUserId(req));
    return { success: true, message: 'Address deleted' };
  }
}
