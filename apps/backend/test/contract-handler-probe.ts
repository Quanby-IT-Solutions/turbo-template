import type { CallHandler, ExecutionContext, NestInterceptor } from "@nestjs/common"
import { INTERCEPTORS_METADATA } from "@nestjs/common/constants"
import { map } from "rxjs"

type Handler = (this: unknown, ...args: unknown[]) => unknown

export function createContractHandlerProbe() {
	let count = 0
	let allowHandler = false

	function observe(procedure: unknown): unknown {
		if (typeof procedure !== "object" || !procedure || !("~orpc" in procedure)) {
			throw new Error("Contract handler did not return an oRPC procedure")
		}
		const definition = procedure["~orpc"]
		if (
			typeof definition !== "object" ||
			!definition ||
			!("handler" in definition) ||
			typeof definition.handler !== "function"
		) {
			throw new Error("Contract procedure does not have a callback to observe")
		}
		const handler = definition.handler as Handler
		definition.handler = function (this: unknown, ...args: unknown[]) {
			count++
			if (!allowHandler) throw new Error("Unexpected contract handler entry")
			return handler.apply(this, args)
		}
		return procedure
	}

	const observer: NestInterceptor = {
		intercept(_context: ExecutionContext, next: CallHandler<unknown>) {
			return next.handle().pipe(map(observe))
		},
	}

	return {
		begin(allow: boolean) {
			count = 0
			allowHandler = allow
		},
		entries: () => count,
		observe,
		attach(handlers: readonly object[]) {
			const restore = [...new Set(handlers)].map(handler => {
				const own: unknown = Reflect.getOwnMetadata(INTERCEPTORS_METADATA, handler)
				const inherited: unknown = Reflect.getMetadata(INTERCEPTORS_METADATA, handler)
				if (!Array.isArray(inherited))
					throw new Error("Nest contract handler has no interceptor chain")
				Reflect.defineMetadata(
					INTERCEPTORS_METADATA,
					[...(inherited as unknown[]), observer],
					handler
				)
				return () => {
					if (own === undefined) Reflect.deleteMetadata(INTERCEPTORS_METADATA, handler)
					else Reflect.defineMetadata(INTERCEPTORS_METADATA, own, handler)
				}
			})
			return () => restore.forEach(fn => fn())
		},
	}
}
