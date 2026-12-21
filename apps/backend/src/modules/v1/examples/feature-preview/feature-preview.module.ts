import { Module } from "@nestjs/common"

import { FeaturePreviewController } from "./feature-preview.controller"
import { FeaturePreviewService } from "./feature-preview.service"

@Module({
	controllers: [FeaturePreviewController],
	providers: [FeaturePreviewService],
})
export class FeaturePreviewModule {}
