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

  it('permite dar de alta y editar un empleado desde Telegram / Chat IA', () => {
    const createRes = processCopilotMessageSync(
      'Alta chofer Juan Pérez legajo C-999 turno tarde tel 3815559988',
      ctx
    );
    expect(createRes?.executedAction?.type).toBe('CREATE_EMPLOYEE');
    if (createRes?.executedAction?.type === 'CREATE_EMPLOYEE') {
      expect(createRes.executedAction.employee.nombre).toBe('Juan');
      expect(createRes.executedAction.employee.apellido).toBe('Pérez');
      expect(createRes.executedAction.employee.legajo).toBe('C-999');
      expect(createRes.executedAction.employee.preferenciaTurno).toBe('T');
      expect(createRes.executedAction.employee.telefono).toBe('3815559988');
    }

    const guideCreate = processCopilotMessageSync('necesito agregar un chofer nuevo', ctx);
    expect(guideCreate?.replyText).toContain('nombre y apellido');

    const guideEdit = processCopilotMessageSync('reeditar empleados', ctx);
    expect(guideEdit?.replyText).toContain('editar un empleado');

    const driver = INITIAL_EMPLOYEES.find((e) => e.role === 'OPERATIVO')!;
    const editRes = processCopilotMessageSync(
      `Editar a ${driver.apellido} turno noche tel 3814441122`,
      ctx
    );
    expect(editRes?.executedAction?.type).toBe('UPDATE_EMPLOYEE');
    if (editRes?.executedAction?.type === 'UPDATE_EMPLOYEE') {
      expect(editRes.executedAction.employee.preferenciaTurno).toBe('N');
      expect(editRes.executedAction.employee.telefono).toBe('3814441122');
    }
  });

  it('permite aprobar solicitudes y asignar chofer a un interno desde Telegram / Chat IA', () => {
    const driver = INITIAL_EMPLOYEES.find((e) => e.role === 'OPERATIVO')!;
    const assignRes = processCopilotMessageSync(
      `Asignar interno 101 turno tarde a ${driver.apellido}`,
      ctx
    );
    expect(assignRes?.executedAction?.type).toBe('ASSIGN_UNIT_DRIVER');
    if (assignRes?.executedAction?.type === 'ASSIGN_UNIT_DRIVER') {
      expect(assignRes.executedAction.shiftSlot).toBe('T');
      expect(assignRes.executedAction.employeeId).toBe(driver.id);
    }

    const pendingSug = INITIAL_SUGGESTIONS.find((s) => s.estado === 'PENDIENTE');
    if (pendingSug) {
      const approveRes = processCopilotMessageSync('Aprobar solicitud pendiente', ctx);
      expect(approveRes?.executedAction?.type).toBe('RESOLVE_SUGGESTION');
    }
  });
});

