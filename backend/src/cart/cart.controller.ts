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
  Put,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { AuthenticatedUser, CurrentUser, Roles } from "../auth/decorators/auth.decorators";
import { JwtAuthGuard, RolesGuard } from "../auth/guards/auth.guards";
import { Role } from "../common/enums/role.enum";
import { CartService, CartView } from "./cart.service";
import { AddCartItemDto, UpdateCartItemAddOnsDto, UpdateCartItemQuantityDto } from "./dto/cart.dto";

@ApiTags("Customer Cart")
@ApiBearerAuth()
@Controller("cart")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CUSTOMER)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  @ApiOperation({ summary: "Get authenticated customer cart with server-recalculated totals" })
  async getCart(@CurrentUser() user: AuthenticatedUser): Promise<CartView> {
    return this.cartService.getCart(user.id);
  }

  @Post("items")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Add an available item with validated add-ons to the customer cart" })
  @ApiResponse({ status: 400, description: "Invalid/unavailable product, add-on, or limits." })
  async addItem(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AddCartItemDto,
  ): Promise<CartView> {
    return this.cartService.addItem(user.id, dto);
  }

  @Patch("items/:lineId")
  @ApiOperation({ summary: "Update cart line quantity (0 removes the line)" })
  async updateQuantity(
    @CurrentUser() user: AuthenticatedUser,
    @Param("lineId") lineId: string,
    @Body() dto: UpdateCartItemQuantityDto,
  ): Promise<CartView> {
    return this.cartService.updateItemQuantity(user.id, lineId, dto.quantity);
  }

  @Put("items/:lineId/addons")
  @ApiOperation({ summary: "Update selected add-on options for a cart line" })
  async updateAddOns(
    @CurrentUser() user: AuthenticatedUser,
    @Param("lineId") lineId: string,
    @Body() dto: UpdateCartItemAddOnsDto,
  ): Promise<CartView> {
    return this.cartService.updateItemAddOns(user.id, lineId, dto.addOnIds);
  }

  @Delete("items/:lineId")
  @ApiOperation({ summary: "Remove an item line from the customer cart" })
  async removeItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param("lineId") lineId: string,
  ): Promise<CartView> {
    return this.cartService.removeItem(user.id, lineId);
  }

  @Delete()
  @ApiOperation({ summary: "Clear all items from the customer cart" })
  async clearCart(@CurrentUser() user: AuthenticatedUser): Promise<CartView> {
    return this.cartService.clearCart(user.id);
  }
}
