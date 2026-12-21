import { FEATURE_PREVIEW_FLAG, FeaturePreviewService } from "./feature-preview.service"

describe("FeaturePreviewService", () => {
	it("returns the flag-gated payload the contract declares", () => {
		expect(new FeaturePreviewService().preview()).toEqual({
			enabled: true,
			flag: "template-preview",
		})
		expect(FEATURE_PREVIEW_FLAG).toBe("template-preview")
	})
})
