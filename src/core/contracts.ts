import type { ContractInterface, JSONRecord } from '@orkestrel/contract'
import {
	createContract,
	jsonShape,
	objectShape,
	recordShape,
	stringShape,
} from '@orkestrel/contract'

/**
 * Validates and parses a closed wire-boundary tool call with non-empty `id` and `name`
 * strings and JSON-valued `arguments`.
 *
 * @remarks
 * `toolCallContract` uses `recordShape(jsonShape())` to narrow `arguments` to JSON values
 * at wire boundaries (matching `@orkestrel/agent`), whereas {@link ToolCall} and
 * {@link isToolCall} use `isRecord` and admit arbitrary plain records in-process.
 *
 * @example
 * ```ts
 * import { toolCallContract } from '@orkestrel/tool'
 *
 * toolCallContract.is({ id: '1', name: 'search', arguments: { query: 'birds' } }) // true
 * toolCallContract.is({ id: '', name: 'search', arguments: {} }) // false
 * ```
 */
export const toolCallContract: ContractInterface<
	Readonly<{ id: string; name: string; arguments: JSONRecord }>
> = createContract(
	objectShape({
		id: stringShape({ min: 1 }),
		name: stringShape({ min: 1 }),
		arguments: recordShape(jsonShape()),
	}),
)
