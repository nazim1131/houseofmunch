import type { Socket } from "socket.io";
import { Role } from "../common/enums/role.enum";
import { OrdersGateway } from "./orders.gateway";

describe("OrdersGateway (bounded realtime:sync & role consistency)", () => {
  it("pushes updatedAt filter and limit(25) into MongoDB for staff realtime:sync", async () => {
    const exec = jest.fn().mockResolvedValue([]);
    const limit = jest.fn().mockReturnValue({ exec });
    const sort = jest.fn().mockReturnValue({ limit });
    const find = jest.fn().mockReturnValue({ sort });
    const orderModel = { find } as unknown as ConstructorParameters<typeof OrdersGateway>[4];

    const sessionService = {
      isSessionActive: jest.fn().mockResolvedValue(true),
    } as unknown as ConstructorParameters<typeof OrdersGateway>[1];

    const gateway = new OrdersGateway(
      {} as ConstructorParameters<typeof OrdersGateway>[0],
      sessionService,
      {} as ConstructorParameters<typeof OrdersGateway>[2],
      {} as ConstructorParameters<typeof OrdersGateway>[3],
      orderModel,
    );

    const client = {
      data: {
        user: {
          id: "admin-1",
          name: "Owner",
          role: Role.ADMIN,
          permissions: [],
          sessionId: "sess-1",
        },
      },
      emit: jest.fn(),
      disconnect: jest.fn(),
      join: jest.fn(),
    } as unknown as Socket;

    const since = "2026-12-25T00:00:00.000Z";
    const result = await gateway.handleReconnectSync(client, { since });

    expect(result).toEqual({ ok: true, orders: [] });
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        isArchived: { $ne: true },
        updatedAt: { $gte: new Date(since) },
      }),
    );
    expect(limit).toHaveBeenCalledWith(25);
  });
});
