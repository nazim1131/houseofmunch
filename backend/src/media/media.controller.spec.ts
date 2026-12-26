import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { ROLES_KEY } from "../auth/decorators/auth.decorators";
import { Role } from "../common/enums/role.enum";
import type { CloudinaryProvider } from "./cloudinary-provider.interface";
import { AdminMediaController } from "./media.controller";

describe("AdminMediaController (HIGH-03 Cloudinary delete authorization)", () => {
  const makeController = (opts?: {
    uploadFolder?: string;
    attachedProduct?: Record<string, unknown> | null;
  }) => {
    const deleteImage = jest.fn().mockResolvedValue({ result: "ok" });
    const cloudinaryProvider: CloudinaryProvider = {
      isConfigured: () => true,
      getUploadFolder: () => opts?.uploadFolder ?? "house-of-munch/products",
      signUpload: jest.fn(),
      uploadImage: jest.fn(),
      deleteImage,
      buildOptimizedUrl: jest.fn(),
    };
    const exec = jest.fn().mockResolvedValue(opts?.attachedProduct ?? null);
    const findOne = jest.fn().mockReturnValue({ exec });
    const productModel = { findOne } as unknown as ConstructorParameters<
      typeof AdminMediaController
    >[1];

    const controller = new AdminMediaController(cloudinaryProvider, productModel);
    return { controller, deleteImage, findOne };
  };

  it("restricts AdminMediaController to Role.ADMIN", () => {
    const roles = Reflect.getMetadata(ROLES_KEY, AdminMediaController) as Role[] | undefined;
    expect(roles).toEqual([Role.ADMIN]);
  });

  it("deletes a valid unattached draft asset inside the authorized upload folder", async () => {
    const { controller, deleteImage } = makeController();
    const res = await controller.deleteDraftMedia("house-of-munch/products/burger-123");
    expect(res).toEqual({
      deleted: true,
      publicId: "house-of-munch/products/burger-123",
      result: "ok",
    });
    expect(deleteImage).toHaveBeenCalledWith("house-of-munch/products/burger-123");
  });

  it("rejects deleting assets outside the configured uploadFolder with ForbiddenException", async () => {
    const { controller, deleteImage } = makeController();
    await expect(controller.deleteDraftMedia("other-app/avatars/user-1")).rejects.toThrow(
      ForbiddenException,
    );
    await expect(controller.deleteDraftMedia("house-of-munch/products-other/item")).rejects.toThrow(
      ForbiddenException,
    );
    expect(deleteImage).not.toHaveBeenCalled();
  });

  it("rejects path traversal and malformed publicIds with BadRequestException", async () => {
    const { controller, deleteImage } = makeController();
    for (const bad of [
      "",
      "   ",
      "house-of-munch/products/../secret",
      "house-of-munch/products\\item",
      "/house-of-munch/products/item",
      "house-of-munch/products/item/",
      "house-of-munch/products//item",
      "house-of-munch/products/bad?query=1",
      "house-of-munch/products/" + "a".repeat(240),
    ]) {
      await expect(controller.deleteDraftMedia(bad)).rejects.toThrow(BadRequestException);
    }
    expect(deleteImage).not.toHaveBeenCalled();
  });

  it("blocks deletion when media is attached to an existing product", async () => {
    const { controller, deleteImage } = makeController({
      attachedProduct: { _id: "prod-1", name: "Burger" },
    });
    await expect(controller.deleteDraftMedia("house-of-munch/products/attached-1")).rejects.toThrow(
      ConflictException,
    );
    expect(deleteImage).not.toHaveBeenCalled();
  });

  it("rejects deletion if configured uploadFolder is invalid", async () => {
    const { controller, deleteImage } = makeController({ uploadFolder: "../escape" });
    await expect(controller.deleteDraftMedia("house-of-munch/products/item-1")).rejects.toThrow(
      BadRequestException,
    );
    expect(deleteImage).not.toHaveBeenCalled();
  });
});
