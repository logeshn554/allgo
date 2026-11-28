import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service.js';

@ApiTags('users')
@Controller('v1/users')
export class PublicUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('handle/available')
  @ApiOperation({ summary: 'Check if a @handle is valid and available across AllGo' })
  @ApiResponse({ status: 200, description: 'Handle availability result' })
  async checkHandleAvailability(
    @Query('handle') handle?: string,
    @Query('excludeUserId') excludeUserId?: string,
  ) {
    return this.usersService.checkHandleAvailability(handle || '', excludeUserId);
  }

  @Get('public/:handle')
  @ApiOperation({ summary: 'Retrieve public user profile by @handle' })
  @ApiResponse({ status: 200, description: 'Public user profile' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async getPublicProfile(@Param('handle') handle: string) {
    return this.usersService.getPublicProfileByHandle(handle);
  }
}
