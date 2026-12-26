import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";

function trimStringValue(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

function sanitizeControlChars(value: unknown): unknown {
  if (typeof value !== "string") return value;
  let result = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    // Keep normal characters plus \t (9), \n (10), \r (13); drop other C0 and DEL (127).
    const isAllowedControl = code === 9 || code === 10 || code === 13;
    const isForbiddenControl = (code < 32 && !isAllowedControl) || code === 127;
    if (!isForbiddenControl) {
      result += value[i];
    }
  }
  return result.trim();
}

export class CreateContactInquiryDto {
  @ApiProperty({ example: "Aarav Sharma", maxLength: 120 })
  @Transform(({ value }) => sanitizeControlChars(trimStringValue(value)))
  @IsString({ message: "Enter your name." })
  @IsNotEmpty({ message: "Enter your name." })
  @MinLength(1, { message: "Enter your name." })
  @MaxLength(120, { message: "Keep your name under 120 characters." })
  name!: string;

  @ApiProperty({ example: "+91 98765 43210", maxLength: 20 })
  @Transform(({ value }) => sanitizeControlChars(trimStringValue(value)))
  @IsString({ message: "Enter a valid Indian mobile number." })
  @IsNotEmpty({ message: "Enter a valid Indian mobile number." })
  @MaxLength(20, { message: "Keep mobile number under 20 characters." })
  phone!: string;

  @ApiPropertyOptional({ example: "HOM-4299", maxLength: 24 })
  @IsOptional()
  @Transform(({ value }) => {
    const cleaned = sanitizeControlChars(trimStringValue(value));
    if (typeof cleaned === "string" && cleaned.length === 0) return undefined;
    return cleaned;
  })
  @IsString({ message: "Order ID must be text." })
  @MaxLength(24, { message: "Order ID must be under 24 characters." })
  @Matches(/^#?[A-Z0-9][A-Z0-9_-]{2,23}$/i, {
    message: "Use an order ID such as #HOM-4099.",
  })
  orderId?: string;

  @ApiProperty({ example: "Question regarding spice level for my order.", maxLength: 500 })
  @Transform(({ value }) => sanitizeControlChars(value))
  @IsString({ message: "Enter your message." })
  @IsNotEmpty({ message: "Enter your message." })
  @MinLength(1, { message: "Enter your message." })
  @MaxLength(500, { message: "Keep your message within 500 characters." })
  message!: string;
}
