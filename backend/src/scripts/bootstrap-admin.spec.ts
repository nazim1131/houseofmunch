import { Model } from "mongoose";
import { DEFAULT_ROLE_PERMISSIONS, Permission } from "../common/enums/permission.enum";
import { AccountStatus, Role } from "../common/enums/role.enum";
import type { UserDocument } from "../users/schemas/user.schema";
import { parseBootstrapCliArgs, promoteVerifiedCustomerToOwnerAdmin } from "./bootstrap-admin";

function makeCustomerDoc(overrides: Partial<UserDocument> = {}): UserDocument {
  return {
    _id: "user-123" as unknown as UserDocument["_id"],
    name: "Mohammad Nazim",
    email: "owner@example.com",
    phone: "+918447240204",
    passwordHash: "$2b$12$preservedHash",
    role: Role.CUSTOMER,
    permissions: [Permission.CUSTOMER_PROFILE_READ, Permission.CUSTOMER_ACCOUNT_DELETE],
    status: AccountStatus.ACTIVE,
    emailVerified: true,
    phoneVerified: false,
    savedAddresses: [],
    ...overrides,
  } as unknown as UserDocument;
}

describe("Owner Admin CLI bootstrap promotion", () => {
  it("parses promotion CLI flags cleanly", () => {
    const parsed = parseBootstrapCliArgs([
      "--promote-existing",
      "--email=Owner@Example.com",
      "--confirm-email",
      "owner@example.com",
      "--yes",
    ]);

    expect(parsed).toEqual({
      promoteExisting: true,
      email: "Owner@Example.com",
      confirmEmail: "owner@example.com",
      yes: true,
      dryRun: false,
    });
  });

  it("refuses promotion when an ADMIN account already exists", async () => {
    const userModel = { updateOne: jest.fn() };
    const usersService = {
      countAdmins: jest.fn().mockResolvedValue(1),
      findByEmail: jest.fn().mockResolvedValue(makeCustomerDoc()),
      findById: jest.fn(),
    };
    const sessionService = { revokeAllUserSessions: jest.fn() };

    await expect(
      promoteVerifiedCustomerToOwnerAdmin(
        {
          userModel: userModel as unknown as Pick<Model<UserDocument>, "updateOne">,
          usersService,
          sessionService,
        },
        {
          email: "owner@example.com",
          confirmPromotion: async () => true,
        },
      ),
    ).rejects.toThrow("ADMIN account already exists");

    expect(userModel.updateOne).not.toHaveBeenCalled();
    expect(sessionService.revokeAllUserSessions).not.toHaveBeenCalled();
  });

  it("refuses promotion when account is missing, unverified, disabled, or non-customer", async () => {
    const userModel = { updateOne: jest.fn() };
    const sessionService = { revokeAllUserSessions: jest.fn() };

    await expect(
      promoteVerifiedCustomerToOwnerAdmin(
        {
          userModel: userModel as unknown as Pick<Model<UserDocument>, "updateOne">,
          usersService: {
            countAdmins: jest.fn().mockResolvedValue(0),
            findByEmail: jest.fn().mockResolvedValue(null),
            findById: jest.fn(),
          },
          sessionService,
        },
        { email: "missing@example.com", confirmPromotion: async () => true },
      ),
    ).rejects.toThrow("No account found");

    await expect(
      promoteVerifiedCustomerToOwnerAdmin(
        {
          userModel: userModel as unknown as Pick<Model<UserDocument>, "updateOne">,
          usersService: {
            countAdmins: jest.fn().mockResolvedValue(0),
            findByEmail: jest.fn().mockResolvedValue(makeCustomerDoc({ emailVerified: false })),
            findById: jest.fn(),
          },
          sessionService,
        },
        { email: "owner@example.com", confirmPromotion: async () => true },
      ),
    ).rejects.toThrow("email is not verified");

    await expect(
      promoteVerifiedCustomerToOwnerAdmin(
        {
          userModel: userModel as unknown as Pick<Model<UserDocument>, "updateOne">,
          usersService: {
            countAdmins: jest.fn().mockResolvedValue(0),
            findByEmail: jest
              .fn()
              .mockResolvedValue(makeCustomerDoc({ status: AccountStatus.DISABLED })),
            findById: jest.fn(),
          },
          sessionService,
        },
        { email: "owner@example.com", confirmPromotion: async () => true },
      ),
    ).rejects.toThrow("Only an ACTIVE account");

    await expect(
      promoteVerifiedCustomerToOwnerAdmin(
        {
          userModel: userModel as unknown as Pick<Model<UserDocument>, "updateOne">,
          usersService: {
            countAdmins: jest.fn().mockResolvedValue(0),
            findByEmail: jest.fn().mockResolvedValue(makeCustomerDoc({ role: Role.MANAGER })),
            findById: jest.fn(),
          },
          sessionService,
        },
        { email: "owner@example.com", confirmPromotion: async () => true },
      ),
    ).rejects.toThrow("Only an existing verified CUSTOMER account");
  });

  it("aborts cleanly without DB writes if explicit confirmation returns false", async () => {
    const userModel = { updateOne: jest.fn() };
    const sessionService = { revokeAllUserSessions: jest.fn() };

    await expect(
      promoteVerifiedCustomerToOwnerAdmin(
        {
          userModel: userModel as unknown as Pick<Model<UserDocument>, "updateOne">,
          usersService: {
            countAdmins: jest.fn().mockResolvedValue(0),
            findByEmail: jest.fn().mockResolvedValue(makeCustomerDoc()),
            findById: jest.fn(),
          },
          sessionService,
        },
        {
          email: "  Owner@Example.com ",
          confirmPromotion: async () => false,
        },
      ),
    ).rejects.toThrow("explicit confirmation was not provided");

    expect(userModel.updateOne).not.toHaveBeenCalled();
    expect(sessionService.revokeAllUserSessions).not.toHaveBeenCalled();
  });

  it("promotes the verified active customer by normalized email, revokes sessions, preserves profile fields, and writes an audit log", async () => {
    const initialUser = makeCustomerDoc();
    const promotedUser = makeCustomerDoc({
      role: Role.ADMIN,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
    });
    const execMock = jest.fn().mockResolvedValue({ matchedCount: 1, modifiedCount: 1 });
    const updateOneMock = jest.fn().mockReturnValue({ exec: execMock });
    const findByEmailMock = jest.fn().mockResolvedValue(initialUser);
    const findByIdMock = jest.fn().mockResolvedValue(promotedUser);
    const revokeAllMock = jest.fn().mockResolvedValue(undefined);
    const logMock = jest.fn();

    const result = await promoteVerifiedCustomerToOwnerAdmin(
      {
        userModel: { updateOne: updateOneMock } as unknown as Pick<
          Model<UserDocument>,
          "updateOne"
        >,
        usersService: {
          countAdmins: jest.fn().mockResolvedValue(0),
          findByEmail: findByEmailMock,
          findById: findByIdMock,
        },
        sessionService: { revokeAllUserSessions: revokeAllMock },
        logger: { log: logMock, warn: jest.fn() },
      },
      {
        email: "  OWNER@Example.COM ",
        confirmPromotion: async (preview) => preview.email === "owner@example.com",
      },
    );

    expect(findByEmailMock).toHaveBeenCalledWith("owner@example.com");
    expect(updateOneMock).toHaveBeenCalledWith(
      {
        _id: initialUser._id,
        email: "owner@example.com",
        role: Role.CUSTOMER,
        status: AccountStatus.ACTIVE,
        emailVerified: true,
      },
      {
        $set: {
          role: Role.ADMIN,
          permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
        },
      },
      { overwriteImmutable: true },
    );
    expect(revokeAllMock).toHaveBeenCalledWith("user-123", "OWNER_ADMIN_BOOTSTRAP_PROMOTION");
    expect(logMock).toHaveBeenCalledTimes(1);
    const loggedPayload = JSON.parse(String(logMock.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(loggedPayload.event).toBe("OWNER_ADMIN_BOOTSTRAP_PROMOTED");
    expect(loggedPayload.email).toBe("owner@example.com");
    expect(loggedPayload.previousRole).toBe(Role.CUSTOMER);
    expect(loggedPayload.newRole).toBe(Role.ADMIN);

    expect(result).toEqual({
      promoted: true,
      dryRun: false,
      userId: "user-123",
      email: "owner@example.com",
      previousRole: Role.CUSTOMER,
      newRole: Role.ADMIN,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
      sessionsRevoked: true,
    });
  });
});
