import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CreateTodoSchema,
	TodoIdSchema,
	TodoSchema,
	UpdateTodoRequestSchema,
} from "./todos.schema.js"

export const todoContract = {
	/**
	 * List the caller's own todos
	 * GET /todos
	 */
	list: oc
		.route({
			method: "GET",
			path: "/todos",
			summary: "List your todos",
			description: "Retrieve the signed-in user's own todo items",
			tags: ["Todos"],
		})
		.output(z.array(TodoSchema)),

	/**
	 * Get a single todo by ID
	 * GET /todos/{id}
	 */
	get: oc
		.route({
			method: "GET",
			path: "/todos/{id}",
			summary: "Get todo by ID",
			description: "Retrieve one of your own todo items by its ID",
			tags: ["Todos"],
		})
		.input(TodoIdSchema)
		.output(TodoSchema),

	/**
	 * Create a new todo
	 * POST /todos
	 */
	create: oc
		.route({
			method: "POST",
			path: "/todos",
			summary: "Create todo",
			description: "Create a new todo item",
			tags: ["Todos"],
		})
		.input(CreateTodoSchema)
		.output(TodoSchema),

	/**
	 * Update an existing todo
	 * PUT /todos/{id}
	 */
	update: oc
		.route({
			method: "PUT",
			path: "/todos/{id}",
			summary: "Update todo",
			description: "Update one of your own todo items",
			tags: ["Todos"],
		})
		.input(UpdateTodoRequestSchema)
		.output(TodoSchema),

	/**
	 * Delete a todo by ID
	 * DELETE /todos/{id}
	 */
	delete: oc
		.route({
			method: "DELETE",
			path: "/todos/{id}",
			summary: "Delete todo",
			description: "Delete one of your own todo items by its ID",
			tags: ["Todos"],
		})
		.input(TodoIdSchema)
		.output(z.object({ success: z.boolean(), id: z.number() })),
}
