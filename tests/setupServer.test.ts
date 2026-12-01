import { describe, expect, it } from 'vitest'
import {
	TOOL_CALLS,
	TOOL_EVENTS,
	TOOL_GUARDS,
	TOOL_HANDLERS,
	TOOL_PRESENCE,
	TOOL_SIGNALS,
	TOOL_SPOKEN,
	TOOL_STATES,
	TOOL_SUBJECTS,
	TOOL_VALIDATIONS,
	appendMatrixConflict,
	assertToolState,
	buildMatrixSubjects,
	buildToolScenarios,
	cloneMatrix,
	collectToolCases,
	createSubjectSignal,
	createSubjectTool,
	createToolScenarioContext,
	driveToolCase,
	dropMatrixRow,
	echoToolHandler,
	mapMatrixRow,
	observeToolErrorCode,
	observeToolPublication,
	readToolMatrix,
	readToolState,
	replaceMatrixIdle,
	replaceMatrixOwed,
	replaceMatrixSilent,
	replaceMatrixSpoken,
	replaceMatrixTarget,
	throwToolHandler,
	toFlatToolSubject,
} from './setupServer.js'

describe('setupServer', () => {
	it('reads the tool decision matrix with zero parse findings', () => {
		const matrix = readToolMatrix()

		expect(matrix.scope).toBe('tool')
		expect(matrix.findings).toEqual([])
		expect(matrix.rows).toHaveLength(24)
	})

	it('builds Cartesian subjects, guard combinations, and subject populations', () => {
		expect(buildMatrixSubjects({ a: [1, 2], b: ['x', 'y'] })).toEqual([
			{ a: 1, b: 'x' },
			{ a: 1, b: 'y' },
			{ a: 2, b: 'x' },
			{ a: 2, b: 'y' },
		])
		expect(TOOL_GUARDS).toHaveLength(
			TOOL_PRESENCE.length *
				TOOL_CALLS.length *
				TOOL_SIGNALS.length *
				TOOL_VALIDATIONS.length *
				TOOL_HANDLERS.length,
		)
		expect(TOOL_SUBJECTS).toHaveLength(TOOL_STATES.length * TOOL_EVENTS.length * TOOL_GUARDS.length)
		expect(TOOL_SPOKEN.length).toBeGreaterThan(0)
	})

	it('converts a ToolMatrixSubject into a flat MatrixSubject', () => {
		expect(
			toFlatToolSubject({
				from: 'active',
				event: 'execute',
				registered: 'present',
				call: 'valid',
				signal: 'live',
				validation: 'accepted',
				handler: 'succeeds',
			}),
		).toEqual({
			from: 'active',
			event: 'execute',
			registered: 'present',
			call: 'valid',
			signal: 'live',
			validation: 'accepted',
			handler: 'succeeds',
		})
	})

	it('creates subject tools matching validation and handler configurations', async () => {
		const schemaTool = createSubjectTool('schema', 'succeeds')
		const throwingTool = createSubjectTool('accepted', 'throws')
		const validTool = createSubjectTool('accepted', 'succeeds')
		const signal = await createSubjectSignal('live')

		expect(() => throwToolHandler()).toThrow('handler failed')
		expect(echoToolHandler({ count: 9 })).toBe(9)
		expect(echoToolHandler({})).toBe('ok')
		expect(() => schemaTool.execute({}, { signal })).toThrow('cannot compile its parameters schema')
		expect(() => throwingTool.execute({ count: 1 }, { signal })).toThrow('handler failed')
		expect(validTool.execute({ count: 3 }, { signal })).toBe(3)
	})

	it('creates live, aborted, and timed-out signals', async () => {
		const live = await createSubjectSignal('live')
		const aborted = await createSubjectSignal('aborted')
		const timedOut = await createSubjectSignal('timedOut')

		expect(live.aborted).toBe(false)
		expect(aborted.aborted).toBe(true)
		expect(aborted.reason).toBe('cancelled')
		expect(timedOut.aborted).toBe(true)
	})

	it('derives publication labels and execution error codes', () => {
		expect(observeToolPublication(0, 0, 1)).toBe('clear')
		expect(observeToolPublication(1, 1, 0)).toBe('replace')
		expect(observeToolPublication(1, 0, 0)).toBe('add')
		expect(observeToolPublication(0, 1, 0)).toBe('remove')
		expect(observeToolPublication(0, 0, 0)).toBe('none')

		expect(observeToolErrorCode({ id: '1', name: 'e', success: true, value: 1 })).toBe('none')
		expect(
			observeToolErrorCode({ id: '1', name: 'e', success: false, error: 'malformed call: bad' }),
		).toBe('malformed')
		expect(
			observeToolErrorCode({ id: '1', name: 'e', success: false, error: 'tool not found: ghost' }),
		).toBe('missing')
		expect(observeToolErrorCode({ id: '1', name: 'e', success: false, error: 'cancelled' })).toBe(
			'aborted',
		)
		expect(
			observeToolErrorCode({
				id: '1',
				name: 'e',
				success: false,
				error: 'Tool "echo" cannot compile its parameters schema',
			}),
		).toBe('schema')
		expect(
			observeToolErrorCode({ id: '1', name: 'e', success: false, error: 'handler failed' }),
		).toBe('handler')
		expect(
			observeToolErrorCode({ id: '1', name: 'e', success: false, error: 'count must be number' }),
		).toBe('arguments')
	})

	it('drives single ToolManager cases and collects distinct matrix cases', async () => {
		const okCase = await driveToolCase({
			from: 'active',
			event: 'execute',
			registered: 'present',
			call: 'valid',
			signal: 'live',
			validation: 'accepted',
			handler: 'succeeds',
		})
		const cases = await collectToolCases()

		expect(okCase.observed).toEqual({
			to: 'active',
			publication: 'none',
			registry: 'unchanged',
			outcome: 'ok',
			errorCode: 'none',
		})
		expect(cases).toHaveLength(720)
	})

	it('clones and mutates matrices without altering the source matrix', () => {
		const matrix = readToolMatrix()
		const cloned = cloneMatrix(matrix, { question: 'Mutated question' })
		const dropped = dropMatrixRow(matrix, 'tool-1')
		const mapped = mapMatrixRow(matrix, 'tool-1', (row) => ({ ...row, why: 'Updated' }))
		const conflicted = appendMatrixConflict(matrix, 'tool-1', 'to', 'destroyed')
		const owed = replaceMatrixOwed(matrix, 'tool-1', 'unit-a', 'none')
		const silent = replaceMatrixSilent(matrix, 'tool-1', 'publication')
		const idle = replaceMatrixIdle(matrix, 'tool-1', 'registered', 'unreachable')
		const spoken = replaceMatrixSpoken(matrix, 'tool-1', 'Mentions schema without checking it.')
		const exited = replaceMatrixTarget(matrix, 'tool-7', 'active')

		expect(cloned.question).toBe('Mutated question')
		expect(dropped.rows).toHaveLength(matrix.rows.length - 1)
		expect(mapped.rows[0]?.why).toBe('Updated')
		expect(conflicted.rows).toHaveLength(matrix.rows.length + 1)
		expect(owed.rows[0]?.state).toBe('owed')
		expect(owed.rows[0]?.unit).toBe('unit-a')
		expect(owed.rows[0]?.today).toBe('none')
		expect(silent.rows[0]?.outcomes.some((outcome) => outcome.key === 'publication')).toBe(false)
		expect(idle.rows[0]?.checks.some((check) => check.value === 'unreachable')).toBe(true)
		expect(spoken.rows[0]?.why).toContain('schema')
		expect(exited.rows.find((row) => row.id === 'tool-7')?.outcomes[0]?.value).toBe('active')
		expect(() => appendMatrixConflict(matrix, 'tool-9999', 'to', 'active')).toThrow(
			'Missing matrix row: tool-9999',
		)
	})

	it('creates scenario contexts, reads state, asserts state, and builds scenarios', () => {
		const context = createToolScenarioContext()
		const scenarios = buildToolScenarios()

		expect(readToolState(context.manager)).toBe('active')
		expect(() => assertToolState(context, 'active')).not.toThrow()
		expect(() => assertToolState(context, 'destroyed')).toThrow(
			'Expected ToolManager state destroyed, observed active',
		)
		context.manager.destroy()
		expect(readToolState(context.manager)).toBe('destroyed')
		expect(scenarios).toHaveLength(9)
	})
})
