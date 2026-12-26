import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import * as crypto from "node:crypto";
import { Model } from "mongoose";
import { DEFAULT_ROLE_PERMISSIONS, Permission } from "../common/enums/permission.enum";
import { AccountStatus, Role } from "../common/enums/role.enum";
import { normalizeEmail, normalizePhoneNumber } from "../common/utils/phone.util";
import {
  type CustomerNotificationPreferencesRecord,
  type SavedAddressRecord,
  User,
  UserDocument,
} from "./schemas/user.schema";

const MAX_SAVED_ADDRESSES = 15;

function isMongoDuplicateError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  );
}

function assertValidCoordinatePair(latitude?: number, longitude?: number): void {
  const hasLat = latitude !== undefined;
  const hasLng = longitude !== undefined;
  if (hasLat !== hasLng) {
    throw new BadRequestException("Both latitude and longitude must be provided together.");
  }
  if (
    hasLat &&
    hasLng &&
    (!Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude! < -90 ||
      latitude! > 90 ||
      longitude! < -180 ||
      longitude! > 180)
  ) {
    throw new BadRequestException(
      "Coordinates must be valid finite numbers within geographic bounds.",
    );
  }
}

@Injectable()
export class UsersService {
  constructor(
    @Optional()
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument> | null,
  ) {}

  private requireModel(): Model<UserDocument> {
    if (!this.userModel) {
      throw new ServiceUnavailableException("Database is not configured.");
    }
    return this.userModel;
  }

  async findById(id: string): Promise<UserDocument | null> {
    try {
      return await this.requireModel().findById(id).exec();
    } catch {
      return null;
    }
  }

  async findByIdWithPassword(id: string): Promise<UserDocument | null> {
    try {
      return await this.requireModel().findById(id).select("+passwordHash").exec();
    } catch {
      return null;
    }
  }

  async findCustomerById(id: string): Promise<UserDocument | null> {
    try {
      return await this.requireModel()
        .findOne({ _id: id, role: Role.CUSTOMER })
        .select("-passwordHash")
        .exec();
    } catch {
      return null;
    }
  }

  async listCustomers(status?: AccountStatus): Promise<UserDocument[]> {
    const filter: Record<string, unknown> = { role: Role.CUSTOMER };
    if (status) {
      filter.status = status;
    }
    return this.requireModel().find(filter).select("-passwordHash").sort({ createdAt: -1 }).exec();
  }

  async getCustomerStatusSummary(): Promise<{
    totalCustomers: number;
    activeCustomers: number;
    pendingVerificationCustomers: number;
    disabledCustomers: number;
  }> {
    const model = this.requireModel() as Model<UserDocument> & {
      aggregate?: (
        pipeline: Record<string, unknown>[],
      ) => Promise<Array<{ _id: string; count: number }>>;
    };

    const summary = {
      totalCustomers: 0,
      activeCustomers: 0,
      pendingVerificationCustomers: 0,
      disabledCustomers: 0,
    };

    if (typeof model.aggregate === "function") {
      const grouped = await model.aggregate([
        { $match: { role: Role.CUSTOMER } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]);
      for (const row of grouped) {
        const count = Number(row.count ?? 0);
        summary.totalCustomers += count;
        if (row._id === AccountStatus.ACTIVE) summary.activeCustomers = count;
        if (row._id === AccountStatus.PENDING_VERIFICATION) {
          summary.pendingVerificationCustomers = count;
        }
        if (row._id === AccountStatus.DISABLED) summary.disabledCustomers = count;
      }
      return summary;
    }

    const docs = await model.find({ role: Role.CUSTOMER }).select("-passwordHash").exec();
    for (const doc of docs) {
      summary.totalCustomers += 1;
      if (doc.status === AccountStatus.ACTIVE) summary.activeCustomers += 1;
      if (doc.status === AccountStatus.PENDING_VERIFICATION) {
        summary.pendingVerificationCustomers += 1;
      }
      if (doc.status === AccountStatus.DISABLED) summary.disabledCustomers += 1;
    }
    return summary;
  }

  async listCustomerRegistrationTimeline(): Promise<
    Array<{ id: string; name: string; createdAt?: Date }>
  > {
    const docs = await this.requireModel()
      .find({ role: Role.CUSTOMER })
      .select("_id name createdAt")
      .exec();
    return docs.map((doc) => ({
      id: String(doc._id),
      name: doc.name,
      createdAt: (doc as unknown as { createdAt?: Date }).createdAt,
    }));
  }

  async listStaffAccounts(): Promise<UserDocument[]> {
    return this.requireModel()
      .find({ role: { $in: [Role.ADMIN, Role.MANAGER] } })
      .select("-passwordHash")
      .sort({ createdAt: -1 })
      .exec();
  }

  async findByEmail(rawEmail: string): Promise<UserDocument | null> {
    const email = normalizeEmail(rawEmail);
    return this.requireModel().findOne({ email }).exec();
  }

  async findByPhone(rawPhone: string): Promise<UserDocument | null> {
    const phone = normalizePhoneNumber(rawPhone);
    return this.requireModel().findOne({ phone }).exec();
  }

  async findByEmailWithPassword(rawEmail: string): Promise<UserDocument | null> {
    const email = normalizeEmail(rawEmail);
    return this.requireModel().findOne({ email }).select("+passwordHash").exec();
  }

  async countAdmins(): Promise<number> {
    return this.requireModel().countDocuments({ role: Role.ADMIN }).exec();
  }

  async registerOrRefreshPendingCustomerWithStatus(input: {
    name: string;
    email: string;
    phone: string;
    passwordHash: string;
  }): Promise<{ user: UserDocument; createdNew: boolean }> {
    const model = this.requireModel();
    const name = input.name.trim();
    const email = normalizeEmail(input.email);
    const phone = normalizePhoneNumber(input.phone);

    const existingByEmail = await model.findOne({ email }).exec();
    if (existingByEmail && existingByEmail.status !== AccountStatus.PENDING_VERIFICATION) {
      throw new ConflictException("An account with this email address already exists.");
    }

    const existingByPhone = await model.findOne({ phone }).exec();
    if (
      existingByPhone &&
      (!existingByEmail || String(existingByPhone._id) !== String(existingByEmail._id))
    ) {
      if (existingByPhone.status !== AccountStatus.PENDING_VERIFICATION) {
        throw new ConflictException("An account with this mobile number already exists.");
      }
      throw new ConflictException("A registration with this mobile number is already pending.");
    }

    try {
      if (existingByEmail) {
        existingByEmail.name = name;
        existingByEmail.phone = phone;
        existingByEmail.passwordHash = input.passwordHash;
        existingByEmail.emailVerified = false;
        existingByEmail.phoneVerified = false;
        const saved = await existingByEmail.save();
        return { user: saved, createdNew: false };
      }

      const created = await model.create({
        name,
        email,
        phone,
        passwordHash: input.passwordHash,
        role: Role.CUSTOMER,
        permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
        status: AccountStatus.PENDING_VERIFICATION,
        emailVerified: false,
        phoneVerified: false,
      });
      return { user: created, createdNew: true };
    } catch (err) {
      if (isMongoDuplicateError(err)) {
        throw new ConflictException(
          "An account with this email address or mobile number already exists.",
        );
      }
      throw new InternalServerErrorException("Unable to process registration.");
    }
  }

  async registerOrRefreshPendingCustomer(input: {
    name: string;
    email: string;
    phone: string;
    passwordHash: string;
  }): Promise<UserDocument> {
    const { user } = await this.registerOrRefreshPendingCustomerWithStatus(input);
    return user;
  }

  async deletePendingUnverifiedById(userId: string): Promise<void> {
    await this.requireModel()
      .deleteOne({
        _id: userId,
        role: Role.CUSTOMER,
        status: AccountStatus.PENDING_VERIFICATION,
        emailVerified: false,
      })
      .exec();
  }

  async markEmailVerifiedAndLogin(userId: string): Promise<UserDocument | null> {
    return this.requireModel()
      .findByIdAndUpdate(
        userId,
        {
          $set: {
            emailVerified: true,
            status: AccountStatus.ACTIVE,
            lastLoginAt: new Date(),
          },
        },
        { new: true },
      )
      .exec();
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    const updated = await this.requireModel()
      .findByIdAndUpdate(userId, { $set: { passwordHash } }, { new: true })
      .exec();
    if (!updated) {
      throw new NotFoundException("Account not found.");
    }
  }

  async updateProfileName(userId: string, name: string): Promise<UserDocument | null> {
    return this.requireModel()
      .findByIdAndUpdate(userId, { $set: { name: name.trim() } }, { new: true })
      .exec();
  }

  async updateLastLogin(userId: string): Promise<void> {
    await this.requireModel()
      .findByIdAndUpdate(userId, { $set: { lastLoginAt: new Date() } })
      .exec();
  }

  async createStaffAccount(input: {
    name: string;
    email: string;
    passwordHash: string;
    role: Role.ADMIN | Role.MANAGER;
    permissions?: Permission[];
  }): Promise<UserDocument> {
    if (input.role !== Role.ADMIN && input.role !== Role.MANAGER) {
      throw new ConflictException("Staff provisioning supports ADMIN or MANAGER roles only.");
    }

    const model = this.requireModel();
    const email = normalizeEmail(input.email);
    const permissions =
      input.permissions && input.permissions.length > 0
        ? Array.from(new Set(input.permissions))
        : [...DEFAULT_ROLE_PERMISSIONS[input.role]];

    try {
      return await model.create({
        name: input.name.trim(),
        email,
        passwordHash: input.passwordHash,
        role: input.role,
        permissions,
        status: AccountStatus.ACTIVE,
        phoneVerified: false,
        emailVerified: true,
      });
    } catch (err) {
      if (isMongoDuplicateError(err)) {
        throw new ConflictException("A staff account with this email already exists.");
      }
      throw new InternalServerErrorException("Unable to create staff account.");
    }
  }

  async setAccountStatus(userId: string, status: AccountStatus): Promise<UserDocument | null> {
    return this.requireModel()
      .findByIdAndUpdate(userId, { $set: { status } }, { new: true })
      .exec();
  }

  /**
   * Permanently removes a CUSTOMER document by ID (strictly role-scoped).
   * Releases the partial unique indexes on email and phone so the customer can re-register.
   */
  async deleteCustomerById(userId: string): Promise<{ deletedCount: number }> {
    const res = await this.requireModel().deleteOne({ _id: userId, role: Role.CUSTOMER }).exec();
    return { deletedCount: Number(res.deletedCount ?? 0) };
  }

  async listCustomerAddresses(userId: string): Promise<SavedAddressRecord[]> {
    const user = await this.findCustomerById(userId);
    if (!user) {
      throw new NotFoundException("Customer account not found.");
    }
    return [...(user.savedAddresses ?? [])];
  }

  async createCustomerAddress(
    userId: string,
    input: {
      label: string;
      address: string;
      landmark?: string;
      contact?: string;
      latitude?: number;
      longitude?: number;
      formattedAddress?: string;
      mapPinLabel?: string;
      deliveryInstructions?: string;
      isDefault?: boolean;
    },
  ): Promise<SavedAddressRecord[]> {
    assertValidCoordinatePair(input.latitude, input.longitude);
    const user = await this.requireModel().findOne({ _id: userId, role: Role.CUSTOMER }).exec();
    if (!user) {
      throw new NotFoundException("Customer account not found.");
    }

    const current = [...(user.savedAddresses ?? [])];
    if (current.length >= MAX_SAVED_ADDRESSES) {
      throw new BadRequestException(
        `You can save up to ${MAX_SAVED_ADDRESSES} delivery addresses.`,
      );
    }

    const contactSource = (input.contact ?? user.phone ?? "").trim();
    if (!contactSource) {
      throw new BadRequestException("Handoff contact mobile number is required.");
    }
    const normalizedContact = normalizePhoneNumber(contactSource);
    const makeDefault = input.isDefault === true || current.length === 0;
    const nextList = makeDefault ? current.map((item) => ({ ...item, isDefault: false })) : current;

    const record: SavedAddressRecord = {
      id: `addr_${crypto.randomUUID()}`,
      label: input.label.trim(),
      address: input.address.trim(),
      landmark: input.landmark?.trim() ?? "",
      contact: normalizedContact,
      ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
      ...(input.longitude !== undefined ? { longitude: input.longitude } : {}),
      ...(input.formattedAddress?.trim()
        ? { formattedAddress: input.formattedAddress.trim() }
        : {}),
      ...(input.mapPinLabel?.trim() ? { mapPinLabel: input.mapPinLabel.trim() } : {}),
      ...(input.deliveryInstructions?.trim()
        ? { deliveryInstructions: input.deliveryInstructions.trim() }
        : {}),
      isDefault: makeDefault,
      updatedAt: new Date(),
    };

    user.savedAddresses = [record, ...nextList];
    await user.save();
    return [...user.savedAddresses];
  }

  async updateCustomerAddress(
    userId: string,
    addressId: string,
    input: {
      label?: string;
      address?: string;
      landmark?: string;
      contact?: string;
      latitude?: number;
      longitude?: number;
      formattedAddress?: string;
      mapPinLabel?: string;
      deliveryInstructions?: string;
      isDefault?: boolean;
    },
  ): Promise<SavedAddressRecord[]> {
    assertValidCoordinatePair(input.latitude, input.longitude);
    const user = await this.requireModel().findOne({ _id: userId, role: Role.CUSTOMER }).exec();
    if (!user) {
      throw new NotFoundException("Customer account not found.");
    }

    const current = [...(user.savedAddresses ?? [])];
    const targetIdx = current.findIndex((item) => item.id === addressId);
    if (targetIdx === -1) {
      throw new NotFoundException("Saved address not found.");
    }

    const existing = current[targetIdx];
    const normalizedContact =
      input.contact !== undefined ? normalizePhoneNumber(input.contact.trim()) : existing.contact;

    const updatedRecord: SavedAddressRecord = {
      ...existing,
      label: input.label !== undefined ? input.label.trim() : existing.label,
      address: input.address !== undefined ? input.address.trim() : existing.address,
      landmark: input.landmark !== undefined ? input.landmark.trim() : existing.landmark,
      contact: normalizedContact,
      ...(input.latitude !== undefined
        ? { latitude: input.latitude }
        : existing.latitude !== undefined
          ? { latitude: existing.latitude }
          : {}),
      ...(input.longitude !== undefined
        ? { longitude: input.longitude }
        : existing.longitude !== undefined
          ? { longitude: existing.longitude }
          : {}),
      ...(input.formattedAddress !== undefined
        ? input.formattedAddress.trim()
          ? { formattedAddress: input.formattedAddress.trim() }
          : {}
        : existing.formattedAddress
          ? { formattedAddress: existing.formattedAddress }
          : {}),
      ...(input.mapPinLabel !== undefined
        ? { mapPinLabel: input.mapPinLabel.trim() }
        : existing.mapPinLabel
          ? { mapPinLabel: existing.mapPinLabel }
          : {}),
      ...(input.deliveryInstructions !== undefined
        ? { deliveryInstructions: input.deliveryInstructions.trim() }
        : existing.deliveryInstructions
          ? { deliveryInstructions: existing.deliveryInstructions }
          : {}),
      isDefault: input.isDefault ?? existing.isDefault,
      updatedAt: new Date(),
    };

    const nextList = current.map((item, idx) => {
      if (idx === targetIdx) return updatedRecord;
      return updatedRecord.isDefault ? { ...item, isDefault: false } : item;
    });

    if (!nextList.some((item) => item.isDefault) && nextList[0]) {
      nextList[0] = { ...nextList[0], isDefault: true };
    }

    user.savedAddresses = nextList;
    await user.save();
    return [...user.savedAddresses];
  }

  async deleteCustomerAddress(userId: string, addressId: string): Promise<SavedAddressRecord[]> {
    const user = await this.requireModel().findOne({ _id: userId, role: Role.CUSTOMER }).exec();
    if (!user) {
      throw new NotFoundException("Customer account not found.");
    }

    const current = [...(user.savedAddresses ?? [])];
    const filtered = current.filter((item) => item.id !== addressId);
    if (filtered.length === current.length) {
      throw new NotFoundException("Saved address not found.");
    }

    if (filtered.length > 0 && !filtered.some((item) => item.isDefault)) {
      filtered[0] = { ...filtered[0], isDefault: true };
    }

    user.savedAddresses = filtered;
    await user.save();
    return [...user.savedAddresses];
  }

  async getCustomerNotificationPreferences(
    userId: string,
  ): Promise<CustomerNotificationPreferencesRecord> {
    const user = await this.findCustomerById(userId);
    if (!user) {
      throw new NotFoundException("Customer account not found.");
    }
    return {
      smsOptIn: Boolean(user.notificationPreferences?.smsOptIn),
      whatsappOptIn: Boolean(user.notificationPreferences?.whatsappOptIn),
      ...(user.notificationPreferences?.updatedAt
        ? { updatedAt: user.notificationPreferences.updatedAt }
        : {}),
    };
  }

  async updateCustomerNotificationPreferences(
    userId: string,
    input: { smsOptIn?: boolean; whatsappOptIn?: boolean },
  ): Promise<CustomerNotificationPreferencesRecord> {
    const user = await this.requireModel().findOne({ _id: userId, role: Role.CUSTOMER }).exec();
    if (!user) {
      throw new NotFoundException("Customer account not found.");
    }

    const prev = user.notificationPreferences ?? { smsOptIn: false, whatsappOptIn: false };
    const next: CustomerNotificationPreferencesRecord = {
      smsOptIn: input.smsOptIn ?? Boolean(prev.smsOptIn),
      whatsappOptIn: input.whatsappOptIn ?? Boolean(prev.whatsappOptIn),
      updatedAt: new Date(),
    };
    user.notificationPreferences = next;
    await user.save();
    return next;
  }
}
