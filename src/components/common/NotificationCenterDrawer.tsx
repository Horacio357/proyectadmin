import React from 'react';
import {
  Bell,
  X,
  AlertTriangle,
  FileWarning,
  Wrench,
  Calendar,
  ShieldAlert,
  Clock,
  ChevronRight,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import {
  Employee,
  FleetUnit,
  MechanicalIncident,
  RosterAuditSummary,
  SuggestionRequest,
} from '../../types';
import { getEmployeeDocumentSummary } from '../../services/legalEngine';
import { NavTabId } from '../layout/Navbar';

export interface ActivityLogEntry {
  id: string;
  message: string;
  timestamp: string;
}

interface NotificationCenterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  employees: Employee[];
  fleetUnits: FleetUnit[];
  incidents: MechanicalIncident[];
  suggestions: SuggestionRequest[];
  auditSummary: RosterAuditSummary;
  activityLog: ActivityLogEntry[];
  onClearActivityLog: () => void;
  onNavigateTab: (tab: NavTabId) => void;
  onSelectEmployee360: (emp: Employee) => void;
}

export const NotificationCenterDrawer: React.FC<NotificationCenterDrawerProps> = ({
  isOpen,
  onClose,
  employees,
  fleetUnits,
  incidents,
  suggestions,
  auditSummary,
  activityLog,
  onClearActivityLog,
  onNavigateTab,
  onSelectEmployee360,
}) => {
  if (!isOpen) return null;

  const delayedUnits = fleetUnits.filter(
    (u) => u.demoraMinutos >= 10 && u.estadoUnidad !== 'EN_TALLER'
  );
  const openIncidents = incidents.filter((i) => i.estado !== 'RESUELTA');
  const pendingSuggestions = suggestions.filter((s) => s.estado === 'PENDIENTE');

  const employeesWithDocAlerts = employees
    .filter((e) => e.role === 'OPERATIVO' && e.activo)
    .map((emp) => ({
      employee: emp,
      summary: getEmployeeDocumentSummary(emp),
    }))
    .filter((item) => item.summary.worstState !== 'VIGENTE');

  const totalActiveAlerts =
    delayedUnits.length +
    employeesWithDocAlerts.length +
    openIncidents.length +
    pendingSuggestions.length +
    (auditSummary.totalViolations > 0 ? 1 : 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[73] flex justify-end bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-xs animate-backdrop"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200/90 dark:border-slate-800 h-full overflow-y-auto shadow-2xl p-5 flex flex-col justify-between gap-4 animate-modal-panel text-xs"
      >
        <div className="space-y-4">
          {/* Cabecera */}
          <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <span className="p-2 rounded-xl bg-sky-50 dark:bg-sky-950 border border-sky-200 dark:border-sky-800">
                <Bell className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              </span>
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Centro de Alertas & Bitácora</span>
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black tabular-nums">
                    {totalActiveAlerts}
                  </span>
                </h2>
                <p className="text-[11px] text-slate-500">
                  Avisos operativos accionables en 1 clic
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 1. Alertas Activas Accionables */}
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Alertas Operativas Activas ({totalActiveAlerts})
            </h3>

            {totalActiveAlerts === 0 ? (
              <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 text-center space-y-1">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
                <p className="font-bold text-emerald-900 dark:text-emerald-200">
                  Operación 100% Normalizada
                </p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  Sin unidades demoradas, sin infracciones legales y sin solicitudes pendientes.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {/* Unidades con demora en ruta */}
                {delayedUnits.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab('fleet');
                    }}
                    className="w-full p-3 rounded-2xl bg-rose-50/80 hover:bg-rose-100/80 dark:bg-rose-950/35 dark:hover:bg-rose-950/55 border border-rose-200 dark:border-rose-800/70 flex items-center justify-between gap-2 text-left transition-all"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold text-rose-950 dark:text-rose-200">
                          {u.interno} • Demora Crítica +{u.demoraMinutos} min
                        </p>
                        <p className="text-[11px] text-rose-800 dark:text-rose-300">
                          Riesgo de atraso en relevo de {u.horarioRelevoTeoricoM_T} hs ({u.cabeceraRelevo})
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-rose-500 shrink-0" />
                  </button>
                ))}

                {/* Documentación / Licencias Vencidas o Por Vencer */}
                {employeesWithDocAlerts.map(({ employee, summary }) => (
                  <button
                    key={employee.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectEmployee360(employee);
                    }}
                    className={`w-full p-3 rounded-2xl border flex items-center justify-between gap-2 text-left transition-all ${
                      summary.worstState === 'VENCIDO'
                        ? 'bg-rose-50/70 hover:bg-rose-100/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                        : 'bg-amber-50/70 hover:bg-amber-100/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <FileWarning
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          summary.worstState === 'VENCIDO' ? 'text-rose-600' : 'text-amber-600'
                        }`}
                      />
                      <div>
                        <p className="font-extrabold text-slate-900 dark:text-white">
                          {employee.nombre} {employee.apellido} ({employee.legajo})
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          {summary.worstState === 'VENCIDO'
                            ? `${summary.expiredCount} habilitación vencida • Clic para abrir Ficha 360° y renovar`
                            : `${summary.expiringSoonCount} habilitación vence en ≤15 días • Clic para ver Ficha 360°`}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}

                {/* Infracciones Legales LCT */}
                {auditSummary.totalViolations > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab('audit');
                    }}
                    className="w-full p-3 rounded-2xl bg-rose-50/70 hover:bg-rose-100/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-left transition-all"
                  >
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold text-slate-900 dark:text-white">
                          {auditSummary.totalViolations} Infracciones Legales en el Diagrama
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          Ver detalle de Art. 197 LCT / Ley 11.544 y corregir con IA
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                )}

                {/* Órdenes de Taller */}
                {openIncidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab('fleet');
                    }}
                    className="w-full p-3 rounded-2xl bg-amber-50/60 hover:bg-amber-100/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/70 flex items-center justify-between gap-2 text-left transition-all"
                  >
                    <div className="flex items-start gap-2.5">
                      <Wrench className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold text-slate-900 dark:text-white">
                          Taller: {inc.interno} ({inc.estado === 'EN_REPARACION' ? 'En Fosa' : 'Orden Abierta'})
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[260px]">
                          {inc.descripcion}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}

                {/* Solicitudes Pendientes */}
                {pendingSuggestions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab('requests');
                    }}
                    className="w-full p-3 rounded-2xl bg-sky-50/70 hover:bg-sky-100/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 flex items-center justify-between gap-2 text-left transition-all"
                  >
                    <div className="flex items-start gap-2.5">
                      <Calendar className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-extrabold text-slate-900 dark:text-white">
                          {pendingSuggestions.length} Solicitud(es) en Buzón Operativo
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          Pedidos de franco o permuta 1 a 1 aguardando resolución
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 2. Bitácora de Actividad Reciente de la Sesión */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Bitácora de Actividad Reciente ({activityLog.length})</span>
              </h3>
              {activityLog.length > 0 && (
                <button
                  type="button"
                  onClick={onClearActivityLog}
                  className="text-[11px] text-slate-400 hover:text-rose-600 flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Limpiar</span>
                </button>
              )}
            </div>

            {activityLog.length === 0 ? (
              <p className="text-[11px] text-slate-400 italic">
                Las acciones que realices (cambios de turno, S.O.S., altas de taller) quedarán registradas aquí.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {activityLog.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 flex items-start justify-between gap-2 text-[11px]"
                  >
                    <span className="text-slate-700 dark:text-slate-200 leading-snug">
                      {entry.message}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {entry.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold"
          >
            Cerrar Panel
          </button>
        </div>
      </div>
    </div>
  );
};
