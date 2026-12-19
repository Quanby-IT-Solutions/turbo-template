import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from "@nestjs/common"
import * as Sentry from "@sentry/nestjs"
import type { Response } from "express"
import { Logger } from "nestjs-pino"
import { ZodSerializationException } from "nestjs-zod"
import { ZodError } from "zod"

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
	// Injected by Nest DI (registered as APP_FILTER, never `new`-ed).
	constructor(private readonly logger: Logger) {}

	catch(exception: HttpException, host: ArgumentsHost) {
		const ctx = host.switchToHttp()
		const request = ctx.getRequest<{ id?: unknown } | undefined>()
		const response = ctx.getResponse<Response>()
		const status = exception.getStatus()
		const exceptionResponse = exception.getResponse()

		// Capture 5xx only. 4xx (RBAC denials, throttler 429s, validation errors)
		// are expected outcomes of a working system, not incidents — reporting them
		// buries the real failures. This filter is the only place that sees
		// deliberate 5xx `HttpException`s, so it captures them directly rather than
		// relying on SentryExceptionFilter, which — per Nest's `@Catch(HttpException)`
		// precedence — only ever sees non-HttpException failures. That split is what
		// keeps a single error from being reported twice.
		if (status >= 500) {
			Sentry.captureException(exception)
		}

		// pino-http is the authoritative request/response logger, so we only emit
		// EXTRA server-side diagnostics here (not a line per HttpException).
		const requestId = loggedRequestId(request)

		// Zod serialization failures carry structured detail (the Zod issue tree)
		// that the standard pino-http log line does NOT capture, so we emit that
		// extra diagnostic here. Ordinary HttpExceptions (including 5xx) are
		// already logged authoritatively by pino-http, so we do NOT emit a second
		// generic error line for them.
		if (exception instanceof ZodSerializationException) {
			const zodError = exception.getZodError()
			if (zodError instanceof ZodError) {
				this.logger.error({ requestId, err: zodError }, "ZodSerializationException")
			}
		}

		// Extract error details
		let message: string | string[]
		let details: Record<string, unknown> | undefined

		if (typeof exceptionResponse === "string") {
			message = exceptionResponse
		} else if (typeof exceptionResponse === "object" && exceptionResponse !== null) {
			const responseObj = exceptionResponse as Record<string, unknown>
			message = (responseObj.message as string | string[]) || exception.message

			// Only include details if there's meaningful extra info beyond message/statusCode/error
			const extraDetails = Object.fromEntries(
				Object.entries(responseObj).filter(
					([key]) => !["message", "statusCode", "error"].includes(key)
				)
			)
			if (Object.keys(extraDetails).length > 0) {
				details = extraDetails
			}
		} else {
			message = exception.message
		}

		// Consistent error response format
		const errorObject: Record<string, unknown> = {
			code: exception.constructor.name,
			message,
		}

		if (details) {
			errorObject.details = details
		}

		const errorResponse = {
			success: false,
			error: errorObject,
			timestamp: new Date().toISOString(),
		}

		// Any Retry-After header the throttler guard set on `response` before
		// throwing is already present; response.json() below preserves existing
		// headers, so the 429 Retry-After passes through unchanged.
		response.status(status).json(errorResponse)
	}
}

/**
 * The request id the logger assigned.
 *
 * `genReqId` stores that id on `request.id` and echoes it as `X-Request-Id`.
 * The inbound header is not a fallback: when the client sent none, the field
 * would be undefined, and a value the policy rejects must not be written into
 * the log. No id means this path had no pino-http, so the field is null.
 */
function loggedRequestId(request: { id?: unknown } | null | undefined): string | null {
	const id = request?.id
	if (id === undefined || id === null) {
		return null
	}
	return String(id)
}
