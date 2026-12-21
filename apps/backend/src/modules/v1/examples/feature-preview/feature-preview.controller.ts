import { Controller } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"
import { Authenticated } from "@/shared/decorators/authenticated.decorator"
import { FeatureFlag } from "@/shared/decorators/feature-flag.decorator"

import { FEATURE_PREVIEW_FLAG, FeaturePreviewService } from "./feature-preview.service"

/**
 * The worked example of `@FeatureFlag()`.
 *
 * Signed-in only (`@Authenticated()`), because the flag is evaluated for the
 * session's user id. Flip `template-preview` in PostHog and this route goes
 * from 404 to 200 for the users the flag is rolled out to.
 */
@Controller()
export class FeaturePreviewController {
	constructor(private readonly featurePreviewService: FeaturePreviewService) {}

	@Authenticated()
	@FeatureFlag(FEATURE_PREVIEW_FLAG)
	@Implement(v1.example.featurePreview.get)
	getFeaturePreview() {
		return implement(v1.example.featurePreview.get).handler(() =>
			this.featurePreviewService.preview()
		)
	}
}
