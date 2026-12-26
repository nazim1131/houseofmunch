import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  type RawBodyRequest,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request } from "express";
import { AuthenticatedUser, CurrentUser, Roles } from "../auth/decorators/auth.decorators";
import { JwtAuthGuard, RolesGuard } from "../auth/guards/auth.guards";
import { Role } from "../common/enums/role.enum";
import type { OrderView } from "../orders/orders.service";
import {
  CreateRazorpayOrderDto,
  InitiateRefundDto,
  VerifyRazorpayPaymentDto,
} from "./dto/payment.dto";
import {
  PaymentsService,
  type RazorpayCheckoutSessionView,
  type RazorpayWebhookAckView,
  type VerifyRazorpayPaymentResult,
} from "./payments.service";

@ApiTags("Customer Payments")
@ApiBearerAuth("access-token")
@Controller("payments/razorpay")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CUSTOMER)
export class CustomerPaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post("order")
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({ summary: "Create or retrieve a Razorpay checkout order for an unpaid order" })
  @ApiResponse({ status: 201, description: "Razorpay checkout order created" })
  createRazorpayOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRazorpayOrderDto,
  ): Promise<RazorpayCheckoutSessionView> {
    return this.paymentsService.createRazorpayOrder(user.id, dto.orderId);
  }

  @Post("verify")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({ summary: "Verify Razorpay checkout payment signature and confirm order" })
  @ApiResponse({ status: 200, description: "Payment verified and order confirmed" })
  verifyPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VerifyRazorpayPaymentDto,
  ): Promise<VerifyRazorpayPaymentResult> {
    return this.paymentsService.verifyCustomerPayment(user.id, dto);
  }
}

@ApiTags("Payment Webhooks")
@Controller("payments/razorpay")
export class RazorpayWebhookController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post("webhook")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: "Handle Razorpay payment and refund webhooks using raw body HMAC" })
  @ApiResponse({ status: 200, description: "Webhook acknowledged" })
  handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers("x-razorpay-signature") signature: string | undefined,
    @Headers("x-razorpay-event-id") eventId: string | undefined,
    @Body() body: Record<string, unknown>,
  ): Promise<RazorpayWebhookAckView> {
    return this.paymentsService.handleWebhook(req.rawBody, signature, body ?? {}, eventId);
  }
}

@ApiTags("Admin Payments")
@ApiBearerAuth("access-token")
@Controller("admin/payments")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminPaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get("orders/:idOrNumber")
  @ApiOperation({ summary: "Get payment and refund status details for an order (Admin)" })
  @ApiResponse({ status: 200, description: "Order payment details" })
  getOrderPayment(@Param("idOrNumber") idOrNumber: string): Promise<OrderView> {
    return this.paymentsService.getAdminOrderPayment(idOrNumber);
  }

  @Post("orders/:idOrNumber/refund")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Initiate a Razorpay refund for a cancelled or rejected paid order" })
  @ApiResponse({ status: 200, description: "Refund initiated" })
  initiateRefund(
    @Param("idOrNumber") idOrNumber: string,
    @Body() dto: InitiateRefundDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrderView> {
    return this.paymentsService.initiateAdminRefund(idOrNumber, dto, actor);
  }
}
