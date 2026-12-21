import { GUARDS_METADATA } from "@nestjs/common/constants"
import { Test } from "@nestjs/testing"

import { AUTHENTICATED_KEY } from "@/shared/decorators/authenticated.decorator"
import { FEATURE_FLAG_KEY } from "@/shared/decorators/feature-flag.decorator"
import { FeatureFlagGuard } from "@/shared/guards/feature-flag.guard"

import { FeaturePreviewController } from "./feature-preview.controller"
import { FeaturePreviewService } from "./feature-preview.service"

jest.mock("@orpc/nest", () => ({
	Implement: () => () => undefined,
}))

jest.mock("@orpc/server", () => ({
	implement: jest.fn(() => ({
		handler: jest.fn((fn: unknown) => fn),
	})),
}))

jest.mock("@/config/api-versions.config", () => ({
	v1: { example: { featurePreview: { get: {} } } },
}))

jest.mock("@/shared/guards/feature-flag.guard", () => ({
	FeatureFlagGuard: class FeatureFlagGuard {},
}))

describe("FeaturePreviewController (v1)", () => {
	const handler = FeaturePreviewController.prototype.getFeaturePreview

	it("is signed-in only and gated on the template-preview flag", () => {
		expect(Reflect.getMetadata(AUTHENTICATED_KEY, handler)).toBe(true)
		expect(Reflect.getMetadata(FEATURE_FLAG_KEY, handler)).toBe("template-preview")
		const guards: unknown = Reflect.getMetadata(GUARDS_METADATA, handler)
		expect(guards).toEqual([FeatureFlagGuard])
	})

	it("answers with the service's payload", async () => {
		const app = await Test.createTestingModule({
			controllers: [FeaturePreviewController],
			providers: [FeaturePreviewService],
		}).compile()
		const controller = app.get(FeaturePreviewController)
		const answer = controller.getFeaturePreview() as unknown as () => unknown
		expect(answer()).toEqual({ enabled: true, flag: "template-preview" })
	})
})
