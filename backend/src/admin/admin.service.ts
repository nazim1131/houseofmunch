import { ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PasswordService } from "../auth/services/password.service";
import { SessionService } from "../auth/services/session.service";
import { AccountStatus, Role } from "../common/enums/role.enum";
import { UsersService } from "../users/users.service";
import { ProvisionStaffDto } from "./dto/provision-staff.dto";

export interface ProvisionedStaffView {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: AccountStatus;
  permissions: string[];
  lastLoginAt?: string;
  createdAt?: string;
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly passwordService: PasswordService,
    private readonly sessionService: SessionService,
  ) {}

  async listStaff(): Promise<ProvisionedStaffView[]> {
    const staff = await this.usersService.listStaffAccounts();
    return staff.map((doc) => ({
      id: String(doc._id),
      name: doc.name,
      email: doc.email ?? "",
      role: doc.role,
      status: doc.status,
      permissions: [...(doc.permissions ?? [])],
      ...(doc.lastLoginAt ? { lastLoginAt: new Date(doc.lastLoginAt).toISOString() } : {}),
      ...(doc.createdAt ? { createdAt: new Date(doc.createdAt).toISOString() } : {}),
    }));
  }

  async provisionStaff(dto: ProvisionStaffDto): Promise<ProvisionedStaffView> {
    if (dto.role !== Role.ADMIN && dto.role !== Role.MANAGER) {
      throw new ForbiddenException("Only ADMIN or MANAGER accounts can be provisioned.");
    }

    const passwordHash = await this.passwordService.hash(dto.password);
    const created = await this.usersService.createStaffAccount({
      name: dto.name,
      email: dto.email,
      passwordHash,
      role: dto.role,
      permissions: dto.permissions,
    });

    return {
      id: String(created._id),
      name: created.name,
      email: created.email!,
      role: created.role,
      status: created.status,
      permissions: [...created.permissions],
    };
  }

  async updateStaffStatus(
    userId: string,
    actingAdminId: string,
    status: AccountStatus.ACTIVE | AccountStatus.DISABLED,
  ): Promise<ProvisionedStaffView> {
    if (userId === actingAdminId && status === AccountStatus.DISABLED) {
      throw new ForbiddenException("An admin cannot disable their own active account.");
    }

    const existing = await this.usersService.findById(userId);
    if (!existing) {
      throw new NotFoundException("Staff account not found.");
    }

    const updated = await this.usersService.setAccountStatus(userId, status);
    if (!updated) {
      throw new NotFoundException("Staff account not found.");
    }

    if (status === AccountStatus.DISABLED) {
      await this.sessionService.revokeAllUserSessions(userId, "ACCOUNT_DISABLED");
    }

    this.logger.log(`Admin ${actingAdminId} updated staff account ${userId} status to ${status}.`);

    return {
      id: String(updated._id),
      name: updated.name,
      email: updated.email ?? "",
      role: updated.role,
      status: updated.status,
      permissions: [...updated.permissions],
    };
  }
}
