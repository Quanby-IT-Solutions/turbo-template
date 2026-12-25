import { TodosService } from "./todos.service"

jest.mock("@repo/db/schema", () => ({
	todos: {
		id: "todos.id",
		authorId: "todos.authorId",
		completed: "todos.completed",
		updatedAt: "todos.updatedAt",
	},
}))

// @orpc/server is ESM-only; unit Jest loads CommonJS. The service only needs
// ORPCError, which carries the HTTP-mapped code the tests assert on.
jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options?: { message?: string }
		) {
			super(options?.message)
		}
	},
}))

// Filters become plain data, so each test can assert the exact `where`.
jest.mock("drizzle-orm", () => ({
	and: (...terms: unknown[]) => ({ and: terms }),
	eq: (column: unknown, value: unknown) => ({ eq: [column, value] }),
	desc: (column: unknown) => ({ desc: column }),
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn(), update: jest.fn(), delete: jest.fn() },
}))
const { db } = jest.requireMock<{
	db: { select: jest.Mock; insert: jest.Mock; update: jest.Mock; delete: jest.Mock }
}>("@/common/database/database.client")

const AUTHOR = "user-a"
const row = { id: 7, title: "t", completed: false, authorId: AUTHOR }

/** The canonical ownership filter: id AND authorId. */
const ownedBy = (id: number, authorId: string) => ({
	and: [{ eq: ["todos.id", id] }, { eq: ["todos.authorId", authorId] }],
})

beforeEach(() => jest.clearAllMocks())

describe("TodosService", () => {
	const service = new TodosService()

	it("create stamps the caller as author and defaults completed to false", async () => {
		const values = jest.fn(() => ({ returning: () => Promise.resolve([row]) }))
		db.insert.mockReturnValueOnce({ values })
		await expect(service.create({ payload: { title: "t" }, authorId: AUTHOR })).resolves.toEqual(
			row
		)
		expect(values).toHaveBeenCalledWith({ title: "t", completed: false, authorId: AUTHOR })
	})

	it("update is scoped to the caller's own row", async () => {
		const where = jest.fn(() => ({ returning: () => Promise.resolve([row]) }))
		const set = jest.fn(() => ({ where }))
		db.update.mockReturnValueOnce({ set })
		await service.update({ payload: { id: 7, title: "t2" }, authorId: AUTHOR })
		expect(where).toHaveBeenCalledWith(ownedBy(7, AUTHOR))
		expect(set).toHaveBeenCalledWith({
			title: "t2",
			completed: false,
			updatedAt: expect.any(Date) as unknown,
		})
	})

	it("update answers 404 when the row is missing or someone else's", async () => {
		db.update.mockReturnValueOnce({
			set: () => ({ where: () => ({ returning: () => Promise.resolve([]) }) }),
		})
		await expect(
			service.update({ payload: { id: 7, title: "t2", completed: true }, authorId: "user-b" })
		).rejects.toMatchObject({ code: "NOT_FOUND" })
	})

	it("delete is scoped to the caller's own row", async () => {
		const where = jest.fn(() => ({ returning: () => Promise.resolve([row]) }))
		db.delete.mockReturnValueOnce({ where })
		await expect(service.delete({ id: 7, authorId: AUTHOR })).resolves.toEqual({
			success: true,
			id: 7,
		})
		expect(where).toHaveBeenCalledWith(ownedBy(7, AUTHOR))
	})

	it("delete answers 404 when the row is missing or someone else's", async () => {
		db.delete.mockReturnValueOnce({ where: () => ({ returning: () => Promise.resolve([]) }) })
		await expect(service.delete({ id: 7, authorId: "user-b" })).rejects.toMatchObject({
			code: "NOT_FOUND",
		})
	})

	it("findAll is scoped to the caller's own rows", async () => {
		const where = jest.fn(() => ({ orderBy: () => Promise.resolve([row]) }))
		db.select.mockReturnValueOnce({ from: () => ({ where }) })
		await expect(service.findAll({ authorId: AUTHOR })).resolves.toEqual([row])
		expect(where).toHaveBeenCalledWith({ eq: ["todos.authorId", AUTHOR] })
	})

	it("findOne is scoped to the caller's own row", async () => {
		const where = jest.fn(() => Promise.resolve([row]))
		db.select.mockReturnValueOnce({ from: () => ({ where }) })
		await expect(service.findOne({ id: 7, authorId: AUTHOR })).resolves.toEqual(row)
		expect(where).toHaveBeenCalledWith(ownedBy(7, AUTHOR))
	})

	it("findOne answers 404 when the row is missing or someone else's", async () => {
		db.select.mockReturnValueOnce({ from: () => ({ where: () => Promise.resolve([]) }) })
		await expect(service.findOne({ id: 99, authorId: "user-b" })).rejects.toMatchObject({
			code: "NOT_FOUND",
		})
	})
})
