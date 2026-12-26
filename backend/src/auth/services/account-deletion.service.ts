import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import { Cart, type CartDocument } from "../../cart/schemas/cart.schema";
import { Role } from "../../common/enums/role.enum";
import { isObjectIdString } from "../../common/utils/menu.util";
import {
  InAppNotification,
  type InAppNotificationDocument,
} from "../../notifications/schemas/in-app-notification.schema";
import { Order, type OrderDocument } from "../../orders/schemas/order.schema";
import {
  AccountDeletionRequest,
  type AccountDeletionRequestDocument,
  type AccountDeletionRequestStatus,
  CustomerAuditLog,
  type CustomerAuditLogDocument,
  type CustomerAuditAction,
} from "../../users/schemas/account-deletion.schema";
import { UsersService } from "../../users/users.service";
import type { AuthenticatedUser } from "../decorators/auth.decorators";
import { OtpChallenge, type OtpChallengeDocument } from "../schemas/otp-challenge.schema";
import { SessionService } from "./session.service";

export interface AccountDeletionRequestView {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  status: AccountDeletionRequestStatus;
  reason?: string;
  rejectionReason?: string;
  failureReason?: string;
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  completedAt?: string;
}

export interface DeletionExecutionSummary {
  customerId: string;
  deleted: boolean;
  sessionsDeleted: number;
  ordersAnonymized: number;
  cartsDeleted: number;
  otpChallengesDeleted: number;
  notificationsDeleted: number;
}

export interface PaginatedDeletionRequestsView {
  items: AccountDeletionRequestView[];
  pendingCount: number;
  total: number;
}

export interface CustomerAuditLogView {
  id: string;
  action: CustomerAuditAction;
  customerId: string;
  requestId?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  summary: string;
  details?: Record<string, unknown>;
  createdAt?: string;
}

function isMongoDuplicateError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  );
}

@Injectable()
export class AccountDeletionService {
  private readonly logger = new Logger(AccountDeletionService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly sessionService: SessionService,
    @Optional()
    @InjectModel(AccountDeletionRequest.name)
    private readonly requestModel: Model<AccountDeletionRequestDocument> | null,
    @Optional()
    @InjectModel(CustomerAuditLog.name)
    private readonly auditLogModel: Model<CustomerAuditLogDocument> | null,
    @Optional()
    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument> | null,
    @Optional()
    @InjectModel(Cart.name)
    private readonly cartModel: Model<CartDocument> | null,
    @Optional()
    @InjectModel(OtpChallenge.name)
    private readonly otpModel: Model<OtpChallengeDocument> | null,
    @Optional()
    @InjectModel(InAppNotification.name)
    private readonly inAppNotificationModel: Model<InAppNotificationDocument> | null,
  ) {}

  private requireRequestModel(): Model<AccountDeletionRequestDocument> {
    if (!this.requestModel) {
      throw new ServiceUnavailableException("Account deletion request storage is not configured.");
    }
    return this.requestModel;
  }

  private toView(doc: AccountDeletionRequestDocument): AccountDeletionRequestView {
    return {
      id: String(doc._id),
      customerId: String(doc.customerId),
      customerName: doc.customerName,
      customerEmail: doc.customerEmail,
      customerPhone: doc.customerPhone ?? "",
      status: doc.status,
      ...(doc.reason ? { reason: doc.reason } : {}),
      ...(doc.rejectionReason ? { rejectionReason: doc.rejectionReason } : {}),
      ...(doc.failureReason ? { failureReason: doc.failureReason } : {}),
      requestedAt: new Date(doc.requestedAt).toISOString(),
      ...(doc.reviewedAt ? { reviewedAt: new Date(doc.reviewedAt).toISOString() } : {}),
      ...(doc.reviewedBy ? { reviewedBy: doc.reviewedBy } : {}),
      ...(doc.reviewedByName ? { reviewedByName: doc.reviewedByName } : {}),
      ...(doc.completedAt ? { completedAt: new Date(doc.completedAt).toISOString() } : {}),
    };
  }

  private async recordAudit(entry: {
    action: CustomerAuditAction;
    customerId: string;
    requestId?: string;
    actorId: string;
    actorName: string;
    actorRole: string;
    summary: string;
    details?: Record<string, unknown>;
  }): Promise<void> {
    this.logger.log(
      `[CustomerAudit:${entry.action}] customer=${entry.customerId} actor=${entry.actorId} (${entry.actorRole}) ${entry.summary}`,
    );
    if (!this.auditLogModel) return;
    await this.auditLogModel.create({
      action: entry.action,
      customerId: entry.customerId,
      ...(entry.requestId ? { requestId: entry.requestId } : {}),
      actorId: entry.actorId,
      actorName: entry.actorName,
      actorRole: entry.actorRole,
      summary: entry.summary,
      ...(entry.details ? { details: entry.details } : {}),
    });
  }

  private async notifyBestEffort(input: {
    dedupeKey: string;
    targetRole: Role;
    targetUserId: string | null;
    title: string;
    description: string;
    eventType: string;
    actionable: boolean;
  }): Promise<void> {
    if (!this.inAppNotificationModel) return;
    try {
      await this.inAppNotificationModel.create({
        dedupeKey: input.dedupeKey,
        targetRole: input.targetRole,
        targetUserId: input.targetUserId,
        category: "System",
        eventType: input.eventType,
        title: input.title,
        description: input.description,
        actionable: input.actionable,
        readByUserIds: [],
      });
    } catch (error) {
      if (!isMongoDuplicateError(error)) {
        this.logger.warn(`In-app notification skipped: ${input.eventType}`);
      }
    }
  }

  /**
   * Customer submits an account deletion request (never deletes immediately or logs out).
   * Prevents duplicate PENDING requests per customer.
   */
  async submitDeletionRequest(
    customerId: string,
    rawReason?: string,
  ): Promise<{ message: string; request: AccountDeletionRequestView }> {
    if (!isObjectIdString(customerId)) {
      throw new BadRequestException("Invalid customer account identifier.");
    }
    const user = await this.usersService.findById(customerId);
    if (!user) {
      throw new NotFoundException("Customer account not found.");
    }
    if (user.role !== Role.CUSTOMER) {
      throw new ForbiddenException("Only customer accounts can submit deletion requests.");
    }

    const model = this.requireRequestModel();
    const customerObjectId = new Types.ObjectId(customerId);
    const existingPending = await model
      .findOne({ customerId: customerObjectId, status: "PENDING" })
      .exec();
    if (existingPending) {
      throw new ConflictException(
        "You already have a pending account deletion request awaiting Admin review.",
      );
    }

    const reason = rawReason?.trim() ? rawReason.trim().slice(0, 500) : undefined;
    let created: AccountDeletionRequestDocument;
    try {
      created = await model.create({
        customerId: customerObjectId,
        customerName: user.name,
        customerEmail: (user.email ?? "").trim().toLowerCase(),
        customerPhone: user.phone ?? "",
        status: "PENDING",
        ...(reason ? { reason } : {}),
        requestedAt: new Date(),
      });
    } catch (error) {
      if (isMongoDuplicateError(error)) {
        throw new ConflictException(
          "You already have a pending account deletion request awaiting Admin review.",
        );
      }
      throw error;
    }

    const view = this.toView(created);
    await this.recordAudit({
      action: "DELETION_REQUESTED",
      customerId,
      requestId: view.id,
      actorId: customerId,
      actorName: user.name,
      actorRole: Role.CUSTOMER,
      summary: `Customer submitted account deletion request #${view.id}.`,
    });

    await this.notifyBestEffort({
      dedupeKey: `customer-deletion-req:${view.id}`,
      targetRole: Role.ADMIN,
      targetUserId: null,
      eventType: "ACCOUNT_DELETION_REQUESTED",
      title: "Account Deletion Request",
      description: `${user.name} submitted a request to permanently delete their account.`,
      actionable: true,
    });

    return {
      message:
        "Your account deletion request has been submitted. Your account will be deleted after Admin approval.",
      request: view,
    };
  }

  async getCustomerLatestDeletionRequest(
    customerId: string,
  ): Promise<AccountDeletionRequestView | null> {
    if (!this.requestModel || !isObjectIdString(customerId)) {
      return null;
    }
    const latest = await this.requestModel
      .findOne({ customerId: new Types.ObjectId(customerId) })
      .sort({ requestedAt: -1 })
      .exec();
    return latest ? this.toView(latest) : null;
  }

  async listDeletionRequests(
    status?: AccountDeletionRequestStatus,
  ): Promise<PaginatedDeletionRequestsView> {
    const model = this.requireRequestModel();
    const filter: Record<string, unknown> = status ? { status } : {};
    const [docs, pendingCount] = await Promise.all([
      model.find(filter).sort({ requestedAt: -1 }).exec(),
      model.countDocuments({ status: "PENDING" }).exec(),
    ]);
    return {
      items: docs.map((d) => this.toView(d)),
      pendingCount: Number(pendingCount ?? 0),
      total: docs.length,
    };
  }

  async listCustomerAuditLogs(customerId?: string): Promise<CustomerAuditLogView[]> {
    if (!this.auditLogModel) return [];
    const filter = customerId?.trim() ? { customerId: customerId.trim() } : {};
    const docs = await this.auditLogModel.find(filter).sort({ createdAt: -1 }).limit(100).exec();
    return docs.map((doc) => ({
      id: String(doc._id),
      action: doc.action,
      customerId: doc.customerId,
      ...(doc.requestId ? { requestId: doc.requestId } : {}),
      actorId: doc.actorId,
      actorName: doc.actorName,
      actorRole: doc.actorRole,
      summary: doc.summary,
      ...(doc.details ? { details: doc.details } : {}),
      ...(doc.createdAt ? { createdAt: new Date(doc.createdAt).toISOString() } : {}),
    }));
  }

  /**
   * Single shared deletion engine used by BOTH approved deletion requests and direct Admin deletes.
   *
   * Safety guarantees:
   * - Never deletes ADMIN or MANAGER accounts, and never allows self-deletion.
   * - Revokes & removes all refresh sessions so existing cookies/tokens immediately fail.
   * - Anonymizes PII on retained Orders while keeping immutable amounts, items, taxes, Razorpay IDs, refunds, and status history intact.
   * - Deletes Cart, OTP challenges for the email, customer-specific in-app notifications, and finally the User document.
   * - Deleting the User document genuinely releases MongoDB unique partial indexes on email and phone.
   */
  async executeCustomerPermanentDeletion(
    customerId: string,
    actor: AuthenticatedUser,
    options: { requestId?: string; emailSnapshot?: string; allowMissingUser?: boolean } = {},
  ): Promise<DeletionExecutionSummary> {
    if (actor.role !== Role.ADMIN) {
      throw new ForbiddenException("Only Owner Admin can permanently delete customer accounts.");
    }
    const trimmedId = customerId.trim();
    if (!isObjectIdString(trimmedId)) {
      throw new BadRequestException("Invalid customer ID.");
    }
    if (trimmedId === actor.id) {
      throw new ForbiddenException("You cannot delete your own Owner Admin account.");
    }

    const user = await this.usersService.findById(trimmedId);
    if (user && user.role !== Role.CUSTOMER) {
      throw new ForbiddenException(
        "Protected staff accounts cannot be deleted through customer deletion endpoints.",
      );
    }
    if (!user && !options.allowMissingUser) {
      throw new NotFoundException("Customer not found.");
    }

    const normalizedEmail = (user?.email ?? options.emailSnapshot ?? "").trim().toLowerCase();
    const customerObjId = new Types.ObjectId(trimmedId);

    // 1. Revoke & delete all refresh sessions so existing tokens immediately fail.
    await this.sessionService.revokeAllUserSessions(
      trimmedId,
      options.requestId ? "ACCOUNT_DELETION_APPROVED" : "ACCOUNT_DELETED_BY_ADMIN",
      Role.CUSTOMER,
    );
    const sessionsDeleted = await this.sessionService.deleteAllUserSessions(trimmedId);

    // 2. Anonymize customer PII on retained historical orders while preserving financial/payment/refund/audit records.
    let ordersAnonymized = 0;
    if (this.orderModel) {
      const orderUpdate = await this.orderModel
        .updateMany(
          { customerId: customerObjId },
          {
            $set: {
              "customer.name": "Deleted Customer",
              "customer.email": "",
              "customer.phone": "",
              "delivery.address": "[Removed upon account deletion]",
              "delivery.landmark": "",
              "delivery.contact": "",
            },
            $unset: {
              "delivery.latitude": 1,
              "delivery.longitude": 1,
              "delivery.formattedAddress": 1,
              "delivery.mapPinLabel": 1,
              "delivery.deliveryInstructions": 1,
            },
          },
        )
        .exec();
      ordersAnonymized = Number(orderUpdate.modifiedCount ?? 0);
    }

    // 3. Delete personal shopping cart.
    let cartsDeleted = 0;
    if (this.cartModel) {
      const cartRes = await this.cartModel.deleteMany({ customerId: customerObjId }).exec();
      cartsDeleted = Number(cartRes.deletedCount ?? 0);
    }

    // 4. Delete OTP challenges tied to the customer's original email so re-registration starts cleanly.
    let otpChallengesDeleted = 0;
    if (this.otpModel && normalizedEmail) {
      const otpRes = await this.otpModel.deleteMany({ email: normalizedEmail }).exec();
      otpChallengesDeleted = Number(otpRes.deletedCount ?? 0);
    }

    // 5. Delete customer-targeted in-app notifications.
    let notificationsDeleted = 0;
    if (this.inAppNotificationModel) {
      const notifRes = await this.inAppNotificationModel
        .deleteMany({ targetRole: Role.CUSTOMER, targetUserId: trimmedId })
        .exec();
      notificationsDeleted = Number(notifRes.deletedCount ?? 0);
    }

    // 6. Permanently delete the CUSTOMER User document (releases unique email & phone indexes!).
    let deleted = false;
    if (user) {
      const delRes = await this.usersService.deleteCustomerById(trimmedId);
      deleted = delRes.deletedCount > 0;
      if (!deleted) {
        throw new ServiceUnavailableException(
          "Customer account could not be removed from database. Deletion was not marked completed.",
        );
      }
    }

    return {
      customerId: trimmedId,
      deleted,
      sessionsDeleted,
      ordersAnonymized,
      cartsDeleted,
      otpChallengesDeleted,
      notificationsDeleted,
    };
  }

  async approveDeletionRequest(
    requestId: string,
    actor: AuthenticatedUser,
  ): Promise<{
    alreadyCompleted: boolean;
    request: AccountDeletionRequestView;
    summary?: DeletionExecutionSummary;
  }> {
    if (actor.role !== Role.ADMIN) {
      throw new ForbiddenException("Only Owner Admin can approve account deletion requests.");
    }
    const trimmedId = requestId.trim();
    if (!isObjectIdString(trimmedId)) {
      throw new BadRequestException("Invalid deletion request ID.");
    }

    const model = this.requireRequestModel();
    const existing = await model.findOne({ _id: new Types.ObjectId(trimmedId) }).exec();
    if (!existing) {
      throw new NotFoundException("Account deletion request not found.");
    }
    if (existing.status === "COMPLETED") {
      return {
        alreadyCompleted: true,
        request: this.toView(existing),
      };
    }
    if (existing.status === "REJECTED") {
      throw new ConflictException("A rejected deletion request cannot be approved.");
    }

    const now = new Date();
    let approvedDoc = existing;
    if (existing.status === "PENDING") {
      const claimed = await model
        .findOneAndUpdate(
          { _id: existing._id, status: "PENDING" },
          {
            $set: {
              status: "APPROVED",
              reviewedAt: now,
              reviewedBy: actor.id,
              reviewedByName: actor.name || "Owner Admin",
            },
          },
          { new: true },
        )
        .exec();
      if (!claimed) {
        const refreshed = await model.findOne({ _id: existing._id }).exec();
        if (refreshed?.status === "COMPLETED") {
          return { alreadyCompleted: true, request: this.toView(refreshed) };
        }
        throw new ConflictException("Deletion request was already processed by another action.");
      }
      approvedDoc = claimed;

      await this.recordAudit({
        action: "DELETION_APPROVED",
        customerId: String(approvedDoc.customerId),
        requestId: String(approvedDoc._id),
        actorId: actor.id,
        actorName: actor.name || "Owner Admin",
        actorRole: actor.role,
        summary: `Owner Admin approved account deletion request #${String(approvedDoc._id)}.`,
      });
    }

    let summary: DeletionExecutionSummary;
    try {
      summary = await this.executeCustomerPermanentDeletion(String(approvedDoc.customerId), actor, {
        requestId: String(approvedDoc._id),
        emailSnapshot: approvedDoc.customerEmail,
        allowMissingUser: true,
      });
    } catch (error) {
      const failureMsg =
        error instanceof Error ? error.message.slice(0, 450) : "Account deletion workflow failed.";
      await model
        .findOneAndUpdate(
          { _id: approvedDoc._id, status: "APPROVED" },
          { $set: { failureReason: failureMsg } },
          { new: true },
        )
        .exec();
      await this.recordAudit({
        action: "DELETION_FAILED",
        customerId: String(approvedDoc.customerId),
        requestId: String(approvedDoc._id),
        actorId: actor.id,
        actorName: actor.name || "Owner Admin",
        actorRole: actor.role,
        summary: `Account deletion failed before completion: ${failureMsg}`,
      });
      throw error;
    }

    const completed = await model
      .findOneAndUpdate(
        { _id: approvedDoc._id },
        {
          $set: {
            status: "COMPLETED",
            completedAt: new Date(),
          },
          $unset: { failureReason: 1 },
        },
        { new: true },
      )
      .exec();

    const finalDoc = completed ?? approvedDoc;
    await this.recordAudit({
      action: "DELETION_COMPLETED",
      customerId: String(finalDoc.customerId),
      requestId: String(finalDoc._id),
      actorId: actor.id,
      actorName: actor.name || "Owner Admin",
      actorRole: actor.role,
      summary: `Customer account permanently removed and email/mobile released.`,
      details: {
        sessionsDeleted: summary.sessionsDeleted,
        ordersAnonymized: summary.ordersAnonymized,
        cartsDeleted: summary.cartsDeleted,
        otpChallengesDeleted: summary.otpChallengesDeleted,
        notificationsDeleted: summary.notificationsDeleted,
      },
    });

    return {
      alreadyCompleted: false,
      request: this.toView(finalDoc),
      summary,
    };
  }

  async rejectDeletionRequest(
    requestId: string,
    actor: AuthenticatedUser,
    rawReason?: string,
  ): Promise<AccountDeletionRequestView> {
    if (actor.role !== Role.ADMIN) {
      throw new ForbiddenException("Only Owner Admin can reject account deletion requests.");
    }
    const trimmedId = requestId.trim();
    if (!isObjectIdString(trimmedId)) {
      throw new BadRequestException("Invalid deletion request ID.");
    }

    const model = this.requireRequestModel();
    const existing = await model.findOne({ _id: new Types.ObjectId(trimmedId) }).exec();
    if (!existing) {
      throw new NotFoundException("Account deletion request not found.");
    }
    if (existing.status !== "PENDING") {
      throw new ConflictException(`Deletion request is already ${existing.status}.`);
    }

    const rejectionReason = rawReason?.trim() ? rawReason.trim().slice(0, 500) : undefined;
    const updated = await model
      .findOneAndUpdate(
        { _id: existing._id, status: "PENDING" },
        {
          $set: {
            status: "REJECTED",
            reviewedAt: new Date(),
            reviewedBy: actor.id,
            reviewedByName: actor.name || "Owner Admin",
            ...(rejectionReason ? { rejectionReason } : {}),
          },
        },
        { new: true },
      )
      .exec();

    if (!updated) {
      throw new ConflictException("Deletion request was already processed by another action.");
    }

    const view = this.toView(updated);
    await this.recordAudit({
      action: "DELETION_REJECTED",
      customerId: view.customerId,
      requestId: view.id,
      actorId: actor.id,
      actorName: actor.name || "Owner Admin",
      actorRole: actor.role,
      summary: `Owner Admin rejected account deletion request #${view.id}.${rejectionReason ? ` Reason: ${rejectionReason}` : ""}`,
    });

    await this.notifyBestEffort({
      dedupeKey: `customer-deletion-rejected:${view.id}`,
      targetRole: Role.CUSTOMER,
      targetUserId: view.customerId,
      eventType: "ACCOUNT_DELETION_REJECTED",
      title: "Account Deletion Request Rejected",
      description: rejectionReason
        ? `Your account deletion request was rejected by Admin. Reason: ${rejectionReason}`
        : "Your account deletion request was rejected by Admin. Your account remains active.",
      actionable: false,
    });

    return view;
  }

  async directDeleteCustomer(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<DeletionExecutionSummary> {
    const summary = await this.executeCustomerPermanentDeletion(customerId, actor);

    // Close any open PENDING deletion requests for this customer so no orphan requests remain.
    if (this.requestModel) {
      const now = new Date();
      await this.requestModel
        .updateMany(
          { customerId: new Types.ObjectId(customerId.trim()), status: "PENDING" },
          {
            $set: {
              status: "COMPLETED",
              reviewedAt: now,
              reviewedBy: actor.id,
              reviewedByName: actor.name || "Owner Admin",
              completedAt: now,
            },
          },
        )
        .exec();
    }

    await this.recordAudit({
      action: "DIRECT_DELETED",
      customerId: customerId.trim(),
      actorId: actor.id,
      actorName: actor.name || "Owner Admin",
      actorRole: actor.role,
      summary: `Owner Admin directly deleted customer account and released email/mobile identifiers.`,
      details: {
        sessionsDeleted: summary.sessionsDeleted,
        ordersAnonymized: summary.ordersAnonymized,
        cartsDeleted: summary.cartsDeleted,
        otpChallengesDeleted: summary.otpChallengesDeleted,
        notificationsDeleted: summary.notificationsDeleted,
      },
    });

    return summary;
  }
}
