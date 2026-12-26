import { Module } from "@nestjs/common";
import { AddOnsModule } from "../addons/addons.module";
import { MediaModule } from "../media/media.module";
import { AdminProductsController, PublicProductsController } from "./products.controller";
import { ProductsService } from "./products.service";

@Module({
  imports: [AddOnsModule, MediaModule],
  controllers: [PublicProductsController, AdminProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
