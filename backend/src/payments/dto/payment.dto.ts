import { IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateRazorpayOrderDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  orderId!: string;
}

export class VerifyRazorpayPaymentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  orderId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  razorpayOrderId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  razorpayPaymentId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  razorpaySignature!: string;
}

export class InitiateRefundDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
