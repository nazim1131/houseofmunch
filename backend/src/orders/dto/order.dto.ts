import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { OrderLifecycleStatus } from "../enums/order.enum";

export class DeliveryAddressDto {
  @ApiProperty({ example: "Flat 4B, Green Park Residency, Sector 12" })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  @MaxLength(250)
  address!: string;

  @ApiPropertyOptional({ example: "Opposite Central Park Gate" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  landmark?: string;

  @ApiProperty({ example: "+919876543210" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  contact!: string;

  @ApiPropertyOptional({ example: 28.5355 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 77.391 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: "Sector 12, Noida, Uttar Pradesh" })
  @IsOptional()
  @IsString()
  @MaxLength(350)
  formattedAddress?: string;

  @ApiPropertyOptional({ example: "Pinned Gate 2" })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  mapPinLabel?: string;

  @ApiPropertyOptional({ example: "Ring bell twice and leave at security." })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  deliveryInstructions?: string;
}

export class CheckoutItemInputDto {
  @ApiProperty({ example: "double-smash-melt" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  productId!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  addOnIds?: string[];

  @ApiProperty({ example: 2, minimum: 1, maximum: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  quantity!: number;
}

export class CheckoutQuoteDto {
  @ApiPropertyOptional({ type: [CheckoutItemInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CheckoutItemInputDto)
  items?: CheckoutItemInputDto[];
}

export class CreateCheckoutOrderDto {
  @ApiProperty({ type: DeliveryAddressDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => DeliveryAddressDto)
  address!: DeliveryAddressDto;

  @ApiPropertyOptional({ example: "Less spicy please" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  orderNotes?: string;

  @ApiPropertyOptional({
    type: [CheckoutItemInputDto],
    description: "Optional item references; defaults to server cart items when omitted.",
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CheckoutItemInputDto)
  items?: CheckoutItemInputDto[];
}

export class CancelOrderDto {
  @ApiPropertyOptional({ example: "Ordered by mistake" })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class UpdateOrderStatusDto {
  @ApiProperty({ enum: OrderLifecycleStatus })
  @IsEnum(OrderLifecycleStatus)
  status!: OrderLifecycleStatus;

  @ApiPropertyOptional({ example: "Kitchen is closing early." })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;

  @ApiPropertyOptional({ example: "Started on grill station." })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class ExtendPrepTimeDto {
  @ApiProperty({ example: 5, minimum: 1, maximum: 10 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  addMinutes!: number;
}

export class UpdateManualDeliveryDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  booked!: boolean;

  @ApiPropertyOptional({ example: "External Rider Handoff" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  partnerLabel?: string;

  @ApiPropertyOptional({ example: "RIDER-REF-102" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  trackingReference?: string;

  @ApiPropertyOptional({ example: "Picked up from kitchen counter." })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class ListOrdersQueryDto {
  @ApiPropertyOptional({ enum: OrderLifecycleStatus })
  @IsOptional()
  @IsEnum(OrderLifecycleStatus)
  status?: OrderLifecycleStatus;

  @ApiPropertyOptional({ description: "Admin only: when true returns archived orders" })
  @IsOptional()
  @Transform(({ obj, key, value }) => {
    const raw =
      obj && typeof obj === "object" && key in obj ? (obj as Record<string, unknown>)[key] : value;
    if (raw === true || raw === "true") return true;
    if (raw === false || raw === "false") return false;
    return raw;
  })
  @IsBoolean()
  archived?: boolean;

  @ApiPropertyOptional({ description: "Search by orderNumber, customer name, or phone" })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
