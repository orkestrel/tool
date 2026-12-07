import type { Guard } from '@orkestrel/contract'
import type { ToolCall } from './types.js'
import { isNonEmptyString, isRecord, recordOf } from '@orkestrel/contract'

/**
 * Determines whether an unknown value is a closed {@link ToolCall}, staying total for
 * malformed and unexpected input.
 *
 * @remarks
 * Accepts only a plain record carrying `id`, `name`, and `arguments` with no extra string
 * keys, where `id` and `name` are non-empty strings and `arguments` is a plain record.
 *
 * @param value - The value to test
 * @returns True if the value has the closed tool-call shape; false otherwise
 *
 * @example
 * ```ts
 * import { isToolCall } from '@orkestrel/tool'
 *
 * isToolCall({ id: '1', name: 'search', arguments: { query: 'birds' } }) // true
 * isToolCall({ id: '1', name: 'search', arguments: [] }) // false
 * ```
 */
export const isToolCall: Guard<ToolCall> = recordOf({
	id: isNonEmptyString,
	name: isNonEmptyString,
	arguments: isRecord,
})
