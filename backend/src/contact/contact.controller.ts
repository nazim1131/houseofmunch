import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  PayloadTooLargeException,
  Post,
  Req,
} from "@nestjs/common";
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { ContactService, type SubmitContactInquiryResponse } from "./contact.service";
import { CreateContactInquiryDto } from "./dto/create-contact-inquiry.dto";

const MAX_INQUIRY_PAYLOAD_BYTES = 16_384;

@ApiTags("Customer Contact Inquiries")
@Controller("contact")
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  @Post("inquiries")
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiHeader({
    name: "Idempotency-Key",
    required: false,
    description: "Optional idempotency key to prevent duplicate inquiry submissions",
  })
  @ApiOperation({ summary: "Submit a public customer support inquiry" })
  @ApiResponse({
    status: 201,
    description: "Inquiry persisted and support notification attempted.",
  })
  @ApiResponse({ status: 400, description: "Invalid inquiry fields or unsupported properties." })
  @ApiResponse({ status: 413, description: "Request payload exceeds allowed size limit." })
  @ApiResponse({ status: 429, description: "Too many inquiry submissions from this IP." })
  @ApiResponse({ status: 503, description: "Inquiry database storage is unavailable." })
  async submitInquiry(
    @Req() req: Request & { rawBody?: Buffer },
    @Body() dto: CreateContactInquiryDto,
    @Headers("idempotency-key") idempotencyKey?: string,
  ): Promise<SubmitContactInquiryResponse> {
    const contentLengthHeader = Number(req.headers["content-length"] ?? 0);
    const rawLength = req.rawBody?.length ?? 0;
    if (contentLengthHeader > MAX_INQUIRY_PAYLOAD_BYTES || rawLength > MAX_INQUIRY_PAYLOAD_BYTES) {
      throw new PayloadTooLargeException("Contact inquiry payload exceeds allowed size limit.");
    }

    return this.contactService.submitInquiry(dto, idempotencyKey);
  }
}
