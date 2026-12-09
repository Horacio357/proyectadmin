import { describe, it, expect } from 'vitest';
import { processCopilotMessageSync } from '../aiCopilotService';
import {
  INITIAL_EMPLOYEES,
  INITIAL_FLEET_UNITS,
  INITIAL_MECHANICAL_INCIDENTS,
  INITIAL_SUGGESTIONS,
  generateInitialAssignments,
} from '../../data/seedData';
import { DEFAULT_STAFF_REQUIREMENTS } from '../../data/constants';

describe('aiCopilotService - Comandos Telegram y Operación Completa', () => {
  const roster = generateInitialAssignments(2026, 11);
  const ctx = {
    employees: INITIAL_EMPLOYEES,
    roster,
    requirements: DEFAULT_STAFF_REQUIREMENTS,
    fleetUnits: INITIAL_FLEET_UNITS,
    incidents: INITIAL_MECHANICAL_INCIDENTS,
    suggestions: INITIAL_SUGGESTIONS,
    currentUser: INITIAL_EMPLOYEES[0],
    currentDay: 10,
    canUndo: false,
  };

  it('responde /vencimientos con licencias vencidas o por vencer', () => {
    const res = processCopilotMessageSync('/vencimientos', ctx);
    expect(res).not.toBeNull();
    expect(res?.replyText).toContain('Control de Documentación');
  });

  it('responde /taller con órdenes mecánicas activas', () => {
    const res = processCopilotMessageSync('/taller', ctx);
    expect(res).not.toBeNull();
    expect(res?.replyText).toContain('Taller');
  });

  it('responde /solicitudes, /infracciones y /flota', () => {
    const reqRes = processCopilotMessageSync('/solicitudes', ctx);
    const infRes = processCopilotMessageSync('/infracciones', ctx);
    const flotaRes = processCopilotMessageSync('/flota', ctx);

    expect(reqRes?.replyText).toContain('Solicitudes');
    expect(infRes?.replyText).toContain('Auditoría Legal');
    expect(flotaRes?.replyText).toContain('Resumen de Flota');
  });

  it('responde /contrastacion y ejecuta recalibrar horarios', () => {
    const contrastRes = processCopilotMessageSync('/contrastacion diciembre', ctx);
    expect(contrastRes?.replyText).toContain('Contrastación Teórico Histórico vs. Real');

    const recalRes = processCopilotMessageSync('Recalibrar horarios para diciembre', ctx);
    expect(recalRes?.executedAction?.type).toBe('RECALIBRATE_FLEET_TIMES');
  });
});
