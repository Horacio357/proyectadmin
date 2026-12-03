import { describe, it, expect } from 'vitest';
import {
  auditEmployeeRoster,
  calculateInterShiftRestHours,
  getRequiredFrancos,
} from '../legalEngine';
import { INITIAL_EMPLOYEES } from '../../data/seedData';
import { ShiftCode } from '../../types';

describe('legalEngine - Reglas LCT y CCT 460/73', () => {
  it('calcula correctamente los francos obligatorios por duración de mes', () => {
    expect(getRequiredFrancos(28)).toBe(5);
    expect(getRequiredFrancos(29)).toBe(6);
    expect(getRequiredFrancos(30)).toBe(6);
    expect(getRequiredFrancos(31)).toBe(7);
  });

  it('detecta descansos interjornada menores a 12h entre T->M y N->M', () => {
    expect(calculateInterShiftRestHours('T', 'M')).toBe(8);
    expect(calculateInterShiftRestHours('N', 'M')).toBe(0);
    expect(calculateInterShiftRestHours('M', 'M')).toBe(16);
    expect(calculateInterShiftRestHours('M', 'T')).toBe(24);
  });

  it('detecta infracción inter-mes entre el último día del mes previo y el día 1', () => {
    const emp = INITIAL_EMPLOYEES.find((e) => e.role === 'OPERATIVO')!;
    const assignments: Record<number, ShiftCode> = { 1: 'M' };
    for (let d = 2; d <= 31; d++) {
      assignments[d] = d % 5 === 0 ? 'F' : 'M';
    }

    const audit = auditEmployeeRoster(emp, assignments, 2026, 12, 'N');
    const interMonthAlert = audit.alerts.find((a) => a.id.includes('intermonth'));
    expect(interMonthAlert).toBeDefined();
    expect(interMonthAlert?.ruleCode).toBe('DESCANSO_INTERJORNADA');
    expect(interMonthAlert?.day).toBe(1);
  });
});
