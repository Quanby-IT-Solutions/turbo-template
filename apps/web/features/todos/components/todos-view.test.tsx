import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { TodosView } from "./todos-view"

vi.mock("@/features/todos/api/todos.hooks", () => ({
	useTodosQuery: () => ({
		data: [],
		isError: false,
		error: null,
		fetchStatus: "idle",
		status: "success",
	}),
	useCreateTodoMutation: () => ({
		mutate: vi.fn(),
		isPending: false,
		isPaused: false,
		isError: false,
		error: null,
	}),
	useTodoReplayErrors: () => ({ hasErrors: false, message: "" }),
}))

vi.mock("@/services/tanstack-query/use-query-loading", () => ({
	useIsQueryLoading: () => () => false,
}))

vi.mock("@/core/hooks/use-rate-limit-toast", () => ({
	useRateLimitToast: () => ({ isActive: false, secondsLeft: 0 }),
}))

describe("TodosView", () => {
	it("lets any signed-in user add a todo", () => {
		render(<TodosView />)

		// By name, so the field has a stable label and not just a placeholder.
		expect(screen.getByRole("textbox", { name: "New todo title" })).toBeEnabled()
		expect(screen.getByRole("button", { name: "Add" })).toBeEnabled()
		expect(screen.getByText("Add your first todo above.")).toBeInTheDocument()
	})

	it("does not mention permissions, because none are involved", () => {
		render(<TodosView />)

		expect(screen.queryByText(/posts:/)).not.toBeInTheDocument()
		expect(screen.queryByPlaceholderText(/You lack/)).not.toBeInTheDocument()
	})
})
