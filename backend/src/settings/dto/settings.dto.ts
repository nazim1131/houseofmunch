import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from "class-validator";

export class UpdateStoreSettingsDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  storeOpen?: boolean;

  @ApiPropertyOptional({ enum: ["AUTO", "FORCE_OPEN", "FORCE_CLOSED"], example: "AUTO" })
  @IsOptional()
  @IsIn(["AUTO", "FORCE_OPEN", "FORCE_CLOSED"])
  overrideMode?: "AUTO" | "FORCE_OPEN" | "FORCE_CLOSED";

  @ApiPropertyOptional({ example: "House Of Munch Cloud Kitchen" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  businessName?: string;

  @ApiPropertyOptional({ example: "+919800000000" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  supportPhone?: string;

  @ApiPropertyOptional({ example: "care@houseofmunch.in" })
  @IsOptional()
  @ValidateIf((_obj, value: unknown) => typeof value === "string" && value.trim().length > 0)
  @IsEmail()
  @MaxLength(160)
  supportEmail?: string;

  @ApiPropertyOptional({ example: "Shop 4, Main Market, Sector 12" })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  addressLine1?: string;

  @ApiPropertyOptional({ example: "Near Metro Gate 2" })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  addressLine2?: string;

  @ApiPropertyOptional({ example: "Noida" })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @ApiPropertyOptional({ example: "Uttar Pradesh" })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  state?: string;

  @ApiPropertyOptional({ example: "201301" })
  @IsOptional()
  @IsString()
  @MaxLength(12)
  pinCode?: string;

  @ApiPropertyOptional({ example: "India" })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  country?: string;

  @ApiPropertyOptional({ example: "11:00 AM" })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  openingTime?: string;

  @ApiPropertyOptional({ example: "11:30 PM" })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  closingTime?: string;

  @ApiPropertyOptional({ example: 10, minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  maxPrepExtensionMinutes?: number;

  @ApiPropertyOptional({ example: 5, nullable: true })
  @IsOptional()
  @ValidateIf((_obj, value: unknown) => value !== null && value !== undefined)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  taxRatePercent?: number | null;

  @ApiPropertyOptional({ example: "GST" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  taxLabel?: string;

  @ApiPropertyOptional({ example: "GST" })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  taxShortLabel?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  autoAcceptPaidOrders?: boolean;

  @ApiPropertyOptional({ example: "External courier partner collects delivery fee directly." })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  deliveryNotes?: string;
}
