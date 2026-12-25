import { Controller, UseInterceptors } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import { Authenticated } from "@/shared/decorators/authenticated.decorator"
import { StrictThrottle } from "@/shared/decorators/strict-throttle.decorator"
import { IdempotencyInterceptor } from "@/shared/interceptors/idempotency.interceptor"

import { TodosService } from "./todos.service"

/**
 * Personal todos. Any signed-in user may call every route, and the service
 * limits each one to the caller's own rows, so no permission is involved.
 * For routes that only some users may call, see `RbacController`.
 */
@Controller()
export class TodosController {
	constructor(private readonly todosService: TodosService) {}

	@Authenticated()
	@Implement(v1.example.todo.list)
	async listTodos(
		@Session()
		session: UserSession
	) {
		return implement(v1.example.todo.list).handler(async () => {
			return this.todosService.findAll({ authorId: session.user.id })
		})
	}

	@Authenticated()
	@Implement(v1.example.todo.get)
	async getTodo(
		@Session()
		session: UserSession
	) {
		return implement(v1.example.todo.get).handler(async ({ input }) => {
			return this.todosService.findOne({ id: input.id, authorId: session.user.id })
		})
	}

	@StrictThrottle()
	@Authenticated()
	@UseInterceptors(IdempotencyInterceptor)
	@Implement(v1.example.todo.create)
	async createTodo(
		@Session()
		session: UserSession
	) {
		return implement(v1.example.todo.create).handler(async ({ input }) => {
			return this.todosService.create({ payload: input, authorId: session.user.id })
		})
	}

	@StrictThrottle()
	@Authenticated()
	@UseInterceptors(IdempotencyInterceptor)
	@Implement(v1.example.todo.update)
	async updateTodo(
		@Session()
		session: UserSession
	) {
		return implement(v1.example.todo.update).handler(async ({ input }) => {
			return this.todosService.update({ payload: input, authorId: session.user.id })
		})
	}

	@StrictThrottle()
	@Authenticated()
	@UseInterceptors(IdempotencyInterceptor)
	@Implement(v1.example.todo.delete)
	async removeTodo(
		@Session()
		session: UserSession
	) {
		return implement(v1.example.todo.delete).handler(async ({ input }) => {
			return this.todosService.delete({ id: input.id, authorId: session.user.id })
		})
	}
}
