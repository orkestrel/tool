import { admitValue } from '@orkestrel/contract'
import { toolCallContract } from '@src/core'
import { describe, expect, it } from 'vitest'
import { refuseConversion } from '../../setup.js'

describe('toolCallContract', () => {
	it('accepts closed wire calls with JSON-valued arguments', () => {
		const call = {
			id: 'call-1',
			name: 'search',
			arguments: {
				query: 'birds',
				limit: 10,
				exact: true,
				tags: ['owl', null],
				nested: { region: 'north' },
			},
		}

		expect(toolCallContract.is({ id: '1', name: 'search', arguments: {} })).toBe(true)
		expect(toolCallContract.is(call)).toBe(true)
		expect(admitValue(toolCallContract, call)).toEqual({ success: true, value: call })
	})

	it('rejects empty id or name strings', () => {
		expect(toolCallContract.is({ id: '', name: 'search', arguments: {} })).toBe(false)
		expect(toolCallContract.is({ id: '1', name: '', arguments: {} })).toBe(false)

		const emptyId = admitValue(toolCallContract, { id: '', name: 'search', arguments: {} })
		expect(emptyId.success).toBe(false)
		const emptyIdFaults = emptyId.success ? undefined : emptyId.error.faults
		expect(emptyIdFaults?.[0]).toMatchObject({
			reason: 'constraint',
			path: ['id'],
			constraint: 'min',
			limit: 1,
		})

		const emptyName = admitValue(toolCallContract, { id: '1', name: '', arguments: {} })
		expect(emptyName.success).toBe(false)
		const emptyNameFaults = emptyName.success ? undefined : emptyName.error.faults
		expect(emptyNameFaults?.[0]).toMatchObject({
			reason: 'constraint',
			path: ['name'],
			constraint: 'min',
			limit: 1,
		})
	})

	it('rejects missing required fields', () => {
		for (const value of [
			{ name: 'search', arguments: {} },
			{ id: '1', arguments: {} },
			{ id: '1', name: 'search' },
		]) {
			expect(toolCallContract.is(value)).toBe(false)
			expect(admitValue(toolCallContract, value).success).toBe(false)
		}
	})

	it('rejects extra keys on the call envelope', () => {
		const extraCall = { id: '1', name: 'search', arguments: {}, caller: 'extra' }
		const throwingExtra = { id: '1', name: 'search', arguments: {} }
		Object.defineProperty(throwingExtra, 'caller', {
			get: () => {
				throw new Error('extra getter read')
			},
		})

		expect(toolCallContract.is(extraCall)).toBe(false)
		expect(() => toolCallContract.is(throwingExtra)).not.toThrow()
		expect(toolCallContract.is(throwingExtra)).toBe(false)

		const admitted = admitValue(toolCallContract, extraCall)
		expect(admitted.success).toBe(false)
		const faults = admitted.success ? undefined : admitted.error.faults
		expect(faults).toEqual([{ reason: 'extra', path: ['caller'] }])
	})

	it('rejects non-record arguments and non-JSON values inside arguments', () => {
		for (const args of [null, undefined, 'query=birds', 42, true, ['query']]) {
			expect(toolCallContract.is({ id: '1', name: 'search', arguments: args })).toBe(false)
		}

		const nonJsonValues: readonly unknown[] = [
			undefined,
			1n,
			Symbol('x'),
			refuseConversion,
			Number.NaN,
			Number.POSITIVE_INFINITY,
			new Date(0),
			new Map(),
		]
		for (const value of nonJsonValues) {
			const call = { id: '1', name: 'search', arguments: { invalid: value } }
			expect(toolCallContract.is(call)).toBe(false)
			const admitted = admitValue(toolCallContract, call)
			expect(admitted.success).toBe(false)
			const faults = admitted.success ? [] : admitted.error.faults
			expect(faults.length).toBeGreaterThan(0)
		}

		const cyclic: Record<string, unknown> = {}
		cyclic['self'] = cyclic
		expect(toolCallContract.is({ id: '1', name: 'search', arguments: cyclic })).toBe(false)
	})
})
