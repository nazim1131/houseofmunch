import { BadRequestException } from "@nestjs/common";
import { Model } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { AccountStatus, Role } from "../common/enums/role.enum";
import { UserDocument } from "./schemas/user.schema";
import { UsersService } from "./users.service";

describe("UsersService saved address coordinates & legacy compatibility", () => {
  let userModel: InMemoryModel;
  let usersService: UsersService;
  let customerId: string;

  beforeEach(async () => {
    userModel = new InMemoryModel(["email", "phone"]);
    usersService = new UsersService(userModel as unknown as Model<UserDocument>);
    const customer = await userModel.create({
      name: "Naheed Zahra",
      email: "nahid@example.in",
      phone: "+916306536528",
      role: Role.CUSTOMER,
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
      savedAddresses: [
        {
          id: "addr_legacy",
          label: "Legacy Home",
          address: "12 Old Lane, Noida",
          landmark: "Near Water Tank",
          contact: "+916306536528",
          isDefault: false,
          updatedAt: new Date("2025-01-01T00:00:00Z"),
        },
      ],
    });
    customerId = String(customer._id);
  });

  it("saves coordinates + formattedAddress, restores them, and preserves legacy addresses without coordinates", async () => {
    const afterCreate = await usersService.createCustomerAddress(customerId, {
      label: "Pinned Office",
      address: "Plot 44, Sector 18",
      landmark: "Opposite Metro Gate 2",
      contact: "+916306536528",
      latitude: 28.570789,
      longitude: 77.326091,
      formattedAddress: "Plot 44, Sector 18, Noida, Uttar Pradesh, 201301, India",
      mapPinLabel: "Tower B Entrance",
      deliveryInstructions: "Call on arrival",
      isDefault: true,
    });

    const created = afterCreate.find((entry) => entry.label === "Pinned Office");
    expect(created).toBeDefined();
    expect(created?.latitude).toBe(28.570789);
    expect(created?.longitude).toBe(77.326091);
    expect(created?.formattedAddress).toBe(
      "Plot 44, Sector 18, Noida, Uttar Pradesh, 201301, India",
    );

    const legacy = afterCreate.find((entry) => entry.id === "addr_legacy");
    expect(legacy).toBeDefined();
    expect(legacy?.latitude).toBeUndefined();
    expect(legacy?.longitude).toBeUndefined();

    // Update marker coordinates on existing address and confirm legacy address still updates cleanly
    const afterPinEdit = await usersService.updateCustomerAddress(customerId, created!.id, {
      latitude: 28.571234,
      longitude: 77.327456,
      formattedAddress: "Updated Block A, Sector 18, Noida",
    });
    const updated = afterPinEdit.find((entry) => entry.id === created!.id);
    expect(updated?.latitude).toBe(28.571234);
    expect(updated?.longitude).toBe(77.327456);
    expect(updated?.formattedAddress).toBe("Updated Block A, Sector 18, Noida");

    const afterLegacyEdit = await usersService.updateCustomerAddress(customerId, "addr_legacy", {
      landmark: "Opposite Park",
    });
    expect(afterLegacyEdit.find((entry) => entry.id === "addr_legacy")?.landmark).toBe(
      "Opposite Park",
    );
  });

  it("rejects mismatched coordinate pairs and out-of-range coordinates", async () => {
    await expect(
      usersService.createCustomerAddress(customerId, {
        label: "Half Pin",
        address: "100 Sample Road, Noida",
        latitude: 28.6139,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      usersService.createCustomerAddress(customerId, {
        label: "Bad Lat",
        address: "100 Sample Road, Noida",
        latitude: 95,
        longitude: 77.209,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      usersService.createCustomerAddress(customerId, {
        label: "Bad Lng",
        address: "100 Sample Road, Noida",
        latitude: 28.6139,
        longitude: 185,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
