import { expect, type Page } from "@playwright/test"

export async function snapshot(page: Page) {
	return page.evaluate(async () => {
		const keys: string[] = []
		const chunks: string[] = []
		function read<T>(request: IDBRequest<T>) {
			return new Promise<T>((resolve, reject) => {
				request.onsuccess = () => resolve(request.result)
				request.onerror = () => reject(request.error)
			})
		}
		for (const { name } of await indexedDB.databases()) {
			if (!name) continue
			const db = await read<IDBDatabase>(indexedDB.open(name))
			try {
				for (const storeName of db.objectStoreNames) {
					const store = db.transaction(storeName).objectStore(storeName)
					const [ids, values] = await Promise.all([read(store.getAllKeys()), read(store.getAll())])
					keys.push(...ids.filter((id): id is string => typeof id === "string"))
					chunks.push(
						...values.map((value: unknown) =>
							typeof value === "string" ? value : JSON.stringify(value)
						)
					)
				}
			} finally {
				db.close()
			}
		}
		return { keys, contents: chunks.join("\n") }
	})
}

export async function persisted(page: Page, title = '"todos"') {
	await expect
		.poll(
			async () => {
				const { contents } = await snapshot(page)
				return contents.includes(title) && !contents.includes("optimistic-")
			},
			{ timeout: 20000 }
		)
		.toBe(true)
	const { keys } = await snapshot(page)
	expect(keys).not.toContain("REACT_QUERY_OFFLINE_CACHE")
	const scoped = keys.filter(key => key.startsWith("turbo-template-query-cache"))
	expect(scoped.length).toBeGreaterThan(0)
	for (const key of scoped) expect(key).toMatch(/^turbo-template-query-cache:.+/)
	return scoped
}
