import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateMerchantChannelDto {
  @ApiProperty({ description: 'Unique brand @handle', example: 'spice-garden', required: false })
  @IsString()
  @IsOptional()
  @MinLength(3)
  @MaxLength(40)
  handle?: string;

  @ApiProperty({
    description: 'Short tagline displayed under brand name',
    example: 'Authentic South Indian kitchen & spice pantry',
    required: false,
  })
  @IsString()
  @IsOptional()
  @MaxLength(160)
  brandTagline?: string;

  @ApiProperty({
    description: 'Full YouTube-style About description for the brand channel',
    required: false,
  })
  @IsString()
  @IsOptional()
  @MaxLength(4000)
  description?: string;

  @ApiProperty({ description: 'Brand logo image URL', required: false })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  logoUrl?: string;

  @ApiProperty({ description: 'Brand channel banner image URL', required: false })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  bannerUrl?: string;

  @ApiProperty({ description: 'Brand website URL', required: false })
  @IsString()
  @IsOptional()
  @MaxLength(500)
  websiteUrl?: string;

  @ApiProperty({ description: 'Social links map (instagram, youtube, x, etc.)', required: false })
  @IsObject()
  @IsOptional()
  socialLinks?: Record<string, string>;

  @ApiProperty({ description: 'Category tags for discovery', required: false })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  categoryTags?: string[];
}
