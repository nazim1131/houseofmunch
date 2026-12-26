import { DynamicModule, Global, Module } from "@nestjs/common";
import { getModelToken, MongooseModule } from "@nestjs/mongoose";
import { User, UserSchema } from "./schemas/user.schema";
import { UsersService } from "./users.service";

@Global()
@Module({})
export class UsersModule {
  static forRoot(hasMongo = Boolean(process.env.MONGODB_URI?.trim())): DynamicModule {
    return {
      module: UsersModule,
      imports: hasMongo
        ? [MongooseModule.forFeature([{ name: User.name, schema: UserSchema }])]
        : [],
      providers: [
        ...(hasMongo ? [] : [{ provide: getModelToken(User.name), useValue: null }]),
        UsersService,
      ],
      exports: [UsersService],
    };
  }
}
