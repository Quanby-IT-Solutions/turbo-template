import { IncomingMessage } from "http"

export function seededWarning(req: IncomingMessage): string {
	return req.url ?? ""
}
