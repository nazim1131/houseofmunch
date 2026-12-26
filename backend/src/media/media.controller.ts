import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Inject,
  Optional,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { IsOptional, IsString, MaxLength } from "class-validator";
import { Model } from "mongoose";
import { Roles } from "../auth/decorators/auth.decorators";
import { JwtAuthGuard, RolesGuard } from "../auth/guards/auth.guards";
import { Role } from "../common/enums/role.enum";
import { Product, ProductDocument } from "../products/schemas/product.schema";
import {
  CLOUDINARY_PROVIDER_TOKEN,
  type CloudinaryProvider,
  type CloudinarySignedUploadParams,
  type CloudinaryUploadResult,
  type UploadedImageFile,
} from "./cloudinary-provider.interface";

class SignMediaUploadDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  subfolder?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  publicId?: string;
}

@ApiTags("Admin Media (Cloudinary)")
@ApiBearerAuth("access-token")
@Controller("admin/media")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminMediaController {
  constructor(
    @Inject(CLOUDINARY_PROVIDER_TOKEN)
    private readonly cloudinaryProvider: CloudinaryProvider,
    @Optional()
    @InjectModel(Product.name)
    private readonly productModel?: Model<ProductDocument> | null,
  ) {}

  @Post("sign")
  @ApiOperation({ summary: "Generate a signed Cloudinary upload payload (Admin only)" })
  @ApiResponse({ status: 201, description: "Signed upload parameters (no secrets returned)" })
  signUpload(@Body() dto: SignMediaUploadDto): CloudinarySignedUploadParams {
    return this.cloudinaryProvider.signUpload({
      subfolder: dto.subfolder,
      publicId: dto.publicId,
    });
  }

  @Post("upload")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Validate and upload an image file to Cloudinary (Admin only)" })
  @ApiResponse({ status: 201, description: "Uploaded and optimized Cloudinary asset metadata" })
  uploadMedia(
    @UploadedFile() file: UploadedImageFile,
    @Body() dto: SignMediaUploadDto,
  ): Promise<CloudinaryUploadResult> {
    return this.cloudinaryProvider.uploadImage(file, {
      subfolder: dto.subfolder,
      publicId: dto.publicId,
    });
  }

  @Delete()
  @ApiOperation({ summary: "Delete an unattached draft media asset from Cloudinary (Admin only)" })
  @ApiQuery({ name: "publicId", required: true })
  @ApiResponse({ status: 200, description: "Draft asset deleted from Cloudinary" })
  async deleteDraftMedia(
    @Query("publicId") publicId?: string,
  ): Promise<{ deleted: true; publicId: string; result: string }> {
    const normalizedPublicId = (publicId ?? "").trim();
    if (!normalizedPublicId) {
      throw new BadRequestException("publicId query parameter is required.");
    }
    if (normalizedPublicId.length > 250) {
      throw new BadRequestException("publicId is too long.");
    }
    if (
      normalizedPublicId.includes("\\") ||
      normalizedPublicId.startsWith("/") ||
      normalizedPublicId.endsWith("/") ||
      normalizedPublicId.includes("//") ||
      !/^[a-zA-Z0-9/_-]+$/.test(normalizedPublicId)
    ) {
      throw new BadRequestException("Invalid publicId format.");
    }

    const segments = normalizedPublicId.split("/");
    if (segments.some((seg) => !seg || seg === "." || seg === "..")) {
      throw new BadRequestException("Invalid publicId path.");
    }

    const rawUploadFolder =
      this.cloudinaryProvider.getUploadFolder?.() ?? "house-of-munch/products";
    const authorizedFolder = rawUploadFolder.trim().replace(/^\/+|\/+$/g, "");
    if (
      !authorizedFolder ||
      authorizedFolder.includes("..") ||
      authorizedFolder.includes("\\") ||
      !/^[a-zA-Z0-9/_-]+$/.test(authorizedFolder)
    ) {
      throw new BadRequestException("Invalid media upload folder configuration.");
    }
    if (
      !normalizedPublicId.startsWith(`${authorizedFolder}/`) ||
      normalizedPublicId.length <= authorizedFolder.length + 1
    ) {
      throw new ForbiddenException("Media asset is outside the authorized upload folder.");
    }

    if (this.productModel) {
      const attachedProduct = await this.productModel
        .findOne({ "mediaAssets.publicId": normalizedPublicId })
        .exec();
      if (attachedProduct) {
        throw new ConflictException(
          "Cannot delete media asset attached to an existing product. Use the product image endpoint instead.",
        );
      }
    }

    const { result } = await this.cloudinaryProvider.deleteImage(normalizedPublicId);
    return { deleted: true, publicId: normalizedPublicId, result };
  }
}
