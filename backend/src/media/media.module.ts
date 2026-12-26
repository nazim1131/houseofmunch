import { Module } from "@nestjs/common";
import { CloudinaryApiProvider } from "./cloudinary.provider";
import { CLOUDINARY_PROVIDER_TOKEN } from "./cloudinary-provider.interface";
import { AdminMediaController } from "./media.controller";

@Module({
  controllers: [AdminMediaController],
  providers: [
    CloudinaryApiProvider,
    {
      provide: CLOUDINARY_PROVIDER_TOKEN,
      useExisting: CloudinaryApiProvider,
    },
  ],
  exports: [CLOUDINARY_PROVIDER_TOKEN],
})
export class MediaModule {}
