import {
	appendMatrixConflict,
	collectMatrixOwed,
	dropMatrixRow,
	executeScenarios,
	renderMatrixOwed,
	replaceMatrixOutcome,
	replaceMatrixRow,
	replaceMatrixWhy,
	scanMatrix,
	scanMatrixCases,
	scanMatrixConflicts,
	scanMatrixIdle,
	scanMatrixSilent,
	scanMatrixSpoken,
	scanMatrixTransitions,
	scanMatrixUnlisted,
} from '@orkestrel/test'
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
	buildToolScenarios,
	collectToolCases,
	createToolScenarioContext,
	readToolMatrix,
	toFlatToolSubject,
} from './setupServer.js'

describe('tool decision and transition matrix', () => {
	it('passes structural and static conflict checks across ruled and today', () => {
		const matrix = readToolMatrix()

		expect(scanMatrix(matrix)).toEqual([])
		expect(scanMatrixConflicts(matrix.rows, 'ruled')).toEqual([])
		expect(scanMatrixConflicts(matrix.rows, 'today')).toEqual([])
	})

	it('carries zero owed matrix rows', () => {
		const matrix = readToolMatrix()
		const owed = collectMatrixOwed([matrix])

		expect(owed).toEqual([])
		expect(renderMatrixOwed(owed)).toBe('')
	})

	it('proves state-transition completeness, determinism, terminal immutability, reachability, and sink freedom', () => {
		const matrix = readToolMatrix()

		expect(
			scanMatrixTransitions(matrix, {
				states: TOOL_STATES,
				events: TOOL_EVENTS,
				initial: ['active'],
				terminal: ['destroyed'],
				guards: TOOL_GUARDS,
				time: 'ruled',
			}),
		).toEqual([])
		expect(
			scanMatrixTransitions(matrix, {
				states: TOOL_STATES,
				events: TOOL_EVENTS,
				initial: ['active'],
				terminal: ['destroyed'],
				guards: TOOL_GUARDS,
				time: 'today',
			}),
		).toEqual([])
	})

	it('covers every declared catalog value across all condition columns', () => {
		const matrix = readToolMatrix()

		expect(scanMatrixUnlisted(matrix, 'from', TOOL_STATES)).toEqual([])
		expect(scanMatrixUnlisted(matrix, 'event', TOOL_EVENTS)).toEqual([])
		expect(scanMatrixUnlisted(matrix, 'registered', TOOL_PRESENCE)).toEqual([])
		expect(scanMatrixUnlisted(matrix, 'call', TOOL_CALLS)).toEqual([])
		expect(scanMatrixUnlisted(matrix, 'signal', TOOL_SIGNALS)).toEqual([])
		expect(scanMatrixUnlisted(matrix, 'validation', TOOL_VALIDATIONS)).toEqual([])
		expect(scanMatrixUnlisted(matrix, 'handler', TOOL_HANDLERS)).toEqual([])
	})

	it('matches every real ToolManager and Tool observation across all 720 subjects', async () => {
		const matrix = readToolMatrix()
		const cases = await collectToolCases()

		expect(cases).toHaveLength(720)
		expect(scanMatrixCases(matrix, cases, 'today')).toEqual([])
		expect(scanMatrixCases(matrix, cases, 'ruled')).toEqual([])
	})

	it('answers every required outcome key for every real subject', () => {
		const matrix = readToolMatrix()
		const subjects = TOOL_SUBJECTS.map(toFlatToolSubject)

		expect(scanMatrixSilent(matrix, subjects, 'to', 'today')).toEqual([])
		expect(scanMatrixSilent(matrix, subjects, 'publication', 'today')).toEqual([])
		expect(scanMatrixSilent(matrix, subjects, 'registry', 'today')).toEqual([])
		expect(scanMatrixSilent(matrix, subjects, 'outcome', 'today')).toEqual([])
		expect(scanMatrixSilent(matrix, subjects, 'errorCode', 'today')).toEqual([])
	})

	it('reaches every active matrix row with real subjects', () => {
		const matrix = readToolMatrix()
		const subjects = TOOL_SUBJECTS.map(toFlatToolSubject)

		expect(scanMatrixIdle(matrix, subjects, 'today')).toEqual([])
		expect(scanMatrixIdle(matrix, subjects, 'ruled')).toEqual([])
	})

	it('grounds every domain concept in why prose with its condition column', () => {
		const matrix = readToolMatrix()

		expect(scanMatrixSpoken(matrix, TOOL_SPOKEN)).toEqual([])
	})

	it('executes sequential StateScenario doors against fresh real ToolManagers', async () => {
		await expect(
			executeScenarios(buildToolScenarios(), createToolScenarioContext),
		).resolves.toBeUndefined()
	})
})

describe('planted negative controls', () => {
	it('catches a planted pairwise conflict via scanMatrix and scanMatrixConflicts', () => {
		const matrix = readToolMatrix()
		const conflicted = appendMatrixConflict(matrix, 'tool-1', 'to', 'destroyed')

		expect(scanMatrixConflicts(conflicted.rows, 'ruled').map((finding) => finding.rule)).toContain(
			'conflict',
		)
		expect(scanMatrix(conflicted).map((finding) => finding.rule)).toContain('conflict')
	})

	it('catches a planted missing transition cell via scanMatrixTransitions', () => {
		const matrix = readToolMatrix()
		const missing = dropMatrixRow(matrix, 'tool-10')

		expect(
			scanMatrixTransitions(missing, {
				states: TOOL_STATES,
				events: TOOL_EVENTS,
				initial: ['active'],
				terminal: ['destroyed'],
				guards: TOOL_GUARDS,
			}).length,
		).toBeGreaterThan(0)
	})

	it('catches a planted unreachable state and non-terminal sink via scanMatrixTransitions', () => {
		const matrix = readToolMatrix()
		const findings = scanMatrixTransitions(matrix, {
			states: [...TOOL_STATES, 'paused'],
			events: TOOL_EVENTS,
			initial: ['active'],
			terminal: [],
			guards: TOOL_GUARDS,
		})

		expect(findings.some((finding) => finding.detail.includes('unreachable'))).toBe(true)
		expect(findings.some((finding) => finding.detail.includes('no outgoing exit'))).toBe(true)
	})

	it('catches a planted illegal terminal exit via scanMatrixTransitions', () => {
		const matrix = readToolMatrix()
		const exiting = replaceMatrixOutcome(matrix, 'tool-7', 'to', 'active')

		expect(
			scanMatrixTransitions(exiting, {
				states: TOOL_STATES,
				events: TOOL_EVENTS,
				initial: ['active'],
				terminal: ['destroyed'],
				guards: TOOL_GUARDS,
			}).some((finding) => finding.detail.includes('terminal state transitions to active')),
		).toBe(true)
	})

	it('catches an unlisted catalog value via scanMatrixUnlisted', () => {
		const matrix = readToolMatrix()

		expect(scanMatrixUnlisted(matrix, 'event', [...TOOL_EVENTS, 'pause'])).toHaveLength(1)
	})

	it('catches an outcome mismatch and an uncovered subject via scanMatrixCases', async () => {
		const matrix = readToolMatrix()
		const [first] = await collectToolCases()
		if (first === undefined) throw new Error('Expected at least one tool case')
		const mismatched = [{ ...first, observed: { ...first.observed, to: 'destroyed' } }]
		const uncovered = [{ ...first, subject: { ...first.subject, event: 'unknown' } }]

		expect(scanMatrixCases(matrix, mismatched, 'today').length).toBeGreaterThan(0)
		expect(scanMatrixCases(matrix, uncovered, 'today').length).toBeGreaterThan(0)
	})

	it('catches an unanswered outcome key via scanMatrixSilent', () => {
		const matrix = readToolMatrix()
		const silent = replaceMatrixRow(matrix, 'tool-1', (row) => ({
			...row,
			outcomes: row.outcomes.filter((outcome) => outcome.key !== 'publication'),
		}))
		const subjects = TOOL_SUBJECTS.map(toFlatToolSubject)

		expect(scanMatrixSilent(silent, subjects, 'publication', 'today').length).toBeGreaterThan(0)
	})

	it('catches an unreached dead row via scanMatrixIdle', () => {
		const matrix = readToolMatrix()
		const dead = replaceMatrixRow(matrix, 'tool-1', (row) => ({
			...row,
			checks: [
				...row.checks.filter((check) => check.field !== 'registered'),
				{ field: 'registered', comparison: 'equals', value: 'unreachable' },
			],
		}))
		const subjects = TOOL_SUBJECTS.map(toFlatToolSubject)

		expect(scanMatrixIdle(dead, subjects, 'today')).toHaveLength(1)
	})

	it('catches ungrounded prose via scanMatrixSpoken', () => {
		const matrix = readToolMatrix()
		const ungrounded = replaceMatrixWhy(
			matrix,
			'tool-1',
			'Adding an absent tool validates schema without checking it.',
		)

		expect(scanMatrixSpoken(ungrounded, TOOL_SPOKEN)).toHaveLength(1)
	})

	it('collects planted owed rows via collectMatrixOwed', () => {
		const matrix = readToolMatrix()
		const owed = collectMatrixOwed([
			replaceMatrixRow(matrix, 'tool-2', (row) => ({
				...row,
				state: 'owed',
				unit: 'next',
				today: 'add',
			})),
		])

		expect(owed).toEqual([{ unit: 'next', ids: ['tool-2'] }])
		expect(renderMatrixOwed(owed)).toBe('owed next: 1 rows, tool-2')
	})
})
