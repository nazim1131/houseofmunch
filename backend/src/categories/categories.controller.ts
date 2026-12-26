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
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Roles } from "../auth/decorators/auth.decorators";
import { JwtAuthGuard, RolesGuard } from "../auth/guards/auth.guards";
import { Role } from "../common/enums/role.enum";
import { CategoriesService, CategoryView } from "./categories.service";
import {
  CreateCategoryDto,
  ListCategoriesQueryDto,
  UpdateCategoryDto,
  UpdateCategoryOrderDto,
  UpdateCategoryStatusDto,
} from "./dto/category.dto";

@ApiTags("Menu Categories (Public)")
@Controller("menu/categories")
export class PublicCategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: "List all active menu categories in display order" })
  async listActive(@Query() query: ListCategoriesQueryDto): Promise<CategoryView[]> {
    return this.categoriesService.listPublic(query);
  }

  @Get(":idOrSlug")
  @ApiOperation({ summary: "Get an active menu category by ID or slug" })
  @ApiResponse({ status: 404, description: "Category not found or inactive." })
  async getOne(@Param("idOrSlug") idOrSlug: string): Promise<CategoryView> {
    return this.categoriesService.getPublicByIdOrSlug(idOrSlug);
  }
}

@ApiTags("Admin Categories")
@ApiBearerAuth()
@Controller("admin/categories")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminCategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: "List all categories for Admin (including inactive)" })
  async listAll(@Query() query: ListCategoriesQueryDto): Promise<CategoryView[]> {
    return this.categoriesService.listAdmin(query);
  }

  @Get(":idOrSlug")
  @ApiOperation({ summary: "Get any category by ID or slug (Admin only)" })
  async getOne(@Param("idOrSlug") idOrSlug: string): Promise<CategoryView> {
    return this.categoriesService.getAdminByIdOrSlug(idOrSlug);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a new menu category (Admin only)" })
  async create(@Body() dto: CreateCategoryDto): Promise<CategoryView> {
    return this.categoriesService.create(dto);
  }

  @Patch(":idOrSlug")
  @ApiOperation({ summary: "Update a menu category (Admin only)" })
  async update(
    @Param("idOrSlug") idOrSlug: string,
    @Body() dto: UpdateCategoryDto,
  ): Promise<CategoryView> {
    return this.categoriesService.update(idOrSlug, dto);
  }

  @Patch(":idOrSlug/status")
  @ApiOperation({ summary: "Enable or disable a category (Admin only)" })
  async updateStatus(
    @Param("idOrSlug") idOrSlug: string,
    @Body() dto: UpdateCategoryStatusDto,
  ): Promise<CategoryView> {
    return this.categoriesService.setStatus(idOrSlug, dto.active);
  }

  @Patch(":idOrSlug/order")
  @ApiOperation({ summary: "Set category display order (Admin only)" })
  async updateOrder(
    @Param("idOrSlug") idOrSlug: string,
    @Body() dto: UpdateCategoryOrderDto,
  ): Promise<CategoryView> {
    return this.categoriesService.setOrder(idOrSlug, dto.displayOrder);
  }

  @Delete(":idOrSlug")
  @ApiOperation({ summary: "Safely delete a category with no linked products (Admin only)" })
  @ApiResponse({ status: 409, description: "Category still has linked products." })
  async remove(
    @Param("idOrSlug") idOrSlug: string,
  ): Promise<{ message: string; deletedId: string }> {
    return this.categoriesService.delete(idOrSlug);
  }
}
