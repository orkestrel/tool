import type {
	Matrix,
	MatrixCase,
	MatrixRow,
	MatrixSubject,
	MatrixValue,
	StateScenario,
} from '@orkestrel/test'
import type { ToolInterface, ToolManagerInterface, ToolResult } from '@src/core'
import { numberShape, objectShape } from '@orkestrel/contract'
import { createRecorder, filterMatrixDistinct, resolveRoot, waitForAbort } from '@orkestrel/test'
import { readMatrix } from '@orkestrel/test/server'
import { Tool, ToolManager } from '@src/core'
import { createToolCall, createUnreadableSchema } from './setup.js'

/** Names the observable lifecycle states of a `ToolManager`. */
export type ToolLifecycleState = 'active' | 'destroyed'

/** Names the public `ToolManager` operations modeled in `tool.md`. */
export type ToolEvent = 'add' | 'remove' | 'clear' | 'destroy' | 'execute'

/** Names whether a target tool name is stored in the registry. */
export type ToolPresence = 'absent' | 'present'

/** Names whether an execution call envelope passes `isToolCall`. */
export type ToolCallValidity = 'valid' | 'malformed'

/** Names the execution signal state prior to handler entry. */
export type ToolSignalState = 'live' | 'aborted' | 'timedOut'

/** Names the `Tool` parameter validation outcome. */
export type ToolValidationState = 'accepted' | 'schema' | 'arguments'

/** Names the tool handler execution outcome. */
export type ToolHandlerOutcome = 'succeeds' | 'throws'

/** Represents one strongly typed subject evaluated against `tests/fixtures/matrices/tool.md`. */
export interface ToolMatrixSubject {
	readonly from: ToolLifecycleState
	readonly event: ToolEvent
	readonly registered: ToolPresence
	readonly call: ToolCallValidity
	readonly signal: ToolSignalState
	readonly validation: ToolValidationState
	readonly handler: ToolHandlerOutcome
}

/** Holds the live `ToolManager` and event recorders driven by a `StateScenario`. */
export interface ToolScenarioContext {
	readonly manager: ToolManagerInterface
	readonly events: readonly string[]
	readonly eventsLog: string[]
	readonly tool: ToolInterface
	readonly replacement: ToolInterface
	readonly broken: ToolInterface
	readonly throwing: ToolInterface
}

/** Resolves the workspace root URL from this root setup module. */
export const WORKSPACE_ROOT: URL = resolveRoot(import.meta)

/** Resolves the matrix fixture directory URL anchored to the workspace root. */
export const MATRIX_DIRECTORY: URL = new URL('tests/fixtures/matrices/', WORKSPACE_ROOT)

/** Lists the complete declared `ToolManager` lifecycle states. */
export const TOOL_STATES: readonly ToolLifecycleState[] = Object.freeze(['active', 'destroyed'])

/** Lists the complete declared `ToolManager` events. */
export const TOOL_EVENTS: readonly ToolEvent[] = Object.freeze([
	'add',
	'remove',
	'clear',
	'destroy',
	'execute',
])

/** Lists the declared registry-presence guard values. */
export const TOOL_PRESENCE: readonly ToolPresence[] = Object.freeze(['absent', 'present'])

/** Lists the declared call-validity guard values. */
export const TOOL_CALLS: readonly ToolCallValidity[] = Object.freeze(['valid', 'malformed'])

/** Lists the declared execution-signal guard values. */
export const TOOL_SIGNALS: readonly ToolSignalState[] = Object.freeze([
	'live',
	'aborted',
	'timedOut',
])

/** Lists the declared validation guard values. */
export const TOOL_VALIDATIONS: readonly ToolValidationState[] = Object.freeze([
	'accepted',
	'schema',
	'arguments',
])

/** Lists the declared handler-outcome guard values. */
export const TOOL_HANDLERS: readonly ToolHandlerOutcome[] = Object.freeze(['succeeds', 'throws'])

/** Lists all guard combinations passed to `scanMatrixTransitions`. */
export const TOOL_GUARDS: readonly MatrixSubject[] = Object.freeze(
	buildMatrixSubjects({
		registered: TOOL_PRESENCE,
		call: TOOL_CALLS,
		signal: TOOL_SIGNALS,
		validation: TOOL_VALIDATIONS,
		handler: TOOL_HANDLERS,
	}),
)

/** Lists all 720 typed subject combinations evaluated against `tool.md`. */
export const TOOL_SUBJECTS: readonly ToolMatrixSubject[] = Object.freeze(
	TOOL_STATES.flatMap((from) =>
		TOOL_EVENTS.flatMap((event) =>
			TOOL_PRESENCE.flatMap((registered) =>
				TOOL_CALLS.flatMap((call) =>
					TOOL_SIGNALS.flatMap((signal) =>
						TOOL_VALIDATIONS.flatMap((validation) =>
							TOOL_HANDLERS.map((handler) => ({
								from,
								event,
								registered,
								call,
								signal,
								validation,
								handler,
							})),
						),
					),
				),
			),
		),
	),
)

/** Lists concept words in `why` prose and the condition columns that ground each concept. */
export const TOOL_SPOKEN: ReadonlyArray<readonly [pattern: RegExp, fields: readonly string[]]> =
	Object.freeze([
		[/\bdestroyed\b/iu, ['from', 'event']],
		[/\bdestroy\b/iu, ['event']],
		[/\bmalformed\b/iu, ['call']],
		[/\babsent\b/iu, ['registered']],
		[/\bmissing\b/iu, ['registered']],
		[/\babort(?:ed)?\b/iu, ['signal']],
		[/\btimedOut\b/iu, ['signal']],
		[/\bschema\b/iu, ['validation']],
		[/\barguments\b/iu, ['validation']],
		[/\bthrows?\b/iu, ['handler']],
	])

/** Builds the Cartesian product of named scalar catalogs into flat `MatrixSubject` records. */
export function buildMatrixSubjects(
	axes: Readonly<Record<string, readonly MatrixValue[]>>,
): readonly MatrixSubject[] {
	return Object.entries(axes).reduce<readonly MatrixSubject[]>(
		(rows, [key, values]) =>
			rows.flatMap((row) => values.map((value) => ({ ...row, [key]: value }))),
		[{}],
	)
}

/** Reads and parses the tracked `tool` Markdown matrix fixture. */
export function readToolMatrix(): Matrix {
	return readMatrix(MATRIX_DIRECTORY, 'tool')
}

/** Converts a typed `ToolMatrixSubject` into a flat `MatrixSubject` record. */
export function toFlatToolSubject(subject: ToolMatrixSubject): MatrixSubject {
	return {
		from: subject.from,
		event: subject.event,
		registered: subject.registered,
		call: subject.call,
		signal: subject.signal,
		validation: subject.validation,
		handler: subject.handler,
	}
}

/** Throws the scripted handler failure for matrix execution cases. */
export function throwToolHandler(): never {
	throw new Error('handler failed')
}

/** Echoes `args.count` or `'ok'` for successful matrix execution cases. */
export function echoToolHandler(args: Readonly<Record<string, unknown>>): unknown {
	return args.count ?? 'ok'
}

/** Builds a real `Tool` matching the requested validation and handler modes. */
export function createSubjectTool(
	validation: ToolValidationState,
	handler: ToolHandlerOutcome,
): ToolInterface {
	const execute = handler === 'throws' ? throwToolHandler : echoToolHandler

	if (validation === 'schema') {
		return new Tool({
			name: 'echo',
			parameters: createUnreadableSchema(),
			execute,
		})
	}
	return new Tool({
		name: 'echo',
		contract: objectShape({ count: numberShape() }),
		execute,
	})
}

/** Creates an `AbortSignal` matching `ToolSignalState` (`live`, `aborted`, or `timedOut`). */
export async function createSubjectSignal(state: ToolSignalState): Promise<AbortSignal> {
	if (state === 'live') return new AbortController().signal
	if (state === 'aborted') {
		const controller = new AbortController()
		controller.abort('cancelled')
		return controller.signal
	}
	const signal = AbortSignal.timeout(0)
	await waitForAbort(signal)
	return signal
}

/** Derives the observed publication label from recorded `add`, `remove`, and `clear` counts. */
export function observeToolPublication(added: number, removed: number, cleared: number): string {
	if (cleared > 0) return 'clear'
	if (removed > 0 && added > 0) return 'replace'
	if (added > 0) return 'add'
	if (removed > 0) return 'remove'
	return 'none'
}

/** Derives the observed `errorCode` from a `ToolResult` failure message. */
export function observeToolErrorCode(result: ToolResult): string {
	if (result.success) return 'none'
	if (result.error.startsWith('malformed call:')) return 'malformed'
	if (result.error.startsWith('tool not found:')) return 'missing'
	if (
		result.error === 'cancelled' ||
		result.error.includes('timeout') ||
		result.error.includes('timed out') ||
		result.error === 'aborted'
	) {
		return 'aborted'
	}
	if (result.error.includes('cannot compile its parameters schema')) return 'schema'
	if (result.error === 'handler failed') return 'handler'
	return 'arguments'
}

/** Drives one real `ToolManager` and `Tool` instance for a `ToolMatrixSubject`. */
export async function driveToolCase(subject: ToolMatrixSubject): Promise<MatrixCase> {
	const addRecorder = createRecorder<readonly [ToolInterface]>()
	const removeRecorder = createRecorder<readonly [ToolInterface]>()
	const clearRecorder = createRecorder<readonly [readonly ToolInterface[]]>()
	const manager = new ToolManager()
	const seedTool = createSubjectTool(subject.validation, subject.handler)

	if (subject.from === 'destroyed') {
		manager.destroy()
	}
	if (subject.registered === 'present') {
		manager.add(seedTool)
	}

	manager.emitter.on('add', addRecorder.handler)
	manager.emitter.on('remove', removeRecorder.handler)
	manager.emitter.on('clear', clearRecorder.handler)

	if (subject.event === 'add') {
		const nextTool = createSubjectTool(subject.validation, subject.handler)
		manager.add(nextTool)
		return {
			label: JSON.stringify(subject),
			subject: toFlatToolSubject(subject),
			observed: {
				to: manager.emitter.destroyed ? 'destroyed' : 'active',
				publication: observeToolPublication(
					addRecorder.count,
					removeRecorder.count,
					clearRecorder.count,
				),
				registry: manager.tool('echo') === nextTool ? 'stored' : 'unchanged',
				outcome: 'unused',
				errorCode: 'none',
			},
		}
	}

	if (subject.event === 'remove') {
		const removed = manager.remove('echo')
		return {
			label: JSON.stringify(subject),
			subject: toFlatToolSubject(subject),
			observed: {
				to: manager.emitter.destroyed ? 'destroyed' : 'active',
				publication: observeToolPublication(
					addRecorder.count,
					removeRecorder.count,
					clearRecorder.count,
				),
				registry: removed ? 'removed' : 'unchanged',
				outcome: 'unused',
				errorCode: 'none',
			},
		}
	}

	if (subject.event === 'clear') {
		manager.clear()
		return {
			label: JSON.stringify(subject),
			subject: toFlatToolSubject(subject),
			observed: {
				to: manager.emitter.destroyed ? 'destroyed' : 'active',
				publication: observeToolPublication(
					addRecorder.count,
					removeRecorder.count,
					clearRecorder.count,
				),
				registry: manager.count === 0 ? 'cleared' : 'unchanged',
				outcome: 'unused',
				errorCode: 'none',
			},
		}
	}

	if (subject.event === 'destroy') {
		manager.destroy()
		return {
			label: JSON.stringify(subject),
			subject: toFlatToolSubject(subject),
			observed: {
				to: manager.emitter.destroyed ? 'destroyed' : 'active',
				publication: observeToolPublication(
					addRecorder.count,
					removeRecorder.count,
					clearRecorder.count,
				),
				registry: manager.count === 0 ? 'cleared' : 'unchanged',
				outcome: 'unused',
				errorCode: 'none',
			},
		}
	}

	const signal = await createSubjectSignal(subject.signal)
	const args: Record<string, unknown> =
		subject.validation === 'arguments' ? { count: 'bad' } : { count: 2 }
	const call =
		subject.call === 'malformed'
			? { id: 'c1', name: 'echo', arguments: 'not-a-record' }
			: createToolCall('echo', args, 'c1')
	const result = await Reflect.apply(manager.execute, manager, [call, { signal }])
	const settled = isToolResultRecord(result) ? result : undefined
	if (settled === undefined) throw new Error('Expected a single ToolResult from manager.execute')

	return {
		label: JSON.stringify(subject),
		subject: toFlatToolSubject(subject),
		observed: {
			to: manager.emitter.destroyed ? 'destroyed' : 'active',
			publication: observeToolPublication(
				addRecorder.count,
				removeRecorder.count,
				clearRecorder.count,
			),
			registry: 'unchanged',
			outcome: settled.success ? 'ok' : 'refused',
			errorCode: observeToolErrorCode(settled),
		},
	}
}

function isToolResultRecord(value: unknown): value is ToolResult {
	return (
		typeof value === 'object' &&
		value !== null &&
		'id' in value &&
		'name' in value &&
		'success' in value &&
		typeof value.success === 'boolean'
	)
}

/** Collects deduplicated real-`ToolManager` `MatrixCase` observations across all 720 subjects. */
export async function collectToolCases(): Promise<readonly MatrixCase[]> {
	const cases: MatrixCase[] = []
	for (const subject of TOOL_SUBJECTS) {
		cases.push(await driveToolCase(subject))
	}
	return filterMatrixDistinct(cases)
}

/** Clones a `Matrix` with selected fields replaced for planted negative controls. */
export function cloneMatrix(
	matrix: Matrix,
	overrides?: Partial<Pick<Matrix, 'question' | 'reading' | 'axes' | 'rows' | 'findings'>>,
): Matrix {
	return {
		...matrix,
		...overrides,
	}
}

/** Returns a cloned `Matrix` with the named row removed. */
export function dropMatrixRow(matrix: Matrix, id: string): Matrix {
	return cloneMatrix(matrix, {
		rows: matrix.rows.filter((row) => row.id !== id),
	})
}

/** Replaces a specific row in a cloned `Matrix` using a row transform callback. */
export function mapMatrixRow(
	matrix: Matrix,
	id: string,
	transform: (row: MatrixRow) => MatrixRow,
): Matrix {
	return cloneMatrix(matrix, {
		rows: matrix.rows.map((row) => (row.id === id ? transform(row) : row)),
	})
}

/** Appends a conflicting duplicate row for `id` with a changed outcome value. */
export function appendMatrixConflict(
	matrix: Matrix,
	id: string,
	outcomeKey: string,
	value: MatrixValue,
): Matrix {
	const base = matrix.rows.find((row) => row.id === id)
	if (base === undefined) throw new Error(`Missing matrix row: ${id}`)
	const duplicate: MatrixRow = {
		...base,
		id: `${matrix.scope}-999`,
		outcomes: base.outcomes.map((outcome) =>
			outcome.key === outcomeKey ? { key: outcome.key, value } : outcome,
		),
	}
	return cloneMatrix(matrix, { rows: [...matrix.rows, duplicate] })
}

/** Marks an existing row as `owed` under `unit` with an optional `today` value. */
export function replaceMatrixOwed(
	matrix: Matrix,
	id: string,
	unit: string,
	today?: MatrixValue,
): Matrix {
	return mapMatrixRow(matrix, id, (row) => ({
		...row,
		state: 'owed',
		unit,
		...(today === undefined ? {} : { today }),
	}))
}

/** Removes an outcome key from a row so `scanMatrixSilent` detects the gap. */
export function replaceMatrixSilent(matrix: Matrix, id: string, outcomeKey: string): Matrix {
	return mapMatrixRow(matrix, id, (row) => ({
		...row,
		outcomes: row.outcomes.filter((outcome) => outcome.key !== outcomeKey),
	}))
}

/** Adds an unreached condition check to a row so `scanMatrixIdle` detects the dead row. */
export function replaceMatrixIdle(
	matrix: Matrix,
	id: string,
	field: string,
	value: MatrixValue,
): Matrix {
	return mapMatrixRow(matrix, id, (row) => ({
		...row,
		checks: [
			...row.checks.filter((check) => check.field !== field),
			{ field, comparison: 'equals', value },
		],
	}))
}

/** Replaces a row's `why` prose so `scanMatrixSpoken` detects ungrounded concepts. */
export function replaceMatrixSpoken(matrix: Matrix, id: string, why: string): Matrix {
	return mapMatrixRow(matrix, id, (row) => ({
		...row,
		why,
	}))
}

/** Overrides the target `to` state on a row so `scanMatrixTransitions` detects illegal exits. */
export function replaceMatrixTarget(matrix: Matrix, id: string, targetState: MatrixValue): Matrix {
	return mapMatrixRow(matrix, id, (row) => ({
		...row,
		outcomes: row.outcomes.map((outcome) =>
			outcome.key === 'to' ? { key: 'to', value: targetState } : outcome,
		),
	}))
}

/** Creates a fresh `ToolScenarioContext` for sequential `StateScenario` runs. */
export function createToolScenarioContext(): ToolScenarioContext {
	const eventsLog: string[] = []
	const manager = new ToolManager({
		on: {
			add: (tool) => {
				eventsLog.push(`add:${tool.name}`)
			},
			remove: (tool) => {
				eventsLog.push(`remove:${tool.name}`)
			},
			clear: (tools) => {
				eventsLog.push(`clear:${String(tools.length)}`)
			},
		},
	})
	return {
		manager,
		events: eventsLog,
		eventsLog,
		tool: createSubjectTool('accepted', 'succeeds'),
		replacement: createSubjectTool('accepted', 'succeeds'),
		broken: createSubjectTool('schema', 'succeeds'),
		throwing: createSubjectTool('accepted', 'throws'),
	}
}

/** Reads the current lifecycle state string from a live `ToolManager`. */
export function readToolState(manager: ToolManagerInterface): ToolLifecycleState {
	return manager.emitter.destroyed ? 'destroyed' : 'active'
}

/** Asserts that `context.manager` matches `expectedState`, throwing with detail otherwise. */
export function assertToolState(
	context: ToolScenarioContext,
	expectedState: ToolLifecycleState,
): void {
	const actual = readToolState(context.manager)
	if (actual !== expectedState) {
		throw new Error(`Expected ToolManager state ${expectedState}, observed ${actual}`)
	}
}

/** Builds typed `StateScenario` proofs covering `active` and `destroyed` transitions. */
export function buildToolScenarios(): ReadonlyArray<
	StateScenario<ToolLifecycleState, ToolEvent, ToolScenarioContext>
> {
	return [
		{
			transition: {
				name: 'active adds and replaces a tool while publishing events',
				from: 'active',
				event: 'add',
				to: 'active',
			},
			arrange: (context, state) => {
				assertToolState(context, state)
			},
			act: (context) => {
				context.manager.add(context.tool)
				context.manager.add(context.replacement)
			},
			assert: (context, state) => {
				assertToolState(context, state)
				if (
					context.manager.tool('echo') !== context.replacement ||
					context.events.join(',') !== 'add:echo,remove:echo,add:echo'
				) {
					throw new Error('Expected add and replacement events in order')
				}
			},
		},
		{
			transition: {
				name: 'active removes a registered tool',
				from: 'active',
				event: 'remove',
				to: 'active',
			},
			arrange: (context, state) => {
				assertToolState(context, state)
				context.manager.add(context.tool)
			},
			act: (context) => {
				context.manager.remove('echo')
			},
			assert: (context, state) => {
				assertToolState(context, state)
				if (context.manager.count !== 0 || context.events.at(-1) !== 'remove:echo') {
					throw new Error('Expected remove to delete tool and emit remove')
				}
			},
		},
		{
			transition: {
				name: 'active executes a valid call and isolates validation and abort refusals',
				from: 'active',
				event: 'execute',
				to: 'active',
			},
			arrange: (context, state) => {
				assertToolState(context, state)
				context.manager.add(context.tool)
			},
			act: async (context) => {
				const ok = await context.manager.execute(createToolCall('echo', { count: 7 }, 'ok'))
				const badArgs = await context.manager.execute(
					createToolCall('echo', { count: 'bad' }, 'bad'),
				)
				const aborted = await context.manager.execute(
					createToolCall('echo', { count: 1 }, 'aborted'),
					{ signal: await createSubjectSignal('timedOut') },
				)
				if (!ok.success || ok.value !== 7 || badArgs.success || aborted.success) {
					throw new Error('Expected ok execution and refused invalid/timedOut calls')
				}
			},
			assert: (context, state) => {
				assertToolState(context, state)
			},
		},
		{
			transition: {
				name: 'active clears registered tools while remaining active',
				from: 'active',
				event: 'clear',
				to: 'active',
			},
			arrange: (context, state) => {
				assertToolState(context, state)
				context.manager.add(context.tool)
			},
			act: (context) => {
				context.manager.clear()
			},
			assert: (context, state) => {
				assertToolState(context, state)
				if (context.manager.count !== 0 || context.events.at(-1) !== 'clear:1') {
					throw new Error('Expected clear to empty registry and emit clear')
				}
			},
		},
		{
			transition: {
				name: 'active transitions to destroyed on destroy',
				from: 'active',
				event: 'destroy',
				to: 'destroyed',
			},
			arrange: (context, state) => {
				assertToolState(context, state)
				context.manager.add(context.tool)
			},
			act: (context) => {
				context.manager.destroy()
			},
			assert: (context, state) => {
				assertToolState(context, state)
				if (context.manager.count !== 0 || context.events.at(-1) !== 'clear:1') {
					throw new Error('Expected destroy to clear registry and close emitter')
				}
			},
		},
		{
			transition: {
				name: 'destroyed updates map silently on add',
				from: 'destroyed',
				event: 'add',
				to: 'destroyed',
			},
			arrange: (context) => {
				context.manager.destroy()
				context.eventsLog.length = 0
				assertToolState(context, 'destroyed')
			},
			act: (context) => {
				context.manager.add(context.tool)
			},
			assert: (context, state) => {
				assertToolState(context, state)
				if (context.manager.tool('echo') !== context.tool || context.events.length !== 0) {
					throw new Error('Expected destroyed add to store tool without publishing')
				}
			},
		},
		{
			transition: {
				name: 'destroyed removes silently on remove',
				from: 'destroyed',
				event: 'remove',
				to: 'destroyed',
			},
			arrange: (context) => {
				context.manager.destroy()
				context.manager.add(context.tool)
				context.eventsLog.length = 0
				assertToolState(context, 'destroyed')
			},
			act: (context) => {
				context.manager.remove('echo')
			},
			assert: (context, state) => {
				assertToolState(context, state)
				if (context.manager.count !== 0 || context.events.length !== 0) {
					throw new Error('Expected destroyed remove to delete tool without publishing')
				}
			},
		},
		{
			transition: {
				name: 'destroyed executes stored tool with isolated schema and handler failures',
				from: 'destroyed',
				event: 'execute',
				to: 'destroyed',
			},
			arrange: (context) => {
				context.manager.destroy()
				context.manager.add(context.broken)
				assertToolState(context, 'destroyed')
			},
			act: async (context) => {
				const schemaRefusal = await context.manager.execute(createToolCall('echo', {}, 's'))
				context.manager.add(context.throwing)
				const handlerRefusal = await context.manager.execute(
					createToolCall('echo', { count: 1 }, 'h'),
				)
				if (schemaRefusal.success || handlerRefusal.success) {
					throw new Error('Expected schema and handler refusals to isolate')
				}
			},
			assert: (context, state) => {
				assertToolState(context, state)
			},
		},
		{
			transition: {
				name: 'destroyed clears silently on clear and destroy',
				from: 'destroyed',
				event: 'clear',
				to: 'destroyed',
			},
			arrange: (context) => {
				context.manager.destroy()
				context.manager.add(context.tool)
				context.eventsLog.length = 0
				assertToolState(context, 'destroyed')
			},
			act: (context) => {
				context.manager.clear()
				context.manager.destroy()
			},
			assert: (context, state) => {
				assertToolState(context, state)
				if (context.manager.count !== 0 || context.events.length !== 0) {
					throw new Error('Expected destroyed clear/destroy to empty map silently')
				}
			},
		},
	]
}
