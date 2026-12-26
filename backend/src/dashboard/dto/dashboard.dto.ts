import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { OrderPaymentStatus } from "../../orders/enums/order.enum";

export class DashboardDateRangeDto {
  @ApiPropertyOptional({ example: "2026-12-01", description: "Start date (YYYY-MM-DD or ISO)" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  from?: string;

  @ApiPropertyOptional({ example: "2026-12-31", description: "End date (YYYY-MM-DD or ISO)" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  to?: string;
}

export class ListAdminPaymentsQueryDto {
  @ApiPropertyOptional({ example: "2026-12-01", description: "Start date (YYYY-MM-DD or ISO)" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  from?: string;

  @ApiPropertyOptional({ example: "2026-12-31", description: "End date (YYYY-MM-DD or ISO)" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  to?: string;

  @ApiPropertyOptional({ enum: OrderPaymentStatus })
  @IsOptional()
  @IsEnum(OrderPaymentStatus)
  paymentStatus?: OrderPaymentStatus;

  @ApiPropertyOptional({ description: "Search by order number, customer name, or Razorpay ID" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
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

export class ListOperationalQueueQueryDto {
  @ApiPropertyOptional({ description: "Search by order number, customer, phone, or address" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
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

export class ListCustomerInsightsQueryDto extends DashboardDateRangeDto {
  @ApiPropertyOptional({ enum: ["frequency", "spending", "recent"], default: "spending" })
  @IsOptional()
  @IsEnum(["frequency", "spending", "recent"])
  sortBy?: "frequency" | "spending" | "recent";

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 15, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
