import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

export class ProductMediaAssetDto {
  @ApiProperty({ example: "house-of-munch/products/smash-burger/hero" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  publicId!: string;

  @ApiProperty({ example: "https://res.cloudinary.com/demo/image/upload/v1/hero.jpg" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  url!: string;

  @ApiProperty({
    example: "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1200,c_limit/hero",
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  secureUrl!: string;

  @ApiPropertyOptional({
    example: "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_480,c_limit/hero",
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  thumbnailUrl?: string;

  @ApiPropertyOptional({ example: 1200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20000)
  width?: number;

  @ApiPropertyOptional({ example: 900 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20000)
  height?: number;

  @ApiPropertyOptional({ example: 245760 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50 * 1024 * 1024)
  bytes?: number;

  @ApiPropertyOptional({ example: "webp" })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  format?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

function parseOptionalBoolean(value: unknown): unknown {
  if (value === undefined || value === null || value === "") return undefined;
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return value;
}

export class CreateProductDto {
  @ApiProperty({ example: "Double Smash Melt" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: "double-smash-melt" })
  @IsOptional()
  @IsString()
  @MaxLength(140)
  slug?: string;

  @ApiProperty({ example: "burgers", description: "Category ObjectId or slug" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  categoryId!: string;

  @ApiProperty({ example: "Two seared patties, aged cheddar, caramelized onions." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  description!: string;

  @ApiPropertyOptional({ example: "Two seared patties, aged cheddar." })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  shortDescription?: string;

  @ApiPropertyOptional({ example: "Detailed menu description for the product detail page." })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  longDescription?: string;

  @ApiProperty({ example: 299 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  price!: number;

  @ApiPropertyOptional({ example: 249, nullable: true })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  discountedPrice?: number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  veg?: boolean;

  @ApiPropertyOptional({ example: "smashBurger" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  image?: string;

  @ApiPropertyOptional({ type: [String], example: ["smashBurger", "hotCrunchBurger"] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  gallery?: string[];

  @ApiPropertyOptional({ type: [ProductMediaAssetDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(11)
  @ValidateNested({ each: true })
  @Type(() => ProductMediaAssetDto)
  mediaAssets?: ProductMediaAssetDto[];

  @ApiPropertyOptional({ example: "Classic build" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  defaultNote?: string;

  @ApiPropertyOptional({ example: "Best Seller" })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  badge?: string;

  @ApiPropertyOptional({ default: 15, minimum: 1, maximum: 180 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(180)
  prepMinutes?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  available?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 10000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  displayOrder?: number;

  @ApiPropertyOptional({ type: [String], example: ["crispy-peri-fries"] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(140, { each: true })
  pairsWith?: string[];
}

export class UpdateProductDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(140)
  slug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  shortDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  longDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  price?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(({ value }) => (value === null ? null : Number(value)))
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(100000)
  discountedPrice?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  veg?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  image?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  gallery?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  defaultNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  badge?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(180)
  prepMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  available?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  displayOrder?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(140, { each: true })
  pairsWith?: string[];
}

export class UpdateProductAvailabilityDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  available!: boolean;
}

export class ListProductsQueryDto {
  @ApiPropertyOptional({ description: "Filter by category ObjectId or slug" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @ApiPropertyOptional({ description: "Search by product name or description" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsBoolean()
  veg?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({ description: "Filter by availability (Admin only)" })
  @IsOptional()
  @Transform(({ value }) => parseOptionalBoolean(value))
  @IsBoolean()
  available?: boolean;

  @ApiPropertyOptional({ enum: ["order", "price_asc", "price_desc", "name", "newest"] })
  @IsOptional()
  @IsIn(["order", "price_asc", "price_desc", "name", "newest"])
  sort?: "order" | "price_asc" | "price_desc" | "name" | "newest";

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
