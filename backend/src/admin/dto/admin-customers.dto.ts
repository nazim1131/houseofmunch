import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { AccountStatus } from "../../common/enums/role.enum";

export class ListAdminCustomersQueryDto {
  @ApiPropertyOptional({ description: "Search by customer name, email, or phone" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: AccountStatus })
  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;

  @ApiPropertyOptional({ enum: ["all", "10_plus", "under_10"], default: "all" })
  @IsOptional()
  @IsIn(["all", "10_plus", "under_10"])
  orderBucket?: "all" | "10_plus" | "under_10";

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

export class UpdateCustomerStatusDto {
  @ApiProperty({ enum: [AccountStatus.ACTIVE, AccountStatus.DISABLED] })
  @IsEnum([AccountStatus.ACTIVE, AccountStatus.DISABLED])
  status!: AccountStatus.ACTIVE | AccountStatus.DISABLED;

  @ApiPropertyOptional({ example: "Customer requested temporary account suspension" })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ListDeletionRequestsQueryDto {
  @ApiPropertyOptional({ enum: ["PENDING", "APPROVED", "REJECTED", "COMPLETED"] })
  @IsOptional()
  @IsIn(["PENDING", "APPROVED", "REJECTED", "COMPLETED"])
  status?: "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";
}

export class RejectDeletionRequestDto {
  @ApiPropertyOptional({ example: "Active order dispute still in review." })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
