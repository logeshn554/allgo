import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateProfileDto {
  @ApiProperty({
    description: 'Full display name of the user',
    example: 'Arun Kumar',
    required: false,
  })
  @IsString()
  @IsOptional()
  @MinLength(1, { message: 'Full name cannot be empty' })
  @MaxLength(100, { message: 'Full name cannot exceed 100 characters' })
  fullName?: string;

  @ApiProperty({
    description: 'Unique @handle for the user (3-30 lowercase alphanumeric, hyphens, underscores)',
    example: 'arun-kumar',
    required: false,
  })
  @IsString()
  @IsOptional()
  @MinLength(3, { message: 'Handle must be at least 3 characters' })
  @MaxLength(40, { message: 'Handle cannot exceed 40 characters' })
  handle?: string;

  @ApiProperty({
    description: 'Short bio / description for public profile',
    example: 'Foodie & weekend explorer in Chennai',
    required: false,
  })
  @IsString()
  @IsOptional()
  @MaxLength(500, { message: 'Bio cannot exceed 500 characters' })
  bio?: string;

  @ApiProperty({
    description: 'Avatar image URL',
    required: false,
  })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  avatarUrl?: string;

  @ApiProperty({
    description: 'Profile banner image URL',
    required: false,
  })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  bannerUrl?: string;

  @ApiProperty({
    description: 'Whether the user profile is publicly viewable at /@[handle]',
    required: false,
  })
  @IsBoolean()
  @IsOptional()
  isPublicProfile?: boolean;

  @ApiProperty({
    description: 'Preferred language code for the user',
    enum: ['en', 'ta', 'hi'],
    example: 'en',
    required: false,
  })
  @IsString()
  @IsOptional()
  @IsIn(['en', 'ta', 'hi'], { message: 'Language must be one of: en, ta, hi' })
  defaultLanguage?: string;

  @ApiProperty({
    description: 'Email address of the user',
    example: 'user@allgo.in',
    required: false,
  })
  @IsEmail({}, { message: 'Email must be a valid email address' })
  @IsOptional()
  @MaxLength(255)
  email?: string;
}
