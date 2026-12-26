import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { getModelToken } from "@nestjs/mongoose";
import * as readline from "node:readline/promises";
import { stdin as inputStream, stdout as outputStream } from "node:process";
import { Model } from "mongoose";
import { AppModule } from "../app.module";
import { PasswordService } from "../auth/services/password.service";
import { SessionService } from "../auth/services/session.service";
import { DEFAULT_ROLE_PERMISSIONS } from "../common/enums/permission.enum";
import { AccountStatus, Role } from "../common/enums/role.enum";
import { normalizeEmail } from "../common/utils/phone.util";
import { User, UserDocument } from "../users/schemas/user.schema";
import { UsersService } from "../users/users.service";

export interface BootstrapCliArgs {
  promoteExisting: boolean;
  email: string;
  confirmEmail: string;
  yes: boolean;
  dryRun: boolean;
}

export interface OwnerPromotionCandidatePreview {
  userId: string;
  name: string;
  email: string;
  currentRole: Role;
  targetRole: Role.ADMIN;
  status: AccountStatus;
  emailVerified: boolean;
  targetPermissions: string[];
}

export interface PromoteOwnerAdminDeps {
  userModel: Pick<Model<UserDocument>, "updateOne">;
  usersService: Pick<UsersService, "findByEmail" | "findById" | "countAdmins">;
  sessionService: Pick<SessionService, "revokeAllUserSessions">;
  logger?: Pick<Logger, "log" | "warn">;
}

export interface PromoteOwnerAdminOptions {
  email: string;
  dryRun?: boolean;
  confirmPromotion: (preview: OwnerPromotionCandidatePreview) => Promise<boolean>;
}

export interface PromoteOwnerAdminResult {
  promoted: boolean;
  dryRun: boolean;
  userId: string;
  email: string;
  previousRole: Role;
  newRole: Role;
  permissions: string[];
  sessionsRevoked: boolean;
}

function readArgValue(argv: string[], index: number, flag: string): string {
  const token = argv[index] ?? "";
  if (token.startsWith(`${flag}=`)) {
    return token.slice(flag.length + 1).trim();
  }
  const next = argv[index + 1];
  if (!next || next.startsWith("--")) {
    throw new Error(`Missing value for ${flag}.`);
  }
  return next.trim();
}

export function parseBootstrapCliArgs(argv: string[]): BootstrapCliArgs {
  let promoteExisting = false;
  let email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim() ?? "";
  let confirmEmail = process.env.CONFIRM_PROMOTE_ADMIN_EMAIL?.trim() ?? "";
  let yes = false;
  let dryRun = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    if (arg === "--promote-existing") {
      promoteExisting = true;
    } else if (arg === "--email" || arg.startsWith("--email=")) {
      email = readArgValue(argv, i, "--email");
      if (arg === "--email") i += 1;
    } else if (arg === "--confirm-email" || arg.startsWith("--confirm-email=")) {
      confirmEmail = readArgValue(argv, i, "--confirm-email");
      if (arg === "--confirm-email") i += 1;
    } else if (arg === "--yes" || arg === "--confirm") {
      yes = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    }
  }

  return {
    promoteExisting,
    email,
    confirmEmail,
    yes,
    dryRun,
  };
}

export function validatePromotionCandidate(input: {
  adminCount: number;
  targetUser: UserDocument | null;
  normalizedEmail: string;
}): OwnerPromotionCandidatePreview {
  if (input.adminCount > 0) {
    throw new Error(
      "An ADMIN account already exists. One-time owner bootstrap cannot promote another account.",
    );
  }

  const user = input.targetUser;
  if (!user) {
    throw new Error(`No account found matching normalized email '${input.normalizedEmail}'.`);
  }

  if (normalizeEmail(user.email ?? "") !== input.normalizedEmail) {
    throw new Error("Matched account email does not match the normalized target email.");
  }

  if (user.role !== Role.CUSTOMER) {
    throw new Error(
      `Account role is '${user.role}'. Only an existing verified CUSTOMER account may be promoted.`,
    );
  }

  if (user.status !== AccountStatus.ACTIVE) {
    throw new Error(
      `Account status is '${user.status}'. Only an ACTIVE account can be promoted to Owner Admin.`,
    );
  }

  if (user.emailVerified !== true) {
    throw new Error(
      "Account email is not verified. Complete email OTP verification before owner promotion.",
    );
  }

  return {
    userId: String(user._id),
    name: user.name,
    email: input.normalizedEmail,
    currentRole: user.role,
    targetRole: Role.ADMIN,
    status: user.status,
    emailVerified: user.emailVerified,
    targetPermissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
  };
}

export async function promoteVerifiedCustomerToOwnerAdmin(
  deps: PromoteOwnerAdminDeps,
  options: PromoteOwnerAdminOptions,
): Promise<PromoteOwnerAdminResult> {
  const logger = deps.logger ?? new Logger("SecurityAudit");
  const rawEmail = options.email.trim();
  if (!rawEmail) {
    throw new Error("Target owner email is required.");
  }

  const normalizedEmail = normalizeEmail(rawEmail);
  const [adminCount, targetUser] = await Promise.all([
    deps.usersService.countAdmins(),
    deps.usersService.findByEmail(normalizedEmail),
  ]);

  const preview = validatePromotionCandidate({
    adminCount,
    targetUser,
    normalizedEmail,
  });

  if (options.dryRun) {
    logger.log(
      JSON.stringify({
        event: "OWNER_ADMIN_BOOTSTRAP_DRY_RUN",
        actor: "CLI_BOOTSTRAP",
        userId: preview.userId,
        email: preview.email,
        currentRole: preview.currentRole,
        targetRole: preview.targetRole,
        timestamp: new Date().toISOString(),
      }),
    );

    return {
      promoted: false,
      dryRun: true,
      userId: preview.userId,
      email: preview.email,
      previousRole: preview.currentRole,
      newRole: preview.currentRole,
      permissions: [...(targetUser?.permissions ?? [])],
      sessionsRevoked: false,
    };
  }

  const confirmed = await options.confirmPromotion(preview);
  if (!confirmed) {
    throw new Error("Owner Admin promotion cancelled: explicit confirmation was not provided.");
  }

  const targetPermissions = [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]];
  const updateResult = await deps.userModel
    .updateOne(
      {
        _id: targetUser!._id,
        email: normalizedEmail,
        role: Role.CUSTOMER,
        status: AccountStatus.ACTIVE,
        emailVerified: true,
      },
      {
        $set: {
          role: Role.ADMIN,
          permissions: targetPermissions,
        },
      },
      { overwriteImmutable: true },
    )
    .exec();

  if (updateResult.matchedCount !== 1 || updateResult.modifiedCount !== 1) {
    throw new Error(
      "Controlled role update did not modify the target customer record; aborting without promoting.",
    );
  }

  await deps.sessionService.revokeAllUserSessions(
    preview.userId,
    "OWNER_ADMIN_BOOTSTRAP_PROMOTION",
  );

  const verifiedUser = await deps.usersService.findById(preview.userId);
  if (!verifiedUser || verifiedUser.role !== Role.ADMIN) {
    throw new Error("Post-update verification failed: account role is not ADMIN.");
  }

  logger.log(
    JSON.stringify({
      event: "OWNER_ADMIN_BOOTSTRAP_PROMOTED",
      actor: "CLI_BOOTSTRAP",
      userId: preview.userId,
      email: preview.email,
      previousRole: Role.CUSTOMER,
      newRole: Role.ADMIN,
      permissions: targetPermissions,
      sessionsRevoked: true,
      timestamp: new Date().toISOString(),
    }),
  );

  return {
    promoted: true,
    dryRun: false,
    userId: preview.userId,
    email: preview.email,
    previousRole: Role.CUSTOMER,
    newRole: verifiedUser.role,
    permissions: [...(verifiedUser.permissions ?? targetPermissions)],
    sessionsRevoked: true,
  };
}

async function promptForCliConfirmation(preview: OwnerPromotionCandidatePreview): Promise<boolean> {
  if (!inputStream.isTTY || !outputStream.isTTY) {
    throw new Error(
      "Non-interactive shell requires --yes and --confirm-email=<exact-normalized-email>.",
    );
  }

  const rl = readline.createInterface({ input: inputStream, output: outputStream });
  try {
    console.log("\n=== OWNER ADMIN ONE-TIME BOOTSTRAP CONFIRMATION ===");
    console.log(`Account ID     : ${preview.userId}`);
    console.log(`Name           : ${preview.name}`);
    console.log(`Email          : ${preview.email}`);
    console.log(`Current Role   : ${preview.currentRole}`);
    console.log(`Target Role    : ${preview.targetRole}`);
    console.log(`Status         : ${preview.status}`);
    console.log(`Email Verified : ${String(preview.emailVerified)}`);
    console.log(`Permissions    : ${preview.targetPermissions.join(", ")}`);
    console.log("Action         : Promote role to ADMIN and revoke all active refresh sessions.\n");

    const answer = await rl.question(`Type "PROMOTE ${preview.email}" to confirm: `);
    return answer.trim() === `PROMOTE ${preview.email}`;
  } finally {
    rl.close();
  }
}

/**
 * Protected manual CLI bootstrap script for Owner Admin provisioning.
 *
 * Mode A — Promote existing verified ACTIVE customer account (recommended one-time owner bootstrap):
 *   npm run bootstrap:admin -- --promote-existing --email="owner@example.com" --confirm-email="owner@example.com" --yes
 *   (or run without --confirm-email/--yes in an interactive terminal to type confirmation)
 *
 * Mode B — Create a fresh initial Owner Admin when no ADMIN account exists:
 *   BOOTSTRAP_ADMIN_NAME="Owner Name" \
 *   BOOTSTRAP_ADMIN_EMAIL="owner@houseofmunch.in" \
 *   BOOTSTRAP_ADMIN_PASSWORD="<strong-12+-char-password>" \
 *   npm run bootstrap:admin
 */
async function runAdminBootstrapCli(): Promise<void> {
  const logger = new Logger("AdminBootstrap");
  const args = parseBootstrapCliArgs(process.argv.slice(2));

  if (args.promoteExisting) {
    if (!args.email) {
      throw new Error("Provide --email=<customer-email> or BOOTSTRAP_ADMIN_EMAIL.");
    }

    const app = await NestFactory.createApplicationContext(AppModule.register(), {
      logger: ["error", "warn", "log"],
    });

    try {
      const usersService = app.get(UsersService);
      const sessionService = app.get(SessionService);
      const userModel = app.get<Model<UserDocument> | null>(getModelToken(User.name));
      if (!userModel) {
        throw new Error("MONGODB_URI must be configured before running bootstrap:admin.");
      }

      const result = await promoteVerifiedCustomerToOwnerAdmin(
        {
          userModel,
          usersService,
          sessionService,
          logger,
        },
        {
          email: args.email,
          dryRun: args.dryRun,
          confirmPromotion: async (preview) => {
            if (args.yes && args.confirmEmail) {
              return normalizeEmail(args.confirmEmail) === preview.email;
            }
            return promptForCliConfirmation(preview);
          },
        },
      );

      if (result.dryRun) {
        logger.log(
          `Dry-run passed for verified customer ${result.email} (id=${result.userId}). No DB writes performed.`,
        );
      } else {
        logger.log(
          `Owner Admin bootstrap complete for ${result.email} (id=${result.userId}, role=${result.newRole}, sessionsRevoked=${String(result.sessionsRevoked)}).`,
        );
      }
    } finally {
      await app.close();
    }
    return;
  }

  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim() ?? "";
  const email = args.email;
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD ?? "";

  if (!name || !email || !password) {
    throw new Error(
      "Use --promote-existing --email=<verified-customer-email> OR provide BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, and BOOTSTRAP_ADMIN_PASSWORD.",
    );
  }

  if (password.length < 12 || !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/.test(password)) {
    throw new Error(
      "BOOTSTRAP_ADMIN_PASSWORD must be >= 12 characters with uppercase, lowercase, and numeric characters.",
    );
  }

  const app = await NestFactory.createApplicationContext(AppModule.register(), {
    logger: ["error", "warn", "log"],
  });

  try {
    const usersService = app.get(UsersService);
    const passwordService = app.get(PasswordService);

    const adminCount = await usersService.countAdmins();
    if (adminCount > 0) {
      throw new Error(
        "Admin account already exists. Use protected Admin staff provisioning instead of bootstrap.",
      );
    }

    const passwordHash = await passwordService.hash(password);
    const created = await usersService.createStaffAccount({
      name,
      email,
      passwordHash,
      role: Role.ADMIN,
    });

    logger.log(`Initial Admin account created cleanly (id=${String(created._id)}).`);
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  void runAdminBootstrapCli().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Admin bootstrap failed: ${message}`);
    process.exit(1);
  });
}
