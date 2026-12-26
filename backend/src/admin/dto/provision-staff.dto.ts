import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsArray,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";
import { Permission } from "../../common/enums/permission.enum";
import { AccountStatus, Role } from "../../common/enums/role.enum";

export class ProvisionStaffDto {
  @ApiProperty({ example: "Rohan Verma" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: "rohan.manager@houseofmunch.in" })
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty({ minLength: 12 })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message: "Password must include uppercase, lowercase, and numeric characters.",
  })
  password!: string;

  @ApiProperty({ enum: [Role.ADMIN, Role.MANAGER] })
  @IsEnum([Role.ADMIN, Role.MANAGER], {
    message: "Staff role must be ADMIN or MANAGER.",
  })
  role!: Role.ADMIN | Role.MANAGER;

  @ApiPropertyOptional({ enum: Permission, isArray: true })
  @IsOptional()
  @IsArray()
  @IsEnum(Permission, { each: true })
  permissions?: Permission[];
}

export class UpdateAccountStatusDto {
  @ApiProperty({ enum: [AccountStatus.ACTIVE, AccountStatus.DISABLED] })
  @IsEnum([AccountStatus.ACTIVE, AccountStatus.DISABLED], {
    message: "Status must be ACTIVE or DISABLED.",
  })
  status!: AccountStatus.ACTIVE | AccountStatus.DISABLED;
}
