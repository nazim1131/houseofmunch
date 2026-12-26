import { DynamicModule, Global, Module } from "@nestjs/common";
import { getModelToken, MongooseModule } from "@nestjs/mongoose";
import { AddOnGroup, AddOnGroupSchema } from "../addons/schemas/addon-group.schema";
import { AddOnOption, AddOnOptionSchema } from "../addons/schemas/addon-option.schema";
import { Category, CategorySchema } from "../categories/schemas/category.schema";
import { Product, ProductSchema } from "../products/schemas/product.schema";

@Global()
@Module({})
export class MenuSchemasModule {
  static forRoot(hasMongo = Boolean(process.env.MONGODB_URI?.trim())): DynamicModule {
    return {
      module: MenuSchemasModule,
      imports: hasMongo
        ? [
            MongooseModule.forFeature([
              { name: Category.name, schema: CategorySchema },
              { name: Product.name, schema: ProductSchema },
              { name: AddOnGroup.name, schema: AddOnGroupSchema },
              { name: AddOnOption.name, schema: AddOnOptionSchema },
            ]),
          ]
        : [],
      providers: hasMongo
        ? []
        : [
            { provide: getModelToken(Category.name), useValue: null },
            { provide: getModelToken(Product.name), useValue: null },
            { provide: getModelToken(AddOnGroup.name), useValue: null },
            { provide: getModelToken(AddOnOption.name), useValue: null },
          ],
      exports: hasMongo
        ? [MongooseModule]
        : [
            getModelToken(Category.name),
            getModelToken(Product.name),
            getModelToken(AddOnGroup.name),
            getModelToken(AddOnOption.name),
          ],
    };
  }
}
