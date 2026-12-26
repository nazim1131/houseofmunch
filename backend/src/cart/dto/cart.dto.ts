import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export class AddCartItemDto {
  @ApiProperty({ example: "double-smash-melt", description: "Product ObjectId or slug" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  productId!: string;

  @ApiPropertyOptional({ type: [String], example: [] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  addOnIds?: string[];

  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  quantity?: number;
}

export class UpdateCartItemQuantityDto {
  @ApiProperty({ example: 2, minimum: 0, maximum: 50, description: "Set 0 to remove line" })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  quantity!: number;
}

export class UpdateCartItemAddOnsDto {
  @ApiProperty({ type: [String], example: [] })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  addOnIds!: string[];
}
