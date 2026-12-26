import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
  registerDecorator,
  type ValidationOptions,
} from "class-validator";
import { isSafeLegalUrl } from "../utils/legal-sanitizer";

function IsSafeLegalLinkUrl(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: "isSafeLegalLinkUrl",
      target: object.constructor,
      propertyName,
      options: {
        message:
          "URL must be a safe relative path (/...) or https://, http://, mailto:, or tel: link.",
        ...validationOptions,
      },
      validator: {
        validate(value: unknown) {
          return typeof value === "string" && isSafeLegalUrl(value);
        },
      },
    });
  };
}

export class LegalParagraphDto {
  @ApiProperty({ example: "p-1" })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  id!: string;

  @ApiProperty({ example: "<p>This ordering platform is operated by ...</p>" })
  @IsString()
  @MaxLength(20000)
  html!: string;
}

export class LegalListDto {
  @ApiProperty({ example: "list-1" })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  id!: string;

  @ApiProperty({ example: false })
  @IsBoolean()
  ordered!: boolean;

  @ApiPropertyOptional({ example: "Collected Personal Data" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(5000, { each: true })
  items!: string[];
}

export class LegalLinkDto {
  @ApiProperty({ example: "link-1" })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  id!: string;

  @ApiProperty({ example: "Contact Customer Support" })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  label!: string;

  @ApiProperty({ example: "/contact" })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  @IsSafeLegalLinkUrl()
  url!: string;
}

export class LegalSubsectionDto {
  @ApiProperty({ example: "sub-1" })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  id!: string;

  @ApiProperty({ example: "A. Essential Authentication Cookies" })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  heading!: string;

  @ApiProperty({ example: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  order!: number;

  @ApiProperty({ type: [LegalParagraphDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => LegalParagraphDto)
  paragraphs!: LegalParagraphDto[];

  @ApiPropertyOptional({ type: [LegalListDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => LegalListDto)
  lists?: LegalListDto[];

  @ApiPropertyOptional({ type: [LegalLinkDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => LegalLinkDto)
  links?: LegalLinkDto[];
}

export class LegalSectionDto {
  @ApiProperty({ example: "sec-1" })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  id!: string;

  @ApiProperty({ example: "1. Data Fiduciary & Business Details" })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  heading!: string;

  @ApiProperty({ example: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  order!: number;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  highlight?: boolean;

  @ApiProperty({ type: [LegalParagraphDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => LegalParagraphDto)
  paragraphs!: LegalParagraphDto[];

  @ApiPropertyOptional({ type: [LegalListDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => LegalListDto)
  lists?: LegalListDto[];

  @ApiPropertyOptional({ type: [LegalLinkDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => LegalLinkDto)
  links?: LegalLinkDto[];

  @ApiPropertyOptional({ type: [LegalSubsectionDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => LegalSubsectionDto)
  subsections?: LegalSubsectionDto[];
}

export class UpdateLegalPageDto {
  @ApiProperty({ example: "Privacy Policy" })
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  title!: string;

  @ApiPropertyOptional({ example: "How customer personal data is collected and protected." })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  subtitle?: string;

  @ApiProperty({ example: "2026-12-16" })
  @IsString()
  @MinLength(4)
  @MaxLength(80)
  lastUpdatedDate!: string;

  @ApiProperty({ type: [LegalSectionDto] })
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => LegalSectionDto)
  sections!: LegalSectionDto[];
}

export class UpdateLegalBusinessDetailsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  legalEntityName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  registeredAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  fssaiLicenseNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  gstinNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  grievanceOfficerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_obj, value: unknown) => typeof value === "string" && value.trim().length > 0)
  @IsEmail()
  @MaxLength(160)
  grievanceEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_obj, value: unknown) => typeof value === "string" && value.trim().length > 0)
  @IsEmail()
  @MaxLength(160)
  supportEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  supportPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  cityState?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  refundTimelineBusinessDays?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  claimWindowHours?: string;
}
