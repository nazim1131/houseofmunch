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
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Roles } from "../auth/decorators/auth.decorators";
import { JwtAuthGuard, RolesGuard } from "../auth/guards/auth.guards";
import { Role } from "../common/enums/role.enum";
import { UpdateProductAvailabilityDto } from "../products/dto/product.dto";
import { AddOnGroupView, AddOnOptionView, AddOnsService, FlatAddOnView } from "./addons.service";
import {
  CreateAddOnGroupDto,
  CreateAddOnOptionDto,
  UpdateAddOnGroupDto,
  UpdateAddOnOptionDto,
} from "./dto/addon.dto";

@ApiTags("Menu Add-ons (Public)")
@Controller("menu/products/:productIdOrSlug/addons")
export class PublicAddOnsController {
  constructor(private readonly addOnsService: AddOnsService) {}

  @Get()
  @ApiOperation({ summary: "Get available add-on groups and options for an active product" })
  @ApiResponse({ status: 404, description: "Product not found or unavailable." })
  async getPublicAddOns(@Param("productIdOrSlug") productIdOrSlug: string): Promise<{
    productId: string;
    productSlug: string;
    groups: AddOnGroupView[];
    addOns: FlatAddOnView[];
  }> {
    return this.addOnsService.listPublicForProduct(productIdOrSlug);
  }
}

@ApiTags("Admin Add-ons")
@ApiBearerAuth()
@Controller("admin")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminAddOnsController {
  constructor(private readonly addOnsService: AddOnsService) {}

  @Get("products/:productIdOrSlug/addons")
  @ApiOperation({ summary: "List all add-on groups & options for a product (Admin only)" })
  async listProductAddOns(@Param("productIdOrSlug") productIdOrSlug: string) {
    return this.addOnsService.listAdminForProduct(productIdOrSlug);
  }

  @Post("products/:productIdOrSlug/addons/groups")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create an add-on group for a product (Admin only)" })
  async createGroup(
    @Param("productIdOrSlug") productIdOrSlug: string,
    @Body() dto: CreateAddOnGroupDto,
  ): Promise<AddOnGroupView> {
    return this.addOnsService.createGroup(productIdOrSlug, dto);
  }

  @Patch("addons/groups/:groupId")
  @ApiOperation({ summary: "Update an add-on group (Admin only)" })
  async updateGroup(
    @Param("groupId") groupId: string,
    @Body() dto: UpdateAddOnGroupDto,
  ): Promise<AddOnGroupView> {
    return this.addOnsService.updateGroup(groupId, dto);
  }

  @Delete("addons/groups/:groupId")
  @ApiOperation({ summary: "Delete an add-on group and its child options (Admin only)" })
  async deleteGroup(
    @Param("groupId") groupId: string,
  ): Promise<{ message: string; deletedId: string }> {
    return this.addOnsService.deleteGroup(groupId);
  }

  @Post("addons/groups/:groupId/options")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create an add-on option in a group (Admin only)" })
  async createOption(
    @Param("groupId") groupId: string,
    @Body() dto: CreateAddOnOptionDto,
  ): Promise<AddOnOptionView> {
    return this.addOnsService.createOption(groupId, dto);
  }

  @Patch("addons/options/:optionId")
  @ApiOperation({ summary: "Update an add-on option (Admin only)" })
  async updateOption(
    @Param("optionId") optionId: string,
    @Body() dto: UpdateAddOnOptionDto,
  ): Promise<AddOnOptionView> {
    return this.addOnsService.updateOption(optionId, dto);
  }

  @Patch("addons/options/:optionId/availability")
  @ApiOperation({ summary: "Toggle availability of an add-on option (Admin only)" })
  async toggleOptionAvailability(
    @Param("optionId") optionId: string,
    @Body() dto: UpdateProductAvailabilityDto,
  ): Promise<AddOnOptionView> {
    return this.addOnsService.updateOption(optionId, { available: dto.available });
  }

  @Delete("addons/options/:optionId")
  @ApiOperation({ summary: "Delete an add-on option (Admin only)" })
  async deleteOption(
    @Param("optionId") optionId: string,
  ): Promise<{ message: string; deletedId: string }> {
    return this.addOnsService.deleteOption(optionId);
  }
}
