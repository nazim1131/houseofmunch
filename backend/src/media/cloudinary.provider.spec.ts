import { createHash } from "node:crypto";
import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  CloudinaryApiProvider,
  sanitizeCloudinarySubfolder,
  validateProductImageUpload,
} from "./cloudinary.provider";

function makeConfig(map: Record<string, string>): ConfigService {
  return {
    get: <T = string>(key: string): T | undefined => map[key] as T | undefined,
  } as unknown as ConfigService;
}

const VALID_PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe("CloudinaryApiProvider", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("validates image MIME type, size limit, and binary magic bytes", () => {
    expect(() => validateProductImageUpload(undefined)).toThrow(BadRequestException);

    // Reject SVG to prevent embedded script XSS
    expect(() =>
      validateProductImageUpload({
        originalname: "xss.svg",
        mimetype: "image/svg+xml",
        size: 32,
        buffer: Buffer.from("<svg><script>alert(1)</script></svg>"),
      }),
    ).toThrow(BadRequestException);

    // Reject spoofed MIME with wrong magic bytes
    expect(() =>
      validateProductImageUpload({
        originalname: "fake.png",
        mimetype: "image/png",
        size: 16,
        buffer: Buffer.from("MZ-not-a-real-png"),
      }),
    ).toThrow(BadRequestException);

    // Reject oversized upload (> 5 MB)
    expect(() =>
      validateProductImageUpload({
        originalname: "huge.png",
        mimetype: "image/png",
        size: 5 * 1024 * 1024 + 1,
        buffer: VALID_PNG_HEADER,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      validateProductImageUpload({
        originalname: "paneer.png",
        mimetype: "image/png",
        size: VALID_PNG_HEADER.length,
        buffer: VALID_PNG_HEADER,
      }),
    ).not.toThrow();
  });

  it("sanitizes subfolders, refuses unconfigured operations, and generates valid SHA-1 signatures without secrets", () => {
    expect(sanitizeCloudinarySubfolder("house-of-munch/products", "../secret/Pizza!")).toBe(
      "house-of-munch/products/secret-pizza",
    );

    const unconfigured = new CloudinaryApiProvider(makeConfig({}));
    expect(unconfigured.isConfigured()).toBe(false);
    expect(() => unconfigured.signUpload()).toThrow(ServiceUnavailableException);

    const provider = new CloudinaryApiProvider(
      makeConfig({
        "cloudinary.cloudName": "hom-cloud",
        "cloudinary.apiKey": "123456789",
        "cloudinary.apiSecret": "super_secret_cloud_key",
        "cloudinary.uploadFolder": "house-of-munch/products",
      }),
    );

    const signed = provider.signUpload({ subfolder: "pizza", publicId: "hero_1" });
    expect(signed.cloudName).toBe("hom-cloud");
    expect(signed.apiKey).toBe("123456789");
    expect(signed.folder).toBe("house-of-munch/products/pizza");
    expect((signed as unknown as Record<string, unknown>).apiSecret).toBeUndefined();

    const expectedSig = createHash("sha1")
      .update(
        `folder=house-of-munch/products/pizza&public_id=hero_1&timestamp=${signed.timestamp}super_secret_cloud_key`,
      )
      .digest("hex");
    expect(signed.signature).toBe(expectedSig);

    expect(provider.buildOptimizedUrl("house-of-munch/products/pizza/img", { width: 480 })).toBe(
      "https://res.cloudinary.com/hom-cloud/image/upload/f_auto,q_auto,w_480,c_limit/house-of-munch/products/pizza/img",
    );
  });

  it("uploads and deletes assets cleanly via mocked Cloudinary REST responses", async () => {
    const provider = new CloudinaryApiProvider(
      makeConfig({
        "cloudinary.cloudName": "hom-cloud",
        "cloudinary.apiKey": "123456789",
        "cloudinary.apiSecret": "super_secret_cloud_key",
      }),
    );

    jest.spyOn(global, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          public_id: "house-of-munch/products/paneer/img_1",
          secure_url: "https://res.cloudinary.com/hom-cloud/image/upload/v1/img_1.png",
          width: 800,
          height: 600,
          bytes: 12000,
          format: "png",
        }),
    } as Response);

    const uploaded = await provider.uploadImage(
      {
        originalname: "paneer.png",
        mimetype: "image/png",
        size: VALID_PNG_HEADER.length,
        buffer: VALID_PNG_HEADER,
      },
      { subfolder: "paneer" },
    );
    expect(uploaded.publicId).toBe("house-of-munch/products/paneer/img_1");
    expect(uploaded.secureUrl).toContain("/f_auto,q_auto,w_1200,c_limit/");
    expect(uploaded.thumbnailUrl).toContain("/f_auto,q_auto,w_480,c_limit/");

    jest.spyOn(global, "fetch").mockResolvedValueOnce({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ result: "ok" }),
    } as Response);
    const deleted = await provider.deleteImage("house-of-munch/products/paneer/img_1");
    expect(deleted.result).toBe("ok");
  });
});
