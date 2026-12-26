export const CLOUDINARY_PROVIDER_TOKEN = Symbol("CLOUDINARY_PROVIDER");

export interface CloudinarySignedUploadParams {
  cloudName: string;
  apiKey: string;
  signature: string;
  timestamp: number;
  folder: string;
  uploadUrl: string;
  transformation: string;
}

export interface CloudinaryUploadResult {
  publicId: string;
  url: string;
  secureUrl: string;
  thumbnailUrl: string;
  width?: number;
  height?: number;
  bytes: number;
  format: string;
}

export interface UploadedImageFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface CloudinaryProvider {
  isConfigured(): boolean;
  getUploadFolder?(): string;
  signUpload(options?: { subfolder?: string; publicId?: string }): CloudinarySignedUploadParams;
  uploadImage(
    file: UploadedImageFile,
    options?: { subfolder?: string; publicId?: string },
  ): Promise<CloudinaryUploadResult>;
  deleteImage(publicId: string): Promise<{ result: string }>;
  buildOptimizedUrl(publicId: string, options?: { width?: number; height?: number }): string;
}
