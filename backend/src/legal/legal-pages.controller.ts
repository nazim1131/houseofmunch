import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import {
  AuthenticatedUser,
  CurrentUser,
  Permissions,
  Roles,
} from "../auth/decorators/auth.decorators";
import { JwtAuthGuard, PermissionsGuard, RolesGuard } from "../auth/guards/auth.guards";
import { Permission } from "../common/enums/permission.enum";
import { Role } from "../common/enums/role.enum";
import { UpdateLegalBusinessDetailsDto, UpdateLegalPageDto } from "./dto/legal-page.dto";
import {
  type AdminLegalPageDetailView,
  type AdminLegalPagesOverviewView,
  type LegalBusinessDetailsView,
  LegalPagesService,
  type PublicLegalPageView,
  type StoreSettingsContactSuggestion,
} from "./legal-pages.service";

@ApiTags("Public Legal Pages")
@Controller("legal-pages")
export class PublicLegalPagesController {
  constructor(private readonly legalPagesService: LegalPagesService) {}

  @Get(":slug")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Get a published customer-facing legal page by slug" })
  @ApiResponse({ status: 200, description: "Published legal page content" })
  @ApiResponse({ status: 404, description: "Legal page is unpublished or does not exist" })
  getPublicPage(@Param("slug") slug: string): Promise<PublicLegalPageView> {
    return this.legalPagesService.getPublicPage(slug);
  }
}

@ApiTags("Admin Legal Pages")
@ApiBearerAuth("access-token")
@Controller("admin/legal-pages")
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(Role.ADMIN)
@Permissions(Permission.ADMIN_SETTINGS_MANAGE)
export class AdminLegalPagesController {
  constructor(private readonly legalPagesService: LegalPagesService) {}

  @Get()
  @ApiOperation({
    summary: "List all managed legal pages, business details, and audit logs (Admin)",
  })
  @ApiResponse({ status: 200, description: "Legal pages overview" })
  listAdminPages(): Promise<AdminLegalPagesOverviewView> {
    return this.legalPagesService.listAdminPages();
  }

  @Get("business-details")
  @ApiOperation({ summary: "Get reusable legal business details (Admin)" })
  @ApiResponse({ status: 200, description: "Reusable legal business details" })
  getBusinessDetails(): Promise<{
    businessDetails: LegalBusinessDetailsView;
    storeSettingsSuggestion: StoreSettingsContactSuggestion | null;
  }> {
    return this.legalPagesService.getBusinessDetails();
  }

  @Put("business-details")
  @ApiOperation({ summary: "Update reusable legal business details (Admin)" })
  @ApiResponse({ status: 200, description: "Updated reusable legal business details" })
  updateBusinessDetails(
    @Body() dto: UpdateLegalBusinessDetailsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<{
    businessDetails: LegalBusinessDetailsView;
    storeSettingsSuggestion: StoreSettingsContactSuggestion | null;
  }> {
    return this.legalPagesService.updateBusinessDetails(dto, actor);
  }

  @Get(":slug")
  @ApiOperation({ summary: "Get full draft & published state for a legal page (Admin)" })
  @ApiResponse({ status: 200, description: "Legal page detail" })
  getAdminPage(@Param("slug") slug: string): Promise<AdminLegalPageDetailView> {
    return this.legalPagesService.getAdminPage(slug);
  }

  @Put(":slug")
  @ApiOperation({ summary: "Save legal page draft without modifying published content (Admin)" })
  @ApiResponse({ status: 200, description: "Saved legal page draft" })
  saveDraft(
    @Param("slug") slug: string,
    @Body() dto: UpdateLegalPageDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AdminLegalPageDetailView> {
    return this.legalPagesService.saveDraft(slug, dto, actor);
  }

  @Delete(":slug/sections/:sectionId")
  @ApiOperation({ summary: "Delete a section from the legal page draft (Admin)" })
  @ApiResponse({ status: 200, description: "Updated legal page draft after section deletion" })
  deleteSection(
    @Param("slug") slug: string,
    @Param("sectionId") sectionId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AdminLegalPageDetailView> {
    return this.legalPagesService.deleteSection(slug, sectionId, actor);
  }

  @Post(":slug/publish")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Publish the legal page draft after validating placeholders (Admin)" })
  @ApiResponse({ status: 200, description: "Published legal page" })
  @ApiResponse({ status: 400, description: "Unresolved placeholders or invalid content" })
  publishPage(
    @Param("slug") slug: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AdminLegalPageDetailView> {
    return this.legalPagesService.publishPage(slug, actor);
  }

  @Post(":slug/unpublish")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Unpublish a legal page so it is no longer publicly visible (Admin)" })
  @ApiResponse({ status: 200, description: "Unpublished legal page" })
  unpublishPage(
    @Param("slug") slug: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AdminLegalPageDetailView> {
    return this.legalPagesService.unpublishPage(slug, actor);
  }
}
