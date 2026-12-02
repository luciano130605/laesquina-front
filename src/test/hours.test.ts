import { describe, expect, it } from 'vitest'
import { dayTimes, openBySchedule, shiftFits, type Schedule } from '../lib/hours'

// Lunes a sábado de 9 a 21; domingo cerrado.
const schedule: Schedule = {
  auto: true,
  days: [null, ...Array(6).fill({ open: '09:00', close: '21:00' })],
}
// 2026-12-02 es miércoles. Buenos Aires es UTC-3.
const at = (iso: string) => Date.parse(iso)

describe('horario del local', () => {
  it('abre y cierra según el día y la hora de Argentina', () => {
    expect(openBySchedule(schedule, at('2026-12-02T15:00:00Z'))).toBe(true) // mié 12:00
    expect(openBySchedule(schedule, at('2026-12-02T11:00:00Z'))).toBe(false) // mié 08:00
    expect(openBySchedule(schedule, at('2026-12-03T00:30:00Z'))).toBe(false) // mié 21:30
    expect(openBySchedule(schedule, at('2026-12-06T15:00:00Z'))).toBe(false) // domingo
  })

  it('los turnos tienen que caer dentro del horario del local', () => {
    expect(shiftFits({ open: '09:00', close: '15:00' }, { open: '09:00', close: '21:00' })).toBe(true)
    expect(shiftFits({ open: '08:00', close: '15:00' }, { open: '09:00', close: '21:00' })).toBe(false)
    expect(shiftFits({ open: '09:00', close: '15:00' }, null)).toBe(false)
  })

  it('ofrece los horarios del día de media en media hora', () => {
    expect(dayTimes({ open: '09:00', close: '10:30' })).toEqual(['09:00', '09:30', '10:00', '10:30'])
  })
})
