import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

export class CustomerRegisterDto {
  @ApiProperty({ example: "Aarav Sharma" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: "aarav@example.in" })
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty({ example: "+919876543210" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  phone!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  confirmPassword!: string;
}

export class CustomerEmailOtpRequestDto {
  @ApiProperty({ example: "aarav@example.in" })
  @IsEmail()
  @MaxLength(160)
  email!: string;
}

export class CustomerEmailOtpVerifyDto {
  @ApiProperty({ example: "aarav@example.in" })
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty({ example: "123456" })
  @IsString()
  @Matches(/^\d{6}$/, { message: "OTP code must be exactly 6 digits." })
  code!: string;
}

export class CustomerLoginDto {
  @ApiProperty({ example: "aarav@example.in" })
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: "aarav@example.in" })
  @IsEmail()
  @MaxLength(160)
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ example: "aarav@example.in" })
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty({ example: "123456" })
  @IsString()
  @Matches(/^\d{6}$/, { message: "Reset code must be exactly 6 digits." })
  code!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  confirmPassword!: string;
}

export class StaffLoginDto {
  @ApiProperty({ example: "owner@houseofmunch.in" })
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({ description: "Reserved for future 2FA verification" })
  @IsOptional()
  @IsString()
  @MaxLength(12)
  totpCode?: string;
}

export class MobileRefreshDto {
  @ApiProperty({ description: "Refresh JWT previously issued by /auth/admin/mobile/login" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  refreshToken!: string;
}

export class MobileLogoutDto {
  @ApiPropertyOptional({ description: "Refresh JWT to revoke on logout" })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  refreshToken?: string;
}

export class UpdateProfileDto {
  @ApiProperty({ example: "Aarav Sharma" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;
}

export class ChangeStaffPasswordDto {
  @ApiProperty({ minLength: 8 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty({ minLength: 12 })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message: "New password must include uppercase, lowercase, and numeric characters.",
  })
  newPassword!: string;

  @ApiProperty({ minLength: 12 })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  confirmPassword!: string;
}

export class CreateSavedAddressDto {
  @ApiProperty({ example: "Home" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  label!: string;

  @ApiProperty({ example: "418 MG Road, Indiranagar" })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(250)
  address!: string;

  @ApiPropertyOptional({ example: "Near Metro Station" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  landmark?: string;

  @ApiPropertyOptional({ example: "+919876543210" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  contact?: string;

  @ApiPropertyOptional({ example: 12.978 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 77.641 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: "418 MG Road, Indiranagar, Bengaluru, Karnataka" })
  @IsOptional()
  @IsString()
  @MaxLength(350)
  formattedAddress?: string;

  @ApiPropertyOptional({ example: "Main Gate" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  mapPinLabel?: string;

  @ApiPropertyOptional({ example: "Call on arrival" })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  deliveryInstructions?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateSavedAddressDto {
  @ApiPropertyOptional({ example: "Office" })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  label?: string;

  @ApiPropertyOptional({ example: "900 Outer Ring Road" })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(250)
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  landmark?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  contact?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(350)
  formattedAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  mapPinLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(250)
  deliveryInstructions?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateNotificationPreferencesDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  smsOptIn?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  whatsappOptIn?: boolean;
}

export class SubmitAccountDeletionRequestDto {
  @ApiPropertyOptional({ example: "No longer using this account." })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
