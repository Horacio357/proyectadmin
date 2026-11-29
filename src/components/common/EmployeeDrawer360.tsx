import React, { useRef } from 'react';
import {
  X,
  Phone,
  Mail,
  Bus,
  Wrench,
  ShieldCheck,
  Clock,
  FileCheck2,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Award,
  MessageSquare,
  Camera,
} from 'lucide-react';
import {
  Employee,
  FleetUnit,
  MonthlyRoster,
  ShiftCode,
} from '../../types';
import {
  DAY_NAMES_SHORT,
  getDayOfWeek,
  getDaysInMonth,
  MONTH_NAMES,
  POSITION_CONFIG,
  SHIFTS,
} from '../../data/constants';
import {
  auditEmployeeRoster,
  getEmployeeDocumentSummary,
  getRequiredFrancos,
} from '../../services/legalEngine';
import { processAvatarFile } from '../../services/avatarHelper';

interface EmployeeDrawer360Props {
  employee: Employee | null;
  onClose: () => void;
  roster: MonthlyRoster;
  fleetUnits: FleetUnit[];
  onUpdateEmployee: (updated: Employee) => void;
  onUpdateShift: (employeeId: string, day: number, newShift: ShiftCode) => void;
  onAssignUnitToDriver?: (unitId: string, shiftSlot: 'M' | 'T' | 'N', employeeId: string) => void;
}

export const EmployeeDrawer360: React.FC<EmployeeDrawer360Props> = ({
  employee,
  onClose,
  roster,
  fleetUnits,
  onUpdateEmployee,
  onUpdateShift,
  onAssignUnitToDriver,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!employee) return null;

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await processAvatarFile(file);
      onUpdateEmployee({
        ...employee,
        avatarUrl: dataUrl,
      });
    } catch (err) {
      console.error('Error al procesar avatar:', err);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const posConfig = POSITION_CONFIG[employee.puesto];
  const daysInMonth = getDaysInMonth(roster.anio, roster.mes);
  const requiredFrancos = getRequiredFrancos(daysInMonth);
  const userAssignments = roster.asignaciones[employee.id] || {};
  const compliance = auditEmployeeRoster(employee, userAssignments, roster.anio, roster.mes);
  const docSummary = getEmployeeDocumentSummary(employee);

  const assignedUnit = fleetUnits.find(
    (u) =>
      u.choferTurnoMId === employee.id ||
      u.choferTurnoTId === employee.id ||
      u.choferTurnoNId === employee.id
  );

  const cleanPhone = (employee.telefono || '3814551234').replace(/[^0-9]/g, '');

  const handleRenewAllDocs = () => {
    const renewedDocs = (employee.documentacion || []).map((d) => ({
      ...d,
      fechaVencimiento: '2027-11-27',
      renovacionEnTramite: false,
    }));
    onUpdateEmployee({
      ...employee,
      documentacion: renewedDocs,
    });
  };

  const cycleShift = (current: ShiftCode): ShiftCode => {
    const order: ShiftCode[] = ['M', 'T', 'N', 'F', 'V', 'L'];
    const idx = order.indexOf(current);
    return order[(idx + 1) % order.length];
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[72] flex justify-end bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-xs animate-backdrop"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white dark:bg-slate-900 border-l border-slate-200/90 dark:border-slate-800 h-full overflow-y-auto shadow-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 animate-modal-panel text-xs"
      >
        <div className="space-y-5">
          {/* Cabecera Ficha 360° */}
          <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3.5">
              <div className="relative group shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
                {employee.avatarUrl ? (
                  <img
                    src={employee.avatarUrl}
                    alt={`${employee.nombre} ${employee.apellido}`}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-14 h-14 rounded-2xl object-cover border-2 border-sky-400 shadow-md cursor-pointer"
                    title="Clic para cambiar foto de perfil"
                  />
                ) : (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    title="Clic para subir foto de perfil"
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center font-extrabold text-xl text-white shadow-md cursor-pointer ${
                      employee.puesto === 'CHOFER'
                        ? 'bg-gradient-to-br from-sky-500 to-blue-600'
                        : employee.puesto === 'MECANICO'
                        ? 'bg-gradient-to-br from-amber-500 to-orange-600'
                        : 'bg-gradient-to-br from-emerald-500 to-teal-600'
                    }`}
                  >
                    {employee.nombre.charAt(0)}
                    {employee.apellido.charAt(0)}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Cambiar foto de perfil"
                  className="absolute -bottom-1 -right-1 p-1 rounded-lg bg-slate-900 hover:bg-sky-600 text-white border border-white dark:border-slate-900 shadow-xs"
                >
                  <Camera className="w-3 h-3" />
                </button>
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                    Ficha 360° Operativa
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${posConfig.badgeClass}`}>
                    {posConfig.label}
                  </span>
                </div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white mt-1">
                  {employee.nombre} {employee.apellido}
                </h2>
                <p className="text-slate-500 dark:text-slate-400 text-[11px]">
                  Legajo <strong className="font-mono text-slate-800 dark:text-slate-200">{employee.legajo}</strong> • Antigüedad: <strong>{employee.antiguedadAnios} años</strong> •{' '}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-sky-600 dark:text-sky-400 font-bold hover:underline"
                  >
                    {employee.avatarUrl ? 'Cambiar foto' : 'Subir foto'}
                  </button>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
              title="Cerrar Ficha 360°"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Botones de Contacto Rápido y Preferencia */}
          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={`tel:${cleanPhone}`}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold transition-all"
            >
              <Phone className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Llamar ({employee.telefono || '381-455-1234'})</span>
            </a>
            <a
              href={`https://wa.me/549${cleanPhone}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold transition-all"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>WhatsApp Tráfico</span>
            </a>
          </div>

          {/* KPIs de Cumplimiento Mensual */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 block">Horas Mes</span>
              <span className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
                {compliance.totalHorasMes} hs
              </span>
              <span className="text-[10px] text-slate-400 block">Jornada 8h</span>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 block">Francos</span>
              <span
                className={`text-lg font-black tabular-nums ${
                  compliance.totalFrancos >= requiredFrancos
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {compliance.totalFrancos} / {requiredFrancos}
              </span>
              <span className="text-[10px] text-slate-400 block">Mín. CCT UTA</span>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
              <span className="text-[11px] text-slate-500 block">Racha Máx.</span>
              <span
                className={`text-lg font-black tabular-nums ${
                  compliance.maxConsecutiveWorkDays <= 6
                    ? 'text-slate-900 dark:text-white'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {compliance.maxConsecutiveWorkDays} días
              </span>
              <span className="text-[10px] text-slate-400 block">Máx. 6 cont.</span>
            </div>
          </div>

          {/* Preferencia de Turno & Unidad Vinculada */}
          <div className="p-3.5 rounded-2xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Preferencia de Turno:</span>
              </span>
              <select
                value={employee.preferenciaTurno}
                onChange={(e) =>
                  onUpdateEmployee({
                    ...employee,
                    preferenciaTurno: e.target.value as Employee['preferenciaTurno'],
                  })
                }
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 font-bold text-sky-700 dark:text-sky-300"
              >
                <option value="M">☀️ Mañana (06:00 - 14:00)</option>
                <option value="T">🌤️ Tarde (14:00 - 22:00)</option>
                <option value="N">🌙 Noche (22:00 - 06:00)</option>
                <option value="ROTATIVO">🔄 Rotativo Semanal</option>
              </select>
            </div>

            {employee.puesto === 'CHOFER' && (
              <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Bus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Unidad / Coche Titular:</span>
                </span>
                {onAssignUnitToDriver ? (
                  <select
                    value={assignedUnit?.id || ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        const slot =
                          employee.preferenciaTurno === 'T'
                            ? 'T'
                            : employee.preferenciaTurno === 'N'
                            ? 'N'
                            : 'M';
                        onAssignUnitToDriver(e.target.value, slot, employee.id);
                      }
                    }}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 font-bold text-slate-800 dark:text-slate-200"
                  >
                    <option value="">Sin coche fijo asignado</option>
                    {fleetUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.interno} ({u.patente})
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="font-extrabold text-slate-900 dark:text-white">
                    {assignedUnit ? `${assignedUnit.interno} (${assignedUnit.patente})` : 'Rotativo'}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Estado de Documentación y Licencias Habilitantes */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Documentación & Licencias Habilitantes</span>
              </h3>
              {docSummary.worstState !== 'VIGENTE' && (
                <button
                  type="button"
                  onClick={handleRenewAllDocs}
                  className="px-2.5 py-1 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold shadow-xs transition-all active:scale-95"
                >
                  Renovar +1 Año
                </button>
              )}
            </div>

            <div className="space-y-2">
              {docSummary.evaluated.map((doc) => (
                <div
                  key={doc.id}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                    doc.estado === 'VENCIDO'
                      ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                      : doc.estado === 'POR_VENCER'
                      ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200/70 dark:border-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{doc.titulo}</p>
                    <p className="text-[10px] text-slate-500">
                      N° {doc.numeroDocumento} • Vence: <strong>{doc.fechaVencimiento}</strong>
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                      doc.estado === 'VENCIDO'
                        ? 'bg-rose-600 text-white'
                        : doc.estado === 'POR_VENCER'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {doc.estado === 'VENCIDO'
                      ? 'VENCIDA'
                      : doc.estado === 'POR_VENCER'
                      ? `VENCE EN ${doc.diasRestantes}D`
                      : 'VIGENTE'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Alertas Legales del Empleado en el Mes */}
          {compliance.alerts.length > 0 ? (
            <div className="p-3.5 rounded-2xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 space-y-2">
              <div className="font-extrabold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>Observaciones Legales Activas ({compliance.alerts.length})</span>
              </div>
              {compliance.alerts.map((al) => (
                <div key={al.id} className="text-[11px] text-rose-900 dark:text-rose-200 pl-2 border-l-2 border-rose-500">
                  <strong>{al.title}:</strong> {al.message}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-3 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>100% Conforme con Ley 11.544 y Art. 197 LCT en {MONTH_NAMES[roster.mes - 1]}</span>
            </div>
          )}

          {/* Mini-Grilla Interactiva del Mes (Clic para rotar turno) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>
                  Turnos de {MONTH_NAMES[roster.mes - 1]} {roster.anio} (Clic para cambiar)
                </span>
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                const sh = userAssignments[day] || 'F';
                const shDef = SHIFTS[sh] || SHIFTS.F;
                const dow = getDayOfWeek(roster.anio, roster.mes, day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => onUpdateShift(employee.id, day, cycleShift(sh))}
                    title={`Día ${day} (${DAY_NAMES_SHORT[dow]}): ${shDef.label}. Clic para rotar turno.`}
                    className={`p-1.5 rounded-xl border text-center transition-all hover:scale-105 active:scale-95 ${shDef.bgClass}`}
                  >
                    <span className="block text-[9px] opacity-75 font-semibold">
                      {DAY_NAMES_SHORT[dow]} {day}
                    </span>
                    <span className="block text-xs font-black mt-0.5">{sh}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-bold transition-all"
          >
            Cerrar Ficha 360°
          </button>
        </div>
      </div>
    </div>
  );
};
