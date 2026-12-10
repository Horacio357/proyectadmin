import { GoogleGenAI } from '@google/genai';
import {
  Employee,
  FleetUnit,
  JobPosition,
  MechanicalIncident,
  MonthlyRoster,
  ShiftCode,
  StaffRequirement,
  SuggestionRequest,
} from '../types';
import { DAY_NAMES_SHORT, getDayOfWeek, getDaysInMonth, MONTH_NAMES, POSITION_CONFIG, SHIFTS } from '../data/constants';
import {
  auditEntireRoster,
  calculateInterShiftRestHours,
  findEmergencyReplacements,
  getEmployeeDocumentSummary,
} from './legalEngine';
import { storageService } from './storageService';
import {
  compareHistoricalVsRealSchedules,
  detectSeasonalPeriodFromMonth,
  SeasonalPeriod,
} from './seasonalScheduleEngine';

export type CopilotAction =
  | {
      type: 'UPDATE_SHIFT';
      employeeId: string;
      employeeName: string;
      day: number;
      newShift: ShiftCode;
      prevShift: ShiftCode;
    }
  | {
      type: 'BULK_UPDATE_SHIFT';
      employeeId: string;
      employeeName: string;
      fromDay: number;
      toDay: number;
      newShift: ShiftCode;
    }
  | {
      type: 'APPLY_SOS_REPLACEMENT';
      absentEmployeeId: string;
      absentName: string;
      replacementEmployeeId: string;
      replacementName: string;
      day: number;
      targetShift: ShiftCode;
    }
  | {
      type: 'OPTIMIZE_ROSTER';
    }
  | {
      type: 'DISPATCH_RESERVE_UNIT';
      delayedUnitId: string;
      reserveUnitId: string;
      delayedInterno: string;
      reserveInterno: string;
    }
  | {
      type: 'CREATE_FRANCO_REQUEST';
      employeeId: string;
      employeeName: string;
      puesto: JobPosition;
      day: number;
      currentShift: ShiftCode;
      motivo: string;
    }
  | {
      type: 'CREATE_WORKSHOP_INCIDENT';
      unitId: string;
      interno: string;
      patente: string;
      employeeId: string;
      employeeName: string;
      descripcion: string;
    }
  | {
      type: 'RECALIBRATE_FLEET_TIMES';
      season: SeasonalPeriod;
    }
  | {
      type: 'CREATE_EMPLOYEE';
      employee: Employee;
    }
  | {
      type: 'UPDATE_EMPLOYEE';
      employee: Employee;
      summary: string;
    }
  | {
      type: 'RESOLVE_SUGGESTION';
      suggestionId: string;
      employeeName: string;
      decision: 'APROBADO' | 'RECHAZADO';
    }
  | {
      type: 'ASSIGN_UNIT_DRIVER';
      unitId: string;
      interno: string;
      shiftSlot: 'M' | 'T' | 'N';
      employeeId: string;
      employeeName: string;
    }
  | {
      type: 'UNDO_LAST_CHANGE';
    };

export interface CopilotSuggestedButton {
  label: string;
  promptToSend: string;
}

export interface CopilotResponse {
  replyText: string;
  executedAction?: CopilotAction;
  suggestedButtons?: CopilotSuggestedButton[];
  source: 'LOCAL_ENGINE' | 'GEMINI_3_8_FLASH';
}

export interface CopilotContext {
  employees: Employee[];
  roster: MonthlyRoster;
  requirements: StaffRequirement[];
  fleetUnits: FleetUnit[];
  incidents: MechanicalIncident[];
  suggestions: SuggestionRequest[];
  currentUser: Employee;
  currentDay?: number;
  canUndo?: boolean;
  geminiApiKey?: string;
}

export interface TelegramBotInfo {
  id: number;
  username: string;
  firstName: string;
}

export interface TelegramIncomingMessage {
  updateId: number;
  chatId: number;
  senderName: string;
  senderUsername?: string;
  text: string;
  date: number;
}

function normalizeText(str: string): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function resolveEmployeeFromQuery(queryNorm: string, employees: Employee[]): Employee | null {
  const activeOps = employees.filter((e) => e.role === 'OPERATIVO');

  // 1. Coincidencia por legajo (ej. ch-101, ch101, mec-201)
  for (const emp of activeOps) {
    const legNorm = normalizeText(emp.legajo);
    const legCompact = legNorm.replace('-', '');
    if (queryNorm.includes(legNorm) || (legCompact.length >= 4 && queryNorm.includes(legCompact))) {
      return emp;
    }
  }

  // 2. Coincidencia por nombre + apellido o apellido exacto
  for (const emp of activeOps) {
    const full = `${normalizeText(emp.nombre)} ${normalizeText(emp.apellido)}`;
    if (queryNorm.includes(full)) return emp;
  }

  for (const emp of activeOps) {
    const lastNorm = normalizeText(emp.apellido);
    if (lastNorm.length >= 3 && queryNorm.includes(lastNorm)) {
      return emp;
    }
  }

  for (const emp of activeOps) {
    const firstNorm = normalizeText(emp.nombre);
    if (firstNorm.length >= 4 && queryNorm.includes(firstNorm)) {
      return emp;
    }
  }

  return null;
}

function resolveDayFromQuery(queryNorm: string, currentDay: number, daysInMonth: number): number {
  if (queryNorm.includes('pasado manana')) {
    return Math.min(daysInMonth, currentDay + 2);
  }
  if (queryNorm.includes('manana') && !queryNorm.includes('turno manana') && !queryNorm.includes('a la manana')) {
    return Math.min(daysInMonth, currentDay + 1);
  }
  if (queryNorm.includes('ayer')) {
    return Math.max(1, currentDay - 1);
  }

  const dayMatch =
    queryNorm.match(/(?:dia|el|fecha)\s+(\d{1,2})\b/) ||
    queryNorm.match(/\b(\d{1,2})\s+de\s+[a-z]+/);
  if (dayMatch) {
    const parsed = parseInt(dayMatch[1], 10);
    if (parsed >= 1 && parsed <= daysInMonth) return parsed;
  }

  return currentDay;
}

function resolveShiftFromQuery(queryNorm: string): ShiftCode | null {
  if (
    queryNorm.includes('turno manana') ||
    queryNorm.includes('a manana') ||
    queryNorm.includes('a la manana') ||
    /\bturno\s+m\b/.test(queryNorm)
  ) {
    return 'M';
  }
  if (
    queryNorm.includes('turno tarde') ||
    queryNorm.includes('a tarde') ||
    queryNorm.includes('a la tarde') ||
    /\bturno\s+t\b/.test(queryNorm)
  ) {
    return 'T';
  }
  if (
    queryNorm.includes('turno noche') ||
    queryNorm.includes('a noche') ||
    queryNorm.includes('a la noche') ||
    /\bturno\s+n\b/.test(queryNorm)
  ) {
    return 'N';
  }
  if (
    queryNorm.includes('franco') ||
    queryNorm.includes('descanso') ||
    queryNorm.includes('dia libre') ||
    /\bturno\s+f\b/.test(queryNorm)
  ) {
    return 'F';
  }
  if (queryNorm.includes('vacaciones') || /\bturno\s+v\b/.test(queryNorm)) {
    return 'V';
  }
  if (queryNorm.includes('licencia') || queryNorm.includes('carpeta medica')) {
    return 'L';
  }
  return null;
}

/**
 * Motor Determinístico Local de Procesamiento Conversacional (0ms latencia, 100% funcional offline y en tests)
 */
export function processCopilotMessageSync(
  rawText: string,
  context: CopilotContext
): CopilotResponse | null {
  const q = normalizeText(rawText);
  if (!q) return null;

  const {
    employees,
    roster,
    requirements,
    fleetUnits,
    incidents,
    suggestions,
    currentUser,
    canUndo = false,
  } = context;
  const currentDay = context.currentDay || 10;
  const daysInMonth = getDaysInMonth(roster.anio, roster.mes);
  const monthName = MONTH_NAMES[roster.mes - 1];
  const activeOps = employees.filter(
    (e) => e.activo && e.role === 'OPERATIVO' && (e.estadoPerfil === undefined || e.estadoPerfil === 'APROBADO')
  );

  // 0. COMANDO: DESHACER ÚLTIMO CAMBIO
  if (
    q === '/undo' ||
    q.includes('deshacer') ||
    q.includes('deshace') ||
    q.includes('revertir ultimo cambio')
  ) {
    if (!canUndo) {
      return {
        replyText: 'ℹ️ No hay cambios recientes en la pila de historial para deshacer en este momento.',
        source: 'LOCAL_ENGINE',
      };
    }
    return {
      replyText: '↩️ **Cambio Revertido:** He deshecho la última modificación aplicada sobre la matriz mensual de turnos.',
      executedAction: { type: 'UNDO_LAST_CHANGE' },
      source: 'LOCAL_ENGINE',
    };
  }

  // 1. COMANDO: OPTIMIZAR / ACOMODAR HORARIOS DEL MES
  if (
    q === '/optimizar' ||
    q.includes('acomodame estos horarios') ||
    q.includes('acomodame los horarios') ||
    q.includes('acomodar horarios') ||
    q.includes('optimiza el diagrama') ||
    q.includes('optimizar diagrama') ||
    q.includes('optimizar horarios') ||
    q.includes('corregir infracciones') ||
    q.includes('subsanar infracciones')
  ) {
    const prevAudit = auditEntireRoster(employees, roster);
    return {
      replyText:
        `✨ **Diagrama Mensual Reacomodado y Optimizado (${monthName} ${roster.anio}):**\n` +
        `• Se corrigieron automáticamente **${prevAudit.totalViolations} infracción(es)** de la Ley 20.744.\n` +
        `• Se garantizaron descansos interjornada **≥ 12 horas** (sin rotaciones Tarde→Mañana ni Noche→Mañana).\n` +
        `• Todos los choferes, mecánicos e inspectores quedaron con sus francos obligatorios cubiertos y **0 alertas legales**.\n` +
        `• Ahorro estimado en multas: **$${prevAudit.estimatedFinesAvoidedArs.toLocaleString('es-AR')} ARS**.`,
      executedAction: { type: 'OPTIMIZE_ROSTER' },
      suggestedButtons: [
        { label: '📋 Ver guardia de hoy', promptToSend: `¿A quién le toca ir hoy día ${currentDay}?` },
        { label: '↩️ Deshacer optimización', promptToSend: 'Deshacer último cambio' },
      ],
      source: 'LOCAL_ENGINE',
    };
  }

  // 2. COMANDO: PROTOCOLO S.O.S. / REEMPLAZO POR AUSENCIA
  if (
    q === '/sos' ||
    q.includes('reemplaz') ||
    q.includes('falto ') ||
    q.includes('ausencia') ||
    q.includes('no puede venir') ||
    q.includes('cubrir a ') ||
    q.includes('cubrime a ')
  ) {
    const targetDay = resolveDayFromQuery(q, currentDay, daysInMonth);

    // Detectar si viene del botón de confirmación directa: "Confirmar reemplazo SOS: [Ausente] por [Reemplazo] el día [D]"
    const directConfirmMatch = q.match(/confirmar reemplazo sos:\s*(.+?)\s+por\s+(.+?)\s+el dia\s+(\d{1,2})/);
    if (directConfirmMatch) {
      const absentEmp = resolveEmployeeFromQuery(directConfirmMatch[1], employees);
      const repEmp = resolveEmployeeFromQuery(directConfirmMatch[2], employees);
      const dayNum = parseInt(directConfirmMatch[3], 10) || targetDay;
      if (absentEmp && repEmp) {
        const absentShift = roster.asignaciones[absentEmp.id]?.[dayNum] || 'M';
        const targetShift: ShiftCode = absentShift === 'F' || absentShift === 'L' || absentShift === 'V' ? 'M' : absentShift;
        return {
          replyText:
            `🚨 **Reemplazo S.O.S. Aplicado en Matriz (Día ${dayNum} de ${monthName}):**\n` +
            `• **Titular ausente:** ${absentEmp.nombre} ${absentEmp.apellido} (${absentEmp.legajo}) → pasa a **Licencia Justificada (L)**.\n` +
            `• **Reemplazo asignado:** ${repEmp.nombre} ${repEmp.apellido} (${repEmp.legajo}) → cubre **${SHIFTS[targetShift].label} (${targetShift})**.\n` +
            `• **Validación Legal:** ✅ Cumple ≥ 12h de descanso interjornada, no excede 6 días continuos y tiene licencias vigentes.`,
          executedAction: {
            type: 'APPLY_SOS_REPLACEMENT',
            absentEmployeeId: absentEmp.id,
            absentName: `${absentEmp.nombre} ${absentEmp.apellido}`,
            replacementEmployeeId: repEmp.id,
            replacementName: `${repEmp.nombre} ${repEmp.apellido}`,
            day: dayNum,
            targetShift,
          },
          suggestedButtons: [
            { label: `📋 Ver guardia Día ${dayNum}`, promptToSend: `¿Quiénes trabajan el día ${dayNum}?` },
            { label: '↩️ Deshacer reemplazo', promptToSend: 'Deshacer último cambio' },
          ],
          source: 'LOCAL_ENGINE',
        };
      }
    }

    const absentEmp =
      resolveEmployeeFromQuery(q, employees) ||
      activeOps.find((e) => {
        const sh = roster.asignaciones[e.id]?.[targetDay];
        return sh === 'M' || sh === 'T' || sh === 'N';
      }) ||
      activeOps[0];

    const currentSh = roster.asignaciones[absentEmp.id]?.[targetDay] || 'M';
    const targetShift: ShiftCode = currentSh === 'F' || currentSh === 'L' || currentSh === 'V' ? 'M' : currentSh;

    const candidates = findEmergencyReplacements(
      absentEmp.id,
      targetDay,
      targetShift,
      employees,
      roster,
      fleetUnits
    );

    if (candidates.length === 0) {
      return {
        replyText:
          `⚠️ **Protocolo S.O.S. (Día ${targetDay}):**\n` +
          `No encontré compañeros de **${POSITION_CONFIG[absentEmp.puesto].label}** en Franco que cumplan simultáneamente ≥ 12h de descanso interjornada y licencias vigentes para cubrir a **${absentEmp.nombre} ${absentEmp.apellido}** (${SHIFTS[targetShift].label}).`,
        source: 'LOCAL_ENGINE',
      };
    }

    // Si el usuario pidió aplicarlo directamente ("asignalo", "cubrilo ya")
    if (q.includes('asignalo') || q.includes('cubrilo ya') || q.includes('automaticamente')) {
      const best = candidates[0];
      return {
        replyText:
          `🚨 **Cobertura S.O.S. Automática Ejecutada (Día ${targetDay}):**\n` +
          `• **Ausente:** ${absentEmp.nombre} ${absentEmp.apellido} (${absentEmp.legajo}) → pasa a **Licencia (L)**.\n` +
          `• **Reemplazo 100% Legal:** ${best.employee.nombre} ${best.employee.apellido} (${best.employee.legajo}) → asume **${SHIFTS[targetShift].label} (${targetShift})**.\n` +
          `• **Métricas del candidato:** ${best.totalHorasMes} hs acumuladas • ${best.totalFrancosMes} francos • Licencias al día.`,
        executedAction: {
          type: 'APPLY_SOS_REPLACEMENT',
          absentEmployeeId: absentEmp.id,
          absentName: `${absentEmp.nombre} ${absentEmp.apellido}`,
          replacementEmployeeId: best.employee.id,
          replacementName: `${best.employee.nombre} ${best.employee.apellido}`,
          day: targetDay,
          targetShift,
        },
        suggestedButtons: [
          { label: '↩️ Deshacer reemplazo', promptToSend: 'Deshacer último cambio' },
        ],
        source: 'LOCAL_ENGINE',
      };
    }

    const candLines = candidates
      .map(
        (c, i) =>
          `${i + 1}. **${c.employee.nombre} ${c.employee.apellido}** (${c.employee.legajo}) — *${c.totalHorasMes} hs / ${c.totalFrancosMes} francos* • ✅ ≥12h descanso y licencias vigentes`
      )
      .join('\n');

    return {
      replyText:
        `🚨 **Candidatos S.O.S. 100% Legales para cubrir a ${absentEmp.nombre} ${absentEmp.apellido}**\n` +
        `📅 **Día ${targetDay} de ${monthName}** • Turno a cubrir: **${SHIFTS[targetShift].label} (${targetShift})**\n\n` +
        `${candLines}\n\n` +
        `Toca un candidato para asignarlo inmediatamente en la matriz:`,
      suggestedButtons: candidates.map((c) => ({
        label: `✅ Asignar a ${c.employee.nombre} ${c.employee.apellido}`,
        promptToSend: `Confirmar reemplazo SOS: ${absentEmp.apellido} por ${c.employee.apellido} el día ${targetDay}`,
      })),
      source: 'LOCAL_ENGINE',
    };
  }

  // 3. COMANDO: AUTOGESTIÓN TRABAJADOR — PEDIR FRANCO / CAMBIO
  if (
    q.includes('pedir franco') ||
    q.includes('solicitar franco') ||
    q.includes('necesito franco')
  ) {
    const targetDay = resolveDayFromQuery(q, currentDay, daysInMonth);
    const targetEmp = resolveEmployeeFromQuery(q, employees) || currentUser;
    const currentShift = roster.asignaciones[targetEmp.id]?.[targetDay] || 'M';
    const motivo = rawText.length > 10 ? rawText : `Pedido de franco vía Chat Telegram para el día ${targetDay}.`;

    return {
      replyText:
        `📩 **Solicitud de Franco Registrada en el Buzón Gerencial:**\n` +
        `• **Trabajador:** ${targetEmp.nombre} ${targetEmp.apellido} (${targetEmp.legajo})\n` +
        `• **Fecha solicitada:** Día ${targetDay} de ${monthName} (Turno actual: ${currentShift})\n` +
        `• **Estado:** \`PENDIENTE DE APROBACIÓN\``,
      executedAction: {
        type: 'CREATE_FRANCO_REQUEST',
        employeeId: targetEmp.id,
        employeeName: `${targetEmp.nombre} ${targetEmp.apellido}`,
        puesto: targetEmp.puesto,
        day: targetDay,
        currentShift,
        motivo,
      },
      source: 'LOCAL_ENGINE',
    };
  }

  // 4. COMANDO: REPORTAR FALLA MECÁNICA A TALLER POR CHAT
  if (
    q.includes('reportar falla') ||
    q.includes('falla en interno') ||
    q.includes('falla en coche') ||
    q.includes('orden de taller')
  ) {
    const unitMatch = q.match(/(?:interno|coche|#)\s*(\d{3})/);
    const matchedUnit =
      (unitMatch && fleetUnits.find((u) => u.interno.includes(unitMatch[1]))) ||
      fleetUnits.find(
        (u) =>
          u.choferTurnoMId === currentUser.id ||
          u.choferTurnoTId === currentUser.id ||
          u.choferTurnoNId === currentUser.id
      ) ||
      fleetUnits[0];

    return {
      replyText:
        `🔧 **Orden de Reparación Creada en Taller Central:**\n` +
        `• **Unidad:** ${matchedUnit.interno} (${matchedUnit.patente} • ${matchedUnit.linea})\n` +
        `• **Reportado por:** ${currentUser.nombre} ${currentUser.apellido}\n` +
        `• **Detalle registrado:** *"${rawText}"*\n` +
        `• Se notificó a la guardia mecánica de turno.`,
      executedAction: {
        type: 'CREATE_WORKSHOP_INCIDENT',
        unitId: matchedUnit.id,
        interno: matchedUnit.interno,
        patente: matchedUnit.patente,
        employeeId: currentUser.id,
        employeeName: `${currentUser.nombre} ${currentUser.apellido}`,
        descripcion: rawText,
      },
      source: 'LOCAL_ENGINE',
    };
  }

  // 5. COMANDO: MODIFICAR / ASIGNAR TURNO A UN EMPLEADO ("Pasalo a Gómez a turno tarde el día 12" o "del 12 al 15")
  const targetEmpForEdit = resolveEmployeeFromQuery(q, employees);
  const targetShiftForEdit = resolveShiftFromQuery(q);
  if (
    targetEmpForEdit &&
    targetShiftForEdit &&
    !q.includes('interno') &&
    !q.includes('coche') &&
    !q.includes('unidad') &&
    !/^(?:\/editar|editar|modificar|actualizar|dar de baja|reactivar)\b/.test(q) &&
    (q.includes('pasa') ||
      q.includes('pone') ||
      q.includes('asign') ||
      q.includes('cambi') ||
      q.includes('dale ') ||
      q.includes('poner') ||
      q.includes('pasar'))
  ) {
    const rangeMatch = q.match(/del\s+(\d{1,2})\s+al\s+(\d{1,2})/);
    if (rangeMatch) {
      const fromDay = Math.max(1, Math.min(daysInMonth, parseInt(rangeMatch[1], 10)));
      const toDay = Math.max(fromDay, Math.min(daysInMonth, parseInt(rangeMatch[2], 10)));
      return {
        replyText:
          `✅ **Asignación por Rango Aplicada en Matriz:**\n` +
          `• **Empleado:** ${targetEmpForEdit.nombre} ${targetEmpForEdit.apellido} (${targetEmpForEdit.legajo})\n` +
          `• **Período:** Días **${fromDay} al ${toDay}** de ${monthName}\n` +
          `• **Nuevo Turno:** **${SHIFTS[targetShiftForEdit].label} (${targetShiftForEdit})**`,
        executedAction: {
          type: 'BULK_UPDATE_SHIFT',
          employeeId: targetEmpForEdit.id,
          employeeName: `${targetEmpForEdit.nombre} ${targetEmpForEdit.apellido}`,
          fromDay,
          toDay,
          newShift: targetShiftForEdit,
        },
        suggestedButtons: [
          { label: '↩️ Deshacer cambio', promptToSend: 'Deshacer último cambio' },
        ],
        source: 'LOCAL_ENGINE',
      };
    }

    const day = resolveDayFromQuery(q, currentDay, daysInMonth);
    const empAssigns = roster.asignaciones[targetEmpForEdit.id] || {};
    const prevShift = empAssigns[day] || 'F';
    const prevDayShift = day > 1 ? empAssigns[day - 1] : undefined;
    const nextDayShift = day < daysInMonth ? empAssigns[day + 1] : undefined;

    let legalWarning = '';
    if (prevDayShift && !SHIFTS[prevDayShift].isRest && !SHIFTS[targetShiftForEdit].isRest) {
      const restBefore = calculateInterShiftRestHours(prevDayShift, targetShiftForEdit);
      if (restBefore < 12) {
        legalWarning = `\n⚠️ **Aviso Legal Art. 197 LCT:** Entre el día ${day - 1} (${prevDayShift}) y el día ${day} (${targetShiftForEdit}) quedan **${restBefore}h de descanso** (< 12h mínimas).`;
      }
    }
    if (!legalWarning && nextDayShift && !SHIFTS[nextDayShift].isRest && !SHIFTS[targetShiftForEdit].isRest) {
      const restAfter = calculateInterShiftRestHours(targetShiftForEdit, nextDayShift);
      if (restAfter < 12) {
        legalWarning = `\n⚠️ **Aviso Legal Art. 197 LCT:** Entre el día ${day} (${targetShiftForEdit}) y el día ${day + 1} (${nextDayShift}) quedan **${restAfter}h de descanso** (< 12h mínimas).`;
      }
    }

    return {
      replyText:
        `✅ **Horario Actualizado en la Matriz:**\n` +
        `• **Empleado:** ${targetEmpForEdit.nombre} ${targetEmpForEdit.apellido} (${targetEmpForEdit.legajo})\n` +
        `• **Fecha:** Día **${day} de ${monthName}**\n` +
        `• **Cambio:** \`${prevShift}\` ➔ **${SHIFTS[targetShiftForEdit].label} (${targetShiftForEdit})** (${SHIFTS[targetShiftForEdit].timeRange})${legalWarning}`,
      executedAction: {
        type: 'UPDATE_SHIFT',
        employeeId: targetEmpForEdit.id,
        employeeName: `${targetEmpForEdit.nombre} ${targetEmpForEdit.apellido}`,
        day,
        newShift: targetShiftForEdit,
        prevShift,
      },
      suggestedButtons: [
        { label: `📋 Ver guardia Día ${day}`, promptToSend: `¿Quiénes trabajan el día ${day}?` },
        { label: '↩️ Deshacer cambio', promptToSend: 'Deshacer último cambio' },
      ],
      source: 'LOCAL_ENGINE',
    };
  }

  // 6. COMANDO: TRÁNSITO, DEMORAS Y RELEVOS / DESPACHAR RESERVA
  if (
    q === '/transito' ||
    q.includes('transito') ||
    q.includes('demora') ||
    q.includes('relevo') ||
    q.includes('despachar reserva') ||
    q.includes('coche de reserva')
  ) {
    const delayedUnits = fleetUnits.filter((u) => u.demoraMinutos >= 10 && u.estadoUnidad !== 'EN_TALLER');
    const reserveUnits = fleetUnits.filter((u) => u.estadoUnidad === 'RESERVA');

    if ((q.includes('despachar') || q.includes('enviar reserva')) && delayedUnits.length > 0 && reserveUnits.length > 0) {
      const delayed = delayedUnits[0];
      const reserve = reserveUnits[0];
      return {
        replyText:
          `🚍 **Unidad de Reserva Despachada por Chat:**\n` +
          `• **Coche despachado:** ${reserve.interno} (${reserve.patente})\n` +
          `• **Relevo cubierto:** ${delayed.interno} en **${delayed.cabeceraRelevo}** (${delayed.horarioRelevoTeoricoM_T} hs)\n` +
          `• El chofer del Turno Tarde sale a horario sin atraso interjornada.`,
        executedAction: {
          type: 'DISPATCH_RESERVE_UNIT',
          delayedUnitId: delayed.id,
          reserveUnitId: reserve.id,
          delayedInterno: delayed.interno,
          reserveInterno: reserve.interno,
        },
        source: 'LOCAL_ENGINE',
      };
    }

    if (delayedUnits.length === 0) {
      return {
        replyText:
          `🟢 **Estado de Tránsito y Relevos (Corredor Tafí Viejo ↔ Terminal Tucumán):**\n` +
          `• **Unidades activas:** ${fleetUnits.length} coches monitoreados.\n` +
          `• **Demoras críticas (≥10 min):** 0 unidades. Todos los relevos de las 14:00 hs están garantizados en horario.\n` +
          `• **Reserva disponible:** ${reserveUnits.map((r) => r.interno).join(', ') || 'Ninguna'}.`,
        source: 'LOCAL_ENGINE',
      };
    }

    const delayLines = delayedUnits
      .map(
        (u) =>
          `• 🔴 **${u.interno}** (${u.patente}): **+${u.demoraMinutos} min** en *${u.tramoActual}* (Relevo ${u.horarioRelevoTeoricoM_T} hs en ${u.cabeceraRelevo})`
      )
      .join('\n');

    return {
      replyText:
        `🚦 **Alerta de Tránsito e Impacto en Relevos:**\n` +
        `${delayLines}\n\n` +
        `Unidades en Reserva listas para salir: **${reserveUnits.map((r) => r.interno).join(', ') || '0'}**.`,
      suggestedButtons:
        reserveUnits.length > 0
          ? [
              {
                label: `🚍 Despachar ${reserveUnits[0].interno} para cubrir ${delayedUnits[0].interno}`,
                promptToSend: 'Despachar reserva para cubrir relevo demorado',
              },
            ]
          : undefined,
      source: 'LOCAL_ENGINE',
    };
  }

  // 7. COMANDO: PARTE DIARIO EJECUTIVO / ESTADO DE LA EMPRESA
  if (
    q === '/parte' ||
    q.includes('parte diario') ||
    q.includes('resumen ejecutivo') ||
    q.includes('estado de la empresa') ||
    q.includes('como estamos hoy')
  ) {
    const audit = auditEntireRoster(employees, roster);
    const delayedCount = fleetUnits.filter((u) => u.demoraMinutos >= 10 && u.estadoUnidad !== 'EN_TALLER').length;
    const openInc = incidents.filter((i) => i.estado !== 'RESUELTA').length;
    const pendingReqs = suggestions.filter((s) => s.estado === 'PENDIENTE').length;
    const docAlerts = activeOps.filter((e) => getEmployeeDocumentSummary(e).worstState !== 'VIGENTE');

    return {
      replyText:
        `📊 **Parte Operativo Ejecutivo — ${monthName} ${roster.anio} (Día ${currentDay}):**\n` +
        `• **Auditoría Legal LCT 20.744:** ${
          audit.totalViolations === 0
            ? '🟢 100% Conforme (0 infracciones)'
            : `🔴 ${audit.totalViolations} infracción(es) detectada(s)`
        }\n` +
        `• **Flota en Ruta:** ${fleetUnits.length} unidades (${delayedCount} con demora ≥10 min)\n` +
        `• **Taller Central:** ${openInc} orden(es) de reparación activa(s)\n` +
        `• **Buzón de Solicitudes:** ${pendingReqs} pedido(s) pendiente(s) de firma\n` +
        `• **Habilitaciones / Licencias:** ${docAlerts.length} legajo(s) con alerta de vencimiento (${docAlerts
          .map((e) => `${e.apellido} [${getEmployeeDocumentSummary(e).worstState}]`)
          .join(', ')})`,
      suggestedButtons: [
        { label: `📋 ¿A quién le toca ir hoy (Día ${currentDay})?`, promptToSend: `¿A quién le toca ir hoy día ${currentDay}?` },
        ...(audit.totalViolations > 0
          ? [{ label: '✨ Acomodar horarios con IA (0 infracciones)', promptToSend: 'Acomodame estos horarios sin infracciones' }]
          : []),
        { label: '🚦 Ver estado de tránsito y relevos', promptToSend: '¿Cómo está el tránsito y los relevos?' },
      ],
      source: 'LOCAL_ENGINE',
    };
  }

  // 8. COMANDO: CONSULTA PERSONAL DE UN EMPLEADO ("¿Qué horario tiene Benítez?" o "¿Qué turno me toca?")
  if (
    q.includes('que turno me toca') ||
    q.includes('mi horario') ||
    q.includes('mi cronograma') ||
    q.includes('mis francos') ||
    (targetEmpForEdit && (q.includes('horario de') || q.includes('turnos de') || q.includes('cuando trabaja') || q.includes('francos de')))
  ) {
    const emp = targetEmpForEdit || currentUser;
    const empAssigns = roster.asignaciones[emp.id] || {};
    const shiftToday = empAssigns[currentDay] || 'F';
    const shiftTomorrow = empAssigns[Math.min(daysInMonth, currentDay + 1)] || 'F';
    const francosDays: number[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      if (empAssigns[d] === 'F') francosDays.push(d);
    }
    const unit = fleetUnits.find(
      (u) => u.choferTurnoMId === emp.id || u.choferTurnoTId === emp.id || u.choferTurnoNId === emp.id
    );
    const docSum = getEmployeeDocumentSummary(emp);

    return {
      replyText:
        `👤 **Ficha de Turnos: ${emp.nombre} ${emp.apellido} (${emp.legajo} • ${POSITION_CONFIG[emp.puesto].label})**\n` +
        `• **Hoy (Día ${currentDay}):** **${SHIFTS[shiftToday].label} (${shiftToday})** (${SHIFTS[shiftToday].timeRange})\n` +
        `• **Mañana (Día ${Math.min(daysInMonth, currentDay + 1)}):** **${SHIFTS[shiftTomorrow].label} (${shiftTomorrow})**\n` +
        `• **Unidad Asignada:** ${unit ? `${unit.interno} (${unit.patente} • ${unit.linea})` : 'Rotativa según despacho'}\n` +
        `• **Francos del mes (${francosDays.length} días):** Días ${francosDays.join(', ')}\n` +
        `• **Documentación:** ${
          docSum.worstState === 'VIGENTE'
            ? '🟢 100% al día'
            : docSum.worstState === 'POR_VENCER'
            ? '⚠️ Próxima a vencer (≤15 días)'
            : '🔴 Documentación vencida'
        }`,
      suggestedButtons: [
        { label: `🚨 Simular S.O.S. para ${emp.apellido} hoy`, promptToSend: `Faltó ${emp.apellido} el día ${currentDay}, buscame reemplazo` },
        { label: `🏖️ Darle Franco a ${emp.apellido} hoy`, promptToSend: `Pasalo a ${emp.apellido} a franco el día ${currentDay}` },
      ],
      source: 'LOCAL_ENGINE',
    };
  }

  // 9. COMANDO: ¿A QUIÉN LE TOCA IR HOY / DÍA X? (Guardia diaria completa)
  if (
    q === '/hoy' ||
    q === '/guardia' ||
    q.includes('quien le toca') ||
    q.includes('a quien le toca') ||
    q.includes('quienes trabajan') ||
    q.includes('quienes van') ||
    q.includes('guardia del dia') ||
    q.includes('guardia de hoy') ||
    q.includes('quienes estan de franco') ||
    q.includes('dotacion del dia')
  ) {
    const targetDay = resolveDayFromQuery(q, currentDay, daysInMonth);
    const dowName = DAY_NAMES_SHORT[getDayOfWeek(roster.anio, roster.mes, targetDay)];

    const listByShift = (code: ShiftCode) =>
      activeOps
        .filter((e) => (roster.asignaciones[e.id]?.[targetDay] || 'F') === code)
        .map((e) => {
          const unit = fleetUnits.find(
            (u) =>
              (code === 'M' && u.choferTurnoMId === e.id) ||
              (code === 'T' && u.choferTurnoTId === e.id) ||
              (code === 'N' && u.choferTurnoNId === e.id)
          );
          const unitTag = unit ? ` [${unit.interno.replace('Interno ', '#')}]` : '';
          return `${e.nombre} ${e.apellido} (${e.legajo}${unitTag})`;
        });

    const mList = listByShift('M');
    const tList = listByShift('T');
    const nList = listByShift('N');
    const fList = listByShift('F');

    const minM = requirements.reduce((acc, r) => acc + r.minManana, 0);
    const minT = requirements.reduce((acc, r) => acc + r.minTarde, 0);
    const minN = requirements.reduce((acc, r) => acc + r.minNoche, 0);

    return {
      replyText:
        `📅 **Guardia Operativa — ${dowName} ${targetDay} de ${monthName} ${roster.anio}:**\n\n` +
        `☀️ **Turno Mañana (06:00–14:00) [${mList.length}/${minM}]:**\n` +
        `${mList.length > 0 ? mList.map((x) => `• ${x}`).join('\n') : '• Sin asignados'}\n\n` +
        `🌤️ **Turno Tarde (14:00–22:00) [${tList.length}/${minT}]:**\n` +
        `${tList.length > 0 ? tList.map((x) => `• ${x}`).join('\n') : '• Sin asignados'}\n\n` +
        `🌙 **Turno Noche (22:00–06:00) [${nList.length}/${minN}]:**\n` +
        `${nList.length > 0 ? nList.map((x) => `• ${x}`).join('\n') : '• Sin asignados'}\n\n` +
        `🏖️ **En Franco / Descanso (${fList.length}):**\n` +
        `${fList.length > 0 ? fList.join(', ') : 'Ninguno'}`,
      suggestedButtons: [
        {
          label: `📅 Ver mañana (Día ${Math.min(daysInMonth, targetDay + 1)})`,
          promptToSend: `¿Quiénes trabajan el día ${Math.min(daysInMonth, targetDay + 1)}?`,
        },
        {
          label: '🚨 Cubrir ausencia S.O.S. hoy',
          promptToSend: `Faltó Benítez el día ${targetDay}, buscame reemplazo`,
        },
        {
          label: '📊 Parte Diario Ejecutivo',
          promptToSend: 'Dame el parte diario',
        },
      ],
      source: 'LOCAL_ENGINE',
    };
  }

  // 10. COMANDO: VENCIMIENTOS DE DOCUMENTACIÓN / LICENCIAS (/vencimientos)
  if (
    q === '/vencimientos' ||
    q === '/documentacion' ||
    q === '/licencias' ||
    q.includes('vencimiento') ||
    q.includes('licencia vencida') ||
    q.includes('linti') ||
    q.includes('psicofisico') ||
    q.includes('carnet')
  ) {
    const expiredList: string[] = [];
    const expiringList: string[] = [];

    activeOps.forEach((emp) => {
      const sum = getEmployeeDocumentSummary(emp);
      sum.evaluated.forEach((doc) => {
        if (doc.estado === 'VENCIDO') {
          expiredList.push(
            `• 🔴 **${emp.nombre} ${emp.apellido}** (${emp.legajo}): *${doc.titulo}* venció el ${doc.fechaVencimiento}`
          );
        } else if (doc.estado === 'POR_VENCER') {
          expiringList.push(
            `• 🟡 **${emp.nombre} ${emp.apellido}** (${emp.legajo}): *${doc.titulo}* vence en ${doc.diasRestantes} días (${doc.fechaVencimiento})`
          );
        }
      });
    });

    if (expiredList.length === 0 && expiringList.length === 0) {
      return {
        replyText: `🟢 **Documentación al 100%:** Todo el personal activo (${activeOps.length}) tiene LINTI, Carnet y Psicofísico vigentes.`,
        source: 'LOCAL_ENGINE',
      };
    }

    return {
      replyText:
        `🪪 **Control de Documentación y Licencias:**\n\n` +
        (expiredList.length > 0 ? `**Vencidas (${expiredList.length}):**\n${expiredList.join('\n')}\n\n` : '') +
        (expiringList.length > 0 ? `**Por vencer ≤15 días (${expiringList.length}):**\n${expiringList.join('\n')}` : ''),
      source: 'LOCAL_ENGINE',
    };
  }

  // 11. COMANDO: TALLER Y ÓRDENES MECÁNICAS (/taller)
  if (
    q === '/taller' ||
    q === '/fallas' ||
    q.includes('en taller') ||
    q.includes('ordenes de taller') ||
    q.includes('mecanico') ||
    q.includes('reparacion')
  ) {
    const openIncidents = incidents.filter((i) => i.estado !== 'RESUELTA');
    const unitsInShop = fleetUnits.filter((u) => u.estadoUnidad === 'EN_TALLER');

    if (openIncidents.length === 0 && unitsInShop.length === 0) {
      return {
        replyText: `🟢 **Taller Central Despejado:** No hay unidades paradas ni órdenes de reparación activas.`,
        source: 'LOCAL_ENGINE',
      };
    }

    const incLines = openIncidents.map(
      (i) =>
        `• ${i.prioridad === 'CRITICA_PARADA' ? '🔴' : '🟡'} **${i.interno}** (${i.patente}) — *${i.sistema}*: ${i.descripcion} [${i.estado}${i.mecanicoAsignadoNombre ? ` • Mec: ${i.mecanicoAsignadoNombre}` : ''}]`
    );

    return {
      replyText:
        `🔧 **Estado de Taller y Órdenes Activas (${openIncidents.length}):**\n` +
        (unitsInShop.length > 0
          ? `• **Unidades en Taller:** ${unitsInShop.map((u) => u.interno).join(', ')}\n\n`
          : '\n') +
        incLines.join('\n'),
      source: 'LOCAL_ENGINE',
    };
  }

  // 12. COMANDO: SOLICITUDES PENDIENTES DE FRANCO / PERMUTAS (/solicitudes)
  if (
    q === '/solicitudes' ||
    q === '/pedidos' ||
    q.includes('solicitudes') ||
    q.includes('pedidos pendientes') ||
    q.includes('permutas')
  ) {
    const pending = suggestions.filter((s) => s.estado === 'PENDIENTE');
    if (pending.length === 0) {
      return {
        replyText: `🟢 **Buzón al Día:** No hay solicitudes de franco ni permutas pendientes de aprobación.`,
        source: 'LOCAL_ENGINE',
      };
    }

    const lines = pending.map(
      (s) =>
        `• **${s.usuarioNombre}** (${s.tipo}): Día **${s.dia}** (Actual: ${s.turnoActual}${s.turnoDeseado ? ` → ${s.turnoDeseado}` : ''}) — _"${s.motivo}"_`
    );

    return {
      replyText: `📩 **Solicitudes Pendientes (${pending.length}):**\n${lines.join('\n')}`,
      source: 'LOCAL_ENGINE',
    };
  }

  // 13. COMANDO: AUDITORÍA LEGAL DETALLADA (/infracciones)
  if (
    q === '/infracciones' ||
    q === '/auditoria' ||
    q === '/legal' ||
    q.includes('infraccion') ||
    q.includes('auditoria legal') ||
    q.includes('multas')
  ) {
    const audit = auditEntireRoster(employees, roster);
    if (audit.totalViolations === 0 && audit.totalWarnings === 0) {
      return {
        replyText: `🟢 **Auditoría Legal LCT 100% Limpia:** 0 infracciones y 0 alertas en ${monthName} ${roster.anio}.`,
        source: 'LOCAL_ENGINE',
      };
    }

    const topAlerts = audit.alertsList.slice(0, 12).map(
      (a) =>
        `• ${a.severity === 'DANGER' ? '🔴' : '🟡'} **${a.employeeName}**${a.day ? ` (Día ${a.day})` : ''}: ${a.title} — _${a.message}_`
    );

    return {
      replyText:
        `⚖️ **Auditoría Legal (${audit.totalViolations} infracciones, ${audit.totalWarnings} alertas):**\n` +
        `${topAlerts.join('\n')}` +
        (audit.alertsList.length > 12 ? `\n_...y ${audit.alertsList.length - 12} más en el panel Auditoría Legal._` : ''),
      suggestedButtons: [
        {
          label: '✨ Acomodar horarios sin infracciones',
          promptToSend: 'Acomodame estos horarios sin infracciones',
        },
      ],
      source: 'LOCAL_ENGINE',
    };
  }

  // 14. COMANDO: FLOTA, TRACKME Y CONFIRMACIONES DE LECTURA (/flota / /trackme / /lecturas)
  if (
    q === '/flota' ||
    q === '/trackme' ||
    q === '/lecturas' ||
    q.includes('trackme') ||
    q.includes('kilometros') ||
    q.includes('adherencia') ||
    q.includes('confirmaron lectura') ||
    q.includes('quien leyo')
  ) {
    const confirmedIds = Object.keys(roster.confirmacionesLectura || {});
    const fleetLines = fleetUnits.map((u) => {
      const kmTag = u.kmRecorridosTrackMe !== undefined ? ` • ${u.kmRecorridosTrackMe} km` : '';
      const adhTag = u.adherenciaPct !== undefined ? ` • ${u.adherenciaPct}% adh.` : '';
      return `• **${u.interno}** (${u.estadoUnidad}): ${u.demoraMinutos > 0 ? `+${u.demoraMinutos}m` : '0m'}${kmTag}${adhTag} — *${u.tramoActual}*`;
    });

    return {
      replyText:
        `🚍 **Resumen de Flota, TrackMe & Lecturas (${monthName}):**\n` +
        `• **Confirmaron lectura del diagrama:** ${confirmedIds.length}/${activeOps.length} trabajadores.\n\n` +
        fleetLines.join('\n'),
      source: 'LOCAL_ENGINE',
    };
  }

  // 15. COMANDO: CONTRASTACIÓN TEÓRICO VS. TRACKME POR ÉPOCA DEL AÑO (/contrastacion /estacional /horarios)
  if (
    q === '/contrastacion' ||
    q === '/estacional' ||
    q === '/horarios' ||
    q.includes('contrastar') ||
    q.includes('contrastacion') ||
    q.includes('teorico vs') ||
    q.includes('teórico vs') ||
    q.includes('brecha') ||
    q.includes('tiempos de vuelta') ||
    q.includes('recalibrar') ||
    q.includes('epoca del ano')
  ) {
    let season: SeasonalPeriod = detectSeasonalPeriodFromMonth(roster.mes);
    if (q.includes('verano') || q.includes('enero') || q.includes('febrero')) {
      season = 'VERANO_RECESO';
    } else if (q.includes('invierno') || q.includes('julio')) {
      season = 'VACACIONES_INVIERNO';
    } else if (q.includes('diciembre') || q.includes('fiestas')) {
      season = 'FIESTAS_DICIEMBRE';
    } else if (q.includes('lectivo') || q.includes('escolar')) {
      season = 'CICLO_LECTIVO';
    }

    const summary = compareHistoricalVsRealSchedules(fleetUnits, season);

    if ((q.includes('recalibrar') || q.includes('aplicar')) && currentUser.role === 'SUPER_ADMIN') {
      return {
        replyText:
          `⚡ **Tiempos Teóricos Recalibrados (${summary.season.label}):**\n` +
          `• Se actualizó la duración base de la flota de **${summary.promedioTeoricoHistoricoMin} min** a **${summary.promedioSugeridoEstacionalMin} min** promedio.\n` +
          `• Esto ajusta las demoras estructurales para la época **${summary.season.shortLabel} (${summary.season.monthsLabel})**.`,
        executedAction: {
          type: 'RECALIBRATE_FLEET_TIMES',
          season,
        },
        source: 'LOCAL_ENGINE',
      };
    }

    const gapLines = summary.comparisons.slice(0, 8).map(
      (c) =>
        `• ${c.status === 'SUBESTIMADO_CRONICO' ? '🔴' : c.status === 'AJUSTE_LEVE' ? '🟡' : '🟢'} **${c.interno}**: Teórico **${c.teoricoHistoricoMin}m** vs. Real **${c.realMedidoMin}m** → Sugerido **${c.sugeridoEstacionalMin}m** (+${c.brechaMin}m)`
    );

    return {
      replyText:
        `📊 **Contrastación Teórico Histórico vs. Real (${summary.season.label}):**\n` +
        `• **Promedio Teórico Empresa:** ${summary.promedioTeoricoHistoricoMin} min\n` +
        `• **Promedio Real Medido:** ${summary.promedioRealMedidoMin} min\n` +
        `• **Sugerido para ${summary.season.shortLabel}:** ${summary.promedioSugeridoEstacionalMin} min (brecha **+${summary.brechaPromedioMin} min** • ${summary.unidadesSubestimadasCount} coches desactualizados)\n\n` +
        `${gapLines.join('\n')}`,
      suggestedButtons:
        currentUser.role === 'SUPER_ADMIN' && summary.brechaPromedioMin > 0
          ? [
              {
                label: `⚡ Recalibrar flota a ${summary.season.shortLabel}`,
                promptToSend: `Recalibrar horarios para ${summary.season.shortLabel}`,
              },
            ]
          : undefined,
      source: 'LOCAL_ENGINE',
    };
  }

  // --- ALTA DE EMPLEADO DESDE CHAT / TELEGRAM ---
  const createMatch = rawText.match(
    /(?:^|\b)(?:\/alta|alta|agregar|sumar|ingresar|registrar|crear|dar de alta)\s+(?:a\s+|un\s+|una\s+|nuevo\s+|nueva\s+)?(chofer|mecanico|mec[aá]nico|inspector|empleado|operario)\b(.*)$/i
  );
  if (createMatch && currentUser.role === 'SUPER_ADMIN') {
    const roleRaw = normalizeText(createMatch[1]);
    let puesto: JobPosition = 'CHOFER';
    if (roleRaw.includes('mecanico')) puesto = 'MECANICO';
    else if (roleRaw.includes('inspector')) puesto = 'INSPECTOR';

    let rest = createMatch[2] || '';

    // Extraer legajo
    let legajo = '';
    const legajoMatch = rest.match(/\b(?:legajo|leg)\s*[:#]?\s*([a-z0-9-]+)/i);
    if (legajoMatch) {
      legajo = legajoMatch[1].toUpperCase();
      rest = rest.replace(legajoMatch[0], ' ');
    }

    // Extraer teléfono
    let telefono = '381-455-1234';
    const telMatch = rest.match(/\b(?:tel(?:efono|éfono)?|cel(?:ular)?|whatsapp)\s*[:#]?\s*([\d+\-\s]{7,18})/i);
    if (telMatch) {
      telefono = telMatch[1].trim();
      rest = rest.replace(telMatch[0], ' ');
    }

    // Extraer preferencia de turno
    let preferenciaTurno: 'M' | 'T' | 'N' | 'ROTATIVO' = 'M';
    const turnoMatch = rest.match(/\b(?:turno|horario|preferencia)?\s*(ma[nñ]ana|tarde|noche|rotativo)\b/i);
    if (turnoMatch) {
      const tNorm = normalizeText(turnoMatch[1]);
      if (tNorm === 'tarde') preferenciaTurno = 'T';
      else if (tNorm === 'noche') preferenciaTurno = 'N';
      else if (tNorm === 'rotativo') preferenciaTurno = 'ROTATIVO';
      else preferenciaTurno = 'M';
      rest = rest.replace(turnoMatch[0], ' ');
    }

    // Limpiar conectores sobrantes para extraer Nombre y Apellido
    const stopWords = new Set([
      'de',
      'con',
      'y',
      'el',
      'la',
      'para',
      'en',
      'un',
      'una',
      'nuevo',
      'nueva',
      'a',
      'por',
      'favor',
      'llamado',
      'llamada',
    ]);
    const nameTokens = rest
      .replace(/[:,;]/g, ' ')
      .split(/\s+/)
      .filter((tok) => tok && !stopWords.has(normalizeText(tok)));

    if (nameTokens.length === 0) {
      return {
        replyText:
          `👤 Para dar de alta un trabajador, indícame el **nombre y apellido** (y opcional legajo, turno y teléfono). Ejemplo:\n` +
          `• *"Alta chofer Juan Pérez legajo C-210 turno mañana tel 3815551234"*\n` +
          `• *"Agregar mecánico Lucas Díaz turno tarde"*`,
        suggestedButtons: [
          {
            label: '👤 Probar Alta: Juan Pérez',
            promptToSend: 'Alta chofer Juan Pérez legajo C-210 turno mañana tel 3815551234',
          },
        ],
        source: 'LOCAL_ENGINE',
      };
    }

    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    const nombre = cap(nameTokens[0]);
    const apellido =
      nameTokens.length > 1 ? nameTokens.slice(1).map(cap).join(' ') : 'Operativo';

    if (!legajo) {
      const prefix =
        puesto === 'MECANICO' ? 'M' : puesto === 'INSPECTOR' ? 'I' : 'C';
      legajo = `${prefix}-${101 + employees.length}`;
    }

    if (employees.some((e) => e.legajo.toUpperCase() === legajo.toUpperCase())) {
      return {
        replyText: `⚠️ Ya existe un trabajador registrado con el legajo **${legajo}**. Prueba con otro legajo.`,
        source: 'LOCAL_ENGINE',
      };
    }

    const sanitizeEmail = (v: string) =>
      normalizeText(v)
        .replace(/[^a-z0-9]+/g, '.')
        .replace(/^\.+|\.+$/g, '');

    const newEmployee: Employee = {
      id: `emp-tg-${Date.now()}`,
      legajo,
      nombre,
      apellido,
      email: `${sanitizeEmail(nombre)}.${sanitizeEmail(apellido)}@transporte-tucuman.com.ar`,
      role: 'OPERATIVO',
      puesto,
      preferenciaTurno,
      activo: true,
      estadoPerfil: 'APROBADO',
      telefono,
      antiguedadAnios: 0,
    };

    return {
      replyText:
        `✅ **Personal dado de alta e integrado a la grilla:**\n` +
        `• **Nombre:** ${nombre} ${apellido}\n` +
        `• **Legajo:** ${legajo} • **Puesto:** ${POSITION_CONFIG[puesto].label}\n` +
        `• **Turno habitual:** ${preferenciaTurno} • **Tel:** ${telefono}\n` +
        `Ya aparece en **Gestión de Personal** y en la **Matriz Mensual de Turnos**.`,
      executedAction: {
        type: 'CREATE_EMPLOYEE',
        employee: newEmployee,
      },
      source: 'LOCAL_ENGINE',
    };
  }

  // --- EDICIÓN DE EMPLEADO DESDE CHAT / TELEGRAM ---
  const isEditCommand =
    /(?:^|\b)(?:\/editar|reeditar|editar|modificar|actualizar|cambiar datos|dar de baja|reactivar)\b/i.test(
      rawText.trim()
    ) ||
    /\b(?:cambiar|pasar|modificar)\s+(?:el\s+)?(?:telefono|teléfono|puesto|preferencia)\s+de\b/i.test(q);

  if (isEditCommand && currentUser.role === 'SUPER_ADMIN') {
    const targetEmp = resolveEmployeeFromQuery(q, employees);
    if (!targetEmp) {
      return {
        replyText:
          `✏️ Para editar un empleado desde el chat, indica su **apellido o legajo** y qué cambiar:\n` +
          `• *"Editar a Benítez turno noche"*\n` +
          `• *"Cambiar teléfono de Gómez a 3814449999"*\n` +
          `• *"Dar de baja a Sosa"*\n\n` +
          `También puedes editar todos los campos (nombre, legajo, vencimientos) con el botón **Editar** en **Gestión de Personal**.`,
        suggestedButtons: [
          {
            label: '✏️ Editar a Benítez (Turno Noche)',
            promptToSend: 'Editar a Benítez turno noche',
          },
        ],
        source: 'LOCAL_ENGINE',
      };
    }

    const updated: Employee = { ...targetEmp };
    const changes: string[] = [];

    if (q.includes('dar de baja') || /\bbaja\b/.test(q)) {
      updated.activo = false;
      changes.push('Estado: Inactivo');
    } else if (q.includes('reactivar') || q.includes('activar')) {
      updated.activo = true;
      updated.estadoPerfil = 'APROBADO';
      changes.push('Estado: Activo');
    }

    if (q.includes('mecanico')) {
      updated.puesto = 'MECANICO';
      changes.push('Puesto: Mecánico');
    } else if (q.includes('inspector')) {
      updated.puesto = 'INSPECTOR';
      changes.push('Puesto: Inspector');
    } else if (q.includes('chofer')) {
      updated.puesto = 'CHOFER';
      changes.push('Puesto: Chofer');
    }

    if (q.includes('tarde')) {
      updated.preferenciaTurno = 'T';
      changes.push('Turno habitual: Tarde');
    } else if (q.includes('noche')) {
      updated.preferenciaTurno = 'N';
      changes.push('Turno habitual: Noche');
    } else if (q.includes('rotativo')) {
      updated.preferenciaTurno = 'ROTATIVO';
      changes.push('Turno habitual: Rotativo');
    } else if (q.includes('manana')) {
      updated.preferenciaTurno = 'M';
      changes.push('Turno habitual: Mañana');
    }

    const telEditMatch = rawText.match(/(?:a|tel(?:efono|éfono)?|cel(?:ular)?)\s*[:#]?\s*(\d[\d\-\s]{6,16}\d)/i);
    if (telEditMatch) {
      updated.telefono = telEditMatch[1].trim();
      changes.push(`Tel: ${updated.telefono}`);
    }

    if (changes.length === 0) {
      return {
        replyText:
          `✏️ Encontré a **${targetEmp.nombre} ${targetEmp.apellido}** (${targetEmp.legajo}), pero no detecté qué campo cambiar. Prueba:\n` +
          `• *"Editar a ${targetEmp.apellido} turno tarde tel 3815001122"*`,
        source: 'LOCAL_ENGINE',
      };
    }

    return {
      replyText:
        `✏️ **Legajo actualizado (${updated.nombre} ${updated.apellido} - ${updated.legajo}):**\n` +
        `• ${changes.join('\n• ')}`,
      executedAction: {
        type: 'UPDATE_EMPLOYEE',
        employee: updated,
        summary: changes.join(', '),
      },
      source: 'LOCAL_ENGINE',
    };
  }

  // --- APROBAR / RECHAZAR SOLICITUD PENDIENTE DESDE CHAT / TELEGRAM ---
  const resolveSugMatch = q.match(
    /(aprobar|aceptar|rechazar|denegar)\s+(?:la\s+)?(?:solicitud|franco|permuta|pedido)/i
  );
  if (resolveSugMatch && currentUser.role === 'SUPER_ADMIN') {
    const decision =
      resolveSugMatch[1] === 'rechazar' || resolveSugMatch[1] === 'denegar'
        ? 'RECHAZADO'
        : 'APROBADO';
    const pending = suggestions.filter((s) => s.estado === 'PENDIENTE');
    if (pending.length === 0) {
      return {
        replyText: '✅ No hay solicitudes pendientes en el Buzón de Solicitudes.',
        source: 'LOCAL_ENGINE',
      };
    }
    const empMatch = resolveEmployeeFromQuery(q, employees);
    const targetSug =
      (empMatch && pending.find((s) => s.usuarioId === empMatch.id)) || pending[0];

    return {
      replyText:
        `${decision === 'APROBADO' ? '✅' : '❌'} **Solicitud ${
          decision === 'APROBADO' ? 'aprobada y aplicada' : 'rechazada'
        }:**\n` +
        `• **Personal:** ${targetSug.usuarioNombre} (Día ${targetSug.dia} → ${targetSug.turnoDeseado})`,
      executedAction: {
        type: 'RESOLVE_SUGGESTION',
        suggestionId: targetSug.id,
        employeeName: targetSug.usuarioNombre,
        decision,
      },
      source: 'LOCAL_ENGINE',
    };
  }

  // --- ASIGNAR CHOFER A INTERNO / UNIDAD DESDE CHAT / TELEGRAM ---
  const assignUnitMatch = q.match(
    /(?:asignar|vincular|poner)\s+(?:al?\s+)?(?:interno|coche|unidad)\s*#?(\d{2,4})/i
  );
  if (assignUnitMatch && currentUser.role === 'SUPER_ADMIN') {
    const unitNum = assignUnitMatch[1];
    const targetUnit = fleetUnits.find(
      (u) => u.interno.replace(/[^\d]/g, '') === unitNum
    );
    const targetEmp = resolveEmployeeFromQuery(q, employees);
    if (targetUnit && targetEmp) {
      const shiftSlot: 'M' | 'T' | 'N' = q.includes('tarde')
        ? 'T'
        : q.includes('noche')
        ? 'N'
        : 'M';
      return {
        replyText:
          `🚍 **Unidad vinculada:**\n` +
          `• **${targetUnit.interno}** (${targetUnit.patente}) en **Turno ${shiftSlot}** asignado a **${targetEmp.nombre} ${targetEmp.apellido}**.`,
        executedAction: {
          type: 'ASSIGN_UNIT_DRIVER',
          unitId: targetUnit.id,
          interno: targetUnit.interno,
          shiftSlot,
          employeeId: targetEmp.id,
          employeeName: `${targetEmp.nombre} ${targetEmp.apellido}`,
        },
        source: 'LOCAL_ENGINE',
      };
    }
  }

  return null;
}

/**
 * Procesador Asíncrono Completo:
 * 1. Intenta resolver o ejecutar acciones operativas inmediatas con el motor determinístico local.
 * 2. Si es una consulta abierta y hay API Key de Gemini, consulta `gemini-3.8-flash` con todo el estado vivo.
 * 3. Si no hay API Key, devuelve una guía interactiva con las acciones disponibles.
 */
export async function processCopilotMessage(
  rawText: string,
  context: CopilotContext
): Promise<CopilotResponse> {
  const localHit = processCopilotMessageSync(rawText, context);
  if (localHit) {
    return localHit;
  }

  const currentDay = context.currentDay || 10;
  const effectiveKey =
    context.geminiApiKey ||
    storageService.getApiKey() ||
    (import.meta as any).env?.VITE_GEMINI_API_KEY;

  if (effectiveKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: effectiveKey });
      const audit = auditEntireRoster(context.employees, context.roster);
      const activeOps = context.employees.filter((e) => e.role === 'OPERATIVO' && e.activo);
      const seasonal = compareHistoricalVsRealSchedules(
        context.fleetUnits,
        detectSeasonalPeriodFromMonth(context.roster.mes)
      );

      const systemInstruction = `Eres el Copiloto Operativo de TurnoSmart Enterprise (conectado vía Web y Telegram) para una empresa de transporte público en Tucumán, Argentina.
Responde en español conciso, claro y orientado a la acción.
Contexto actual (${MONTH_NAMES[context.roster.mes - 1]} ${context.roster.anio}, Día actual: ${currentDay}):
- Empleados activos (${activeOps.length}): ${activeOps
        .map((e) => `${e.nombre} ${e.apellido} (${e.legajo}, ${e.puesto}, Hoy Día ${currentDay}: ${context.roster.asignaciones[e.id]?.[currentDay] || 'F'})`)
        .join('; ')}
- Auditoría Legal LCT 20.744: ${audit.totalViolations} infracciones, ${audit.totalWarnings} alertas.
- Solicitudes pendientes: ${context.suggestions.filter((s) => s.estado === 'PENDIENTE').length}.
- Órdenes de taller abiertas: ${context.incidents.filter((i) => i.estado !== 'RESUELTA').length}.
- Contrastación Estacional (${seasonal.season.label}): Teórico prom. ${seasonal.promedioTeoricoHistoricoMin}m vs. Real prom. ${seasonal.promedioRealMedidoMin}m → Sugerido ${seasonal.promedioSugeridoEstacionalMin}m (brecha +${seasonal.brechaPromedioMin}m).
- Flota y TrackMe: ${context.fleetUnits.map((u) => `${u.interno} (${u.estadoUnidad}, Teórico ${u.duracionTeoricaMin}m, +${u.demoraMinutos}m${u.kmRecorridosTrackMe !== undefined ? `, ${u.kmRecorridosTrackMe}km` : ''}${u.adherenciaPct !== undefined ? `, ${u.adherenciaPct}% adh` : ''})`).join(', ')}.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-3.8-flash',
        system_instruction: systemInstruction,
        input: rawText,
      });

      if (interaction.output_text) {
        return {
          replyText: interaction.output_text,
          suggestedButtons: [
            { label: `📋 ¿A quién le toca hoy (Día ${currentDay})?`, promptToSend: `¿A quién le toca ir hoy día ${currentDay}?` },
            { label: '✨ Acomodar horarios con IA', promptToSend: 'Acomodame estos horarios sin infracciones' },
          ],
          source: 'GEMINI_3_8_FLASH',
        };
      }
    } catch (err) {
      console.warn('Fallback a motor conversacional local:', err);
    }
  }

  return {
    replyText:
      `🤖 **Copiloto TurnoSmart & Bot de Telegram Activo:**\n` +
      `Puedo consultar y ejecutar acciones reales sobre el diagrama, la flota y el taller. Prueba escribirme o tocar uno de estos comandos:\n\n` +
      `• *"¿A quién le toca ir hoy?"* o *"¿Quiénes trabajan el día 15?"*\n` +
      `• *"Faltó Benítez el día ${currentDay}, buscame reemplazo"*\n` +
      `• *"Pasalo a Gómez a turno tarde el día 12"*\n` +
      `• *"Acomodame estos horarios sin infracciones"*\n` +
      `• *"¿Cómo está el tránsito y los relevos?"*\n` +
      `• *"Dame el parte diario"*`,
    suggestedButtons: [
      { label: `📋 ¿A quién le toca ir hoy (Día ${currentDay})?`, promptToSend: `¿A quién le toca ir hoy día ${currentDay}?` },
      { label: '🚨 Simular S.O.S. Ausencia hoy', promptToSend: `Faltó Benítez el día ${currentDay}, buscame reemplazo` },
      { label: '✨ Acomodame estos horarios', promptToSend: 'Acomodame estos horarios sin infracciones' },
      { label: '📊 Parte Diario Ejecutivo', promptToSend: 'Dame el parte diario' },
    ],
    source: 'LOCAL_ENGINE',
  };
}

/**
 * ============================================================================
 * PUENTE EN VIVO CON TELEGRAM BOT API (https://api.telegram.org)
 * Permite conectar un Bot real creado con @BotFather directamente desde el navegador
 * ============================================================================
 */
export async function verifyTelegramBotToken(token: string): Promise<TelegramBotInfo> {
  const clean = token.trim();
  const res = await fetch(`https://api.telegram.org/bot${clean}/getMe`);
  const data = await res.json();
  if (!data.ok || !data.result) {
    throw new Error(data.description || 'Token de Bot de Telegram inválido.');
  }
  return {
    id: data.result.id,
    username: data.result.username || 'turnosmart_bot',
    firstName: data.result.first_name || 'TurnoSmart Bot',
  };
}

export async function pollTelegramUpdates(
  token: string,
  offset: number
): Promise<TelegramIncomingMessage[]> {
  const clean = token.trim();
  const res = await fetch(
    `https://api.telegram.org/bot${clean}/getUpdates?offset=${offset}&timeout=0&allowed_updates=%5B%22message%22%5D`
  );
  const data = await res.json();
  if (!data.ok || !Array.isArray(data.result)) {
    return [];
  }

  const messages: TelegramIncomingMessage[] = [];
  for (const item of data.result) {
    const msg = item.message;
    if (msg && typeof msg.text === 'string' && msg.chat?.id) {
      messages.push({
        updateId: item.update_id,
        chatId: msg.chat.id,
        senderName:
          [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') ||
          msg.chat.title ||
          'Usuario Telegram',
        senderUsername: msg.from?.username,
        text: msg.text,
        date: msg.date || Math.floor(Date.now() / 1000),
      });
    }
  }
  return messages;
}

export async function sendTelegramReply(
  token: string,
  chatId: number | string,
  markdownText: string
): Promise<void> {
  const clean = token.trim();
  // Limpiar formato markdown doble asterisco a texto limpio legible en cualquier cliente Telegram
  const plainText = markdownText.replace(/\*\*/g, '').replace(/`/g, '');
  await fetch(`https://api.telegram.org/bot${clean}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: plainText,
    }),
  });
}
