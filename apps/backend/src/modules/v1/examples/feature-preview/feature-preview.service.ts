import { Injectable } from "@nestjs/common"

/** The PostHog flag that gates this example. */
export const FEATURE_PREVIEW_FLAG = "template-preview" as const

@Injectable()
export class FeaturePreviewService {
	/**
	 * The flag-gated payload. Reaching this method means `FeatureFlagGuard`
	 * already let the request through, so the flag is on for this user.
	 */
	preview(): { enabled: true; flag: typeof FEATURE_PREVIEW_FLAG } {
		return { enabled: true, flag: FEATURE_PREVIEW_FLAG }
	}
}
