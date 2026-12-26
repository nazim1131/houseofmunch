import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { Roles } from "../auth/decorators/auth.decorators";
import { JwtAuthGuard, RolesGuard } from "../auth/guards/auth.guards";
import { Role } from "../common/enums/role.enum";
import type { UploadedImageFile } from "../media/cloudinary-provider.interface";
import {
  CreateProductDto,
  ListProductsQueryDto,
  UpdateProductAvailabilityDto,
  UpdateProductDto,
} from "./dto/product.dto";
import { PaginatedProductsView, ProductsService, ProductView } from "./products.service";

class UploadProductImageDto {
  @IsOptional()
  @IsIn(["primary", "gallery"])
  role?: "primary" | "gallery";

  @IsOptional()
  @IsString()
  @MaxLength(200)
  replacePublicId?: string;
}

@ApiTags("Menu Products (Public)")
@Controller("menu/products")
export class PublicProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @ApiOperation({
    summary: "List available products under active categories with pagination/filters",
  })
  async listPublic(@Query() query: ListProductsQueryDto): Promise<PaginatedProductsView> {
    return this.productsService.listPublic(query);
  }

  @Get(":idOrSlug")
  @ApiOperation({ summary: "Get public product details including available add-ons" })
  @ApiResponse({
    status: 404,
    description: "Product not found, unavailable, or category inactive.",
  })
  async getPublicOne(@Param("idOrSlug") idOrSlug: string): Promise<ProductView> {
    return this.productsService.getPublicByIdOrSlug(idOrSlug);
  }
}

@ApiTags("Admin Products")
@ApiBearerAuth()
@Controller("admin/products")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @ApiOperation({ summary: "List all products for Admin with filtering and pagination" })
  async listAdmin(@Query() query: ListProductsQueryDto): Promise<PaginatedProductsView> {
    return this.productsService.listAdmin(query);
  }

  @Get(":idOrSlug")
  @ApiOperation({ summary: "Get any product details for Admin" })
  async getAdminOne(@Param("idOrSlug") idOrSlug: string): Promise<ProductView> {
    return this.productsService.getAdminByIdOrSlug(idOrSlug);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a new product (Admin only)" })
  async create(@Body() dto: CreateProductDto): Promise<ProductView> {
    return this.productsService.create(dto);
  }

  @Patch(":idOrSlug")
  @ApiOperation({ summary: "Update a product (Admin only)" })
  async update(
    @Param("idOrSlug") idOrSlug: string,
    @Body() dto: UpdateProductDto,
  ): Promise<ProductView> {
    return this.productsService.update(idOrSlug, dto);
  }

  @Patch(":idOrSlug/availability")
  @ApiOperation({ summary: "Toggle product stock availability (Admin only)" })
  async updateAvailability(
    @Param("idOrSlug") idOrSlug: string,
    @Body() dto: UpdateProductAvailabilityDto,
  ): Promise<ProductView> {
    return this.productsService.setAvailability(idOrSlug, dto.available);
  }

  @Post(":idOrSlug/images")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Upload or replace a product primary or gallery image (Admin only)" })
  async uploadImage(
    @Param("idOrSlug") idOrSlug: string,
    @UploadedFile() file: UploadedImageFile,
    @Body() dto: UploadProductImageDto,
  ): Promise<ProductView> {
    return this.productsService.attachUploadedImage(idOrSlug, file, {
      role: dto.role,
      replacePublicId: dto.replacePublicId,
    });
  }

  @Delete(":idOrSlug/images")
  @ApiOperation({ summary: "Delete a product image belonging to this product (Admin only)" })
  async removeImage(
    @Param("idOrSlug") idOrSlug: string,
    @Query("publicId") publicId: string,
  ): Promise<ProductView> {
    return this.productsService.removeProductImage(idOrSlug, publicId ?? "");
  }

  @Delete(":idOrSlug")
  @ApiOperation({ summary: "Safely delete a product and clean up its add-ons (Admin only)" })
  async remove(
    @Param("idOrSlug") idOrSlug: string,
  ): Promise<{ message: string; deletedId: string }> {
    return this.productsService.delete(idOrSlug);
  }
}
