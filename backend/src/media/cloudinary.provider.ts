import { createHash } from "node:crypto";
import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  CloudinaryProvider,
  CloudinarySignedUploadParams,
  CloudinaryUploadResult,
  UploadedImageFile,
} from "./cloudinary-provider.interface";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const CLOUDINARY_TIMEOUT_MS = 15_000;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);
const DELIVERY_TRANSFORMATION = "f_auto,q_auto,w_1200,c_limit";

export function validateProductImageUpload(file: UploadedImageFile | undefined): void {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new BadRequestException("An image file is required.");
  }

  if (file.size > MAX_IMAGE_BYTES || file.buffer.length > MAX_IMAGE_BYTES) {
    throw new BadRequestException("Image file size must not exceed 5 MB.");
  }

  const mime = (file.mimetype ?? "").toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    throw new BadRequestException(
      "Unsupported image type. Allowed formats: JPEG, PNG, WebP, and AVIF.",
    );
  }

  const buf = file.buffer;
  const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng =
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;
  const isWebp =
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP";
  const isAvif =
    buf.length >= 12 &&
    buf.subarray(4, 8).toString("ascii") === "ftyp" &&
    ["avif", "avis"].includes(buf.subarray(8, 12).toString("ascii"));

  const signatureMatchesMime =
    (mime === "image/jpeg" && isJpeg) ||
    (mime === "image/png" && isPng) ||
    (mime === "image/webp" && isWebp) ||
    (mime === "image/avif" && isAvif);

  if (!signatureMatchesMime) {
    throw new BadRequestException("File content does not match its declared image format.");
  }
}

export function sanitizeCloudinarySubfolder(baseFolder: string, subfolder?: string): string {
  const cleanBase =
    baseFolder
      .trim()
      .replace(/^\/+|\/+$/g, "")
      .replace(/\.\.+/g, "") || "house-of-munch/products";
  if (!subfolder?.trim()) {
    return cleanBase;
  }
  const cleanSub = subfolder
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!cleanSub) {
    return cleanBase;
  }
  return `${cleanBase}/${cleanSub}`;
}

@Injectable()
export class CloudinaryApiProvider implements CloudinaryProvider {
  private readonly logger = new Logger(CloudinaryApiProvider.name);

  constructor(private readonly configService: ConfigService) {}

  private getCredentials(): {
    cloudName: string;
    apiKey: string;
    apiSecret: string;
    uploadFolder: string;
  } {
    return {
      cloudName: (this.configService.get<string>("cloudinary.cloudName") ?? "").trim(),
      apiKey: (this.configService.get<string>("cloudinary.apiKey") ?? "").trim(),
      apiSecret: (this.configService.get<string>("cloudinary.apiSecret") ?? "").trim(),
      uploadFolder: (
        this.configService.get<string>("cloudinary.uploadFolder") ?? "house-of-munch/products"
      ).trim(),
    };
  }

  isConfigured(): boolean {
    const { cloudName, apiKey, apiSecret } = this.getCredentials();
    return Boolean(cloudName && apiKey && apiSecret);
  }

  getUploadFolder(): string {
    return sanitizeCloudinarySubfolder(this.getCredentials().uploadFolder);
  }

  private requireCredentials() {
    const creds = this.getCredentials();
    if (!creds.cloudName || !creds.apiKey || !creds.apiSecret) {
      throw new ServiceUnavailableException(
        "Cloudinary media storage is not configured on the server.",
      );
    }
    return creds;
  }

  private signParams(params: Record<string, string | number>, apiSecret: string): string {
    const toSign = Object.keys(params)
      .filter((k) => params[k] !== undefined && params[k] !== "")
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join("&");

    return createHash("sha1").update(`${toSign}${apiSecret}`).digest("hex");
  }

  buildOptimizedUrl(publicId: string, options?: { width?: number; height?: number }): string {
    const { cloudName } = this.getCredentials();
    const safePublicId = publicId.replace(/^\/+/, "");
    const transforms = ["f_auto", "q_auto"];
    if (options?.width) {
      transforms.push(`w_${Math.round(options.width)}`);
    }
    if (options?.height) {
      transforms.push(`h_${Math.round(options.height)}`);
    }
    if (options?.width || options?.height) {
      transforms.push("c_limit");
    }
    const cloudSegment = cloudName || "unconfigured";
    return `https://res.cloudinary.com/${encodeURIComponent(cloudSegment)}/image/upload/${transforms.join(",")}/${safePublicId}`;
  }

  signUpload(options?: { subfolder?: string; publicId?: string }): CloudinarySignedUploadParams {
    const { cloudName, apiKey, apiSecret, uploadFolder } = this.requireCredentials();
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = sanitizeCloudinarySubfolder(uploadFolder, options?.subfolder);
    const cleanPublicId = options?.publicId
      ?.trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");

    const signable: Record<string, string | number> = {
      folder,
      timestamp,
      ...(cleanPublicId ? { public_id: cleanPublicId } : {}),
    };

    return {
      cloudName,
      apiKey,
      signature: this.signParams(signable, apiSecret),
      timestamp,
      folder,
      uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      transformation: DELIVERY_TRANSFORMATION,
    };
  }

  async uploadImage(
    file: UploadedImageFile,
    options?: { subfolder?: string; publicId?: string },
  ): Promise<CloudinaryUploadResult> {
    validateProductImageUpload(file);
    const signed = this.signUpload(options);

    const formData = new FormData();
    formData.append(
      "file",
      new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }),
      file.originalname || "product-image",
    );
    formData.append("api_key", signed.apiKey);
    formData.append("timestamp", String(signed.timestamp));
    formData.append("signature", signed.signature);
    formData.append("folder", signed.folder);

    const cleanPublicId = options?.publicId
      ?.trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (cleanPublicId) {
      formData.append("public_id", cleanPublicId);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CLOUDINARY_TIMEOUT_MS);

    try {
      const response = await fetch(signed.uploadUrl, {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      const bodyText = await response.text();
      let parsed: Record<string, unknown> = {};
      if (bodyText) {
        try {
          parsed = JSON.parse(bodyText) as Record<string, unknown>;
        } catch {
          parsed = {};
        }
      }

      if (!response.ok) {
        const msg =
          typeof (parsed.error as { message?: unknown } | undefined)?.message === "string"
            ? (parsed.error as { message: string }).message
            : `Cloudinary upload failed with HTTP ${response.status}`;
        this.logger.warn(`Cloudinary upload rejected: status=${response.status}`);
        throw new BadGatewayException(msg);
      }

      const uploadedPublicId = String(parsed.public_id ?? "");
      if (!uploadedPublicId) {
        throw new BadGatewayException("Cloudinary upload response omitted public_id.");
      }

      const secureUrl = this.buildOptimizedUrl(uploadedPublicId, { width: 1200 });
      const thumbnailUrl = this.buildOptimizedUrl(uploadedPublicId, { width: 480 });

      return {
        publicId: uploadedPublicId,
        url: String(parsed.secure_url ?? parsed.url ?? secureUrl),
        secureUrl,
        thumbnailUrl,
        ...(typeof parsed.width === "number" ? { width: parsed.width } : {}),
        ...(typeof parsed.height === "number" ? { height: parsed.height } : {}),
        bytes: typeof parsed.bytes === "number" ? parsed.bytes : file.size,
        format: typeof parsed.format === "string" ? parsed.format : "jpg",
      };
    } catch (err) {
      if (err instanceof BadGatewayException || err instanceof ServiceUnavailableException) {
        throw err;
      }
      if (err instanceof Error && err.name === "AbortError") {
        throw new BadGatewayException("Cloudinary upload timed out.");
      }
      this.logger.error("Cloudinary upload failed due to network error.");
      throw new BadGatewayException("Unable to upload image to media storage.");
    } finally {
      clearTimeout(timer);
    }
  }

  async deleteImage(publicId: string): Promise<{ result: string }> {
    const trimmedId = publicId.trim();
    if (!trimmedId) {
      throw new BadRequestException("Cloudinary publicId is required.");
    }

    const { cloudName, apiKey, apiSecret } = this.requireCredentials();
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = this.signParams(
      { invalidate: "true", public_id: trimmedId, timestamp },
      apiSecret,
    );

    const formData = new FormData();
    formData.append("public_id", trimmedId);
    formData.append("api_key", apiKey);
    formData.append("timestamp", String(timestamp));
    formData.append("invalidate", "true");
    formData.append("signature", signature);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CLOUDINARY_TIMEOUT_MS);

    try {
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`,
        {
          method: "POST",
          body: formData,
          signal: controller.signal,
        },
      );

      const raw = await response.text();
      let parsed: Record<string, unknown> = {};
      if (raw) {
        try {
          parsed = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          parsed = {};
        }
      }

      if (!response.ok) {
        this.logger.warn(`Cloudinary delete rejected: status=${response.status}`);
        throw new BadGatewayException("Unable to delete image from media storage.");
      }

      return { result: typeof parsed.result === "string" ? parsed.result : "ok" };
    } catch (err) {
      if (err instanceof BadGatewayException || err instanceof ServiceUnavailableException) {
        throw err;
      }
      throw new BadGatewayException("Unable to reach media storage for image deletion.");
    } finally {
      clearTimeout(timer);
    }
  }
}
