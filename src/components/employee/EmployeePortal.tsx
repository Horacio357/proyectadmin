import React, { useState, useRef } from 'react';
import {
  Calendar,
  Clock,
  Send,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  CalendarDays,
  FileWarning,
  Bus,
  Wrench,
  AlertTriangle,
  FileCheck2,
  X,
  Camera,
} from 'lucide-react';
import {
  Employee,
  FleetUnit,
  IncidentPriority,
  MechanicalIncident,
  MechanicalSystemType,
  MonthlyRoster,
  SuggestionRequest,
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
import { SuggestionBoxModal } from './SuggestionBoxModal';

const SYSTEM_LABELS: Record<MechanicalSystemType, string> = {
  FRENOS_NEUMATICA: 'Frenos & Neumática',
  MOTOR_TEMPERATURA: 'Motor & Temperatura',
  PUERTAS_ACCESO: 'Puertas & Enclavamiento',
  TREN_DELANTERO_NEUMATICOS: 'Tren Delantero & Neumáticos',
  ELECTRICO_AIRE: 'Sistema Eléctrico & Aire Acond.',
};

interface EmployeePortalProps {
  currentUser: Employee;
  employees: Employee[];
  roster: MonthlyRoster;
  suggestions: SuggestionRequest[];
  fleetUnits?: FleetUnit[];
  incidents?: MechanicalIncident[];
  onSubmitRequest: (req: SuggestionRequest) => void;
  onUpdateEmployee?: (updated: Employee) => void;
  onCreateIncident?: (incident: MechanicalIncident) => void;
  onUpdateIncidentStatus?: (
    incidentId: string,
    newStatus: 'ABIERTA' | 'EN_REPARACION' | 'RESUELTA',
    mecanicoId?: string,
    notas?: string
  ) => void;
  onRequestDocumentRenewalFranco?: (docId: string, docTitle: string) => void;
  onConfirmRosterRead?: (employeeId: string) => void;
}

export const EmployeePortal: React.FC<EmployeePortalProps> = ({
  currentUser,
  employees,
  roster,
  suggestions,
  fleetUnits = [],
  incidents = [],
  onSubmitRequest,
  onUpdateEmployee,
  onCreateIncident,
  onUpdateIncidentStatus,
  onRequestDocumentRenewalFranco,
  onConfirmRosterRead,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showFaultModal, setShowFaultModal] = useState(false);
  const [showCredentialModal, setShowCredentialModal] = useState(false);
  const [calendarMobileView, setCalendarMobileView] = useState<'compact' | 'cards'>('compact');
  const [faultSystem, setFaultSystem] = useState<MechanicalSystemType>('FRENOS_NEUMATICA');
  const [faultPriority, setFaultPriority] = useState<IncidentPriority>('ALTA_FIN_VUELTA');
  const [faultDesc, setFaultDesc] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUpdateEmployee) return;
    try {
      const dataUrl = await processAvatarFile(file);
      onUpdateEmployee({
        ...currentUser,
        avatarUrl: dataUrl,
      });
    } catch (err) {
      console.error('Error al cargar foto de perfil:', err);
    } finally {
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const posConfig = POSITION_CONFIG[currentUser.puesto];
  const daysInMonth = getDaysInMonth(roster.anio, roster.mes);
  const requiredFrancos = getRequiredFrancos(daysInMonth);

  const userAssignments = roster.asignaciones[currentUser.id] || {};
  const compliance = auditEmployeeRoster(currentUser, userAssignments, roster.anio, roster.mes);
  const docSummary = getEmployeeDocumentSummary(currentUser);
  const urgentDocs = docSummary.evaluated.filter(
    (d) => d.estado === 'VENCIDO' || d.estado === 'POR_VENCER'
  );

  // Filtrar solicitudes enviadas por este usuario
  const userSuggestions = suggestions.filter((s) => s.usuarioId === currentUser.id);

  // Próximo turno
  const currentDay = 10;
  const nextShiftCode = userAssignments[currentDay] || 'M';
  const nextShiftDef = SHIFTS[nextShiftCode];

  // Unidad vinculada al chofer
  const assignedUnit =
    fleetUnits.find(
      (u) =>
        u.choferTurnoMId === currentUser.id ||
        u.choferTurnoTId === currentUser.id ||
        u.choferTurnoNId === currentUser.id
    ) || fleetUnits[0];

  const handleReportFaultSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateIncident || !assignedUnit || !faultDesc.trim()) return;

    const mechanic = employees.find(
      (emp) => emp.puesto === 'MECANICO' && emp.activo && emp.estadoPerfil === 'APROBADO'
    );

    onCreateIncident({
      id: `inc-${Date.now()}`,
      unitId: assignedUnit.id,
      interno: assignedUnit.interno,
      patente: assignedUnit.patente,
      reportadoPorId: currentUser.id,
      reportadoPorNombre: `${currentUser.nombre} ${currentUser.apellido}`,
      mecanicoAsignadoId: mechanic?.id,
      mecanicoAsignadoNombre: mechanic ? `${mechanic.nombre} ${mechanic.apellido}` : undefined,
      sistema: faultSystem,
      prioridad: faultPriority,
      descripcion: faultDesc.trim(),
      estado: 'ABIERTA',
      fechaReporte: new Date().toISOString(),
    });

    setFaultDesc('');
    setShowFaultModal(false);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">
      {/* Aviso de estado si el perfil está PENDIENTE o DENEGADO */}
      {currentUser.estadoPerfil !== 'APROBADO' && (
        <div
          className={`rounded-2xl p-4 border flex items-start gap-3 text-xs shadow-xs ${
            currentUser.estadoPerfil === 'PENDIENTE'
              ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200'
              : 'bg-rose-50/90 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
          }`}
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-sm">
              {currentUser.estadoPerfil === 'PENDIENTE'
                ? 'Perfil pendiente de homologación gerencial'
                : 'Perfil suspendido / denegado'}
            </p>
            <p className="mt-0.5 opacity-90">
              {currentUser.estadoPerfil === 'PENDIENTE'
                ? 'Tu legajo aguarda validación en "Gestión de Personal" antes de figurar activo en la grilla mensual.'
                : `Motivo registrado: ${currentUser.motivoRechazo || 'Documentación o habilitación pendiente.'}`}
            </p>
          </div>
        </div>
      )}

      {/* ALERTA DE DOCUMENTACIÓN / LICENCIAS EN EL DASHBOARD DEL TRABAJADOR (Chofer, Mecánico o Inspector) */}
      {urgentDocs.length > 0 && (
        <div
          className={`rounded-3xl p-4 sm:p-5 border shadow-card space-y-3 ${
            docSummary.worstState === 'VENCIDO'
              ? 'bg-rose-50/95 dark:bg-rose-950/35 border-rose-300 dark:border-rose-800 text-rose-950 dark:text-rose-100'
              : 'bg-amber-50/95 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-3">
              <span
                className={`p-2.5 rounded-2xl shrink-0 ${
                  docSummary.worstState === 'VENCIDO'
                    ? 'bg-rose-600 text-white'
                    : 'bg-amber-500 text-slate-950'
                }`}
              >
                <FileWarning className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold">
                  {docSummary.worstState === 'VENCIDO'
                    ? '🚨 Atención: Tienes documentación habilitante VENCIDA'
                    : '⚠️ Aviso Preventivo: Documentación próxima a vencer (≤ 15 días)'}
                </h2>
                <p className="text-xs opacity-90 mt-0.5">
                  Recuerda renovar tu documentación a tiempo para mantener tu habilitación activa en el diagrama de servicio.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {urgentDocs.map((doc) => (
              <div
                key={doc.id}
                className="p-3 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {doc.titulo}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        doc.estado === 'VENCIDO'
                          ? 'bg-rose-600 text-white'
                          : 'bg-amber-500 text-slate-950'
                      }`}
                    >
                      {doc.estado === 'VENCIDO'
                        ? `Vencido hace ${Math.abs(doc.diasRestantes)} días`
                        : `Vence en ${doc.diasRestantes} días`}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    N° {doc.numeroDocumento} • Vencimiento: <strong>{doc.fechaVencimiento}</strong>
                  </p>
                </div>

                {doc.renovacionEnTramite ? (
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold text-[11px] shrink-0">
                    ✓ Franco / Trámite Solicitado
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (onRequestDocumentRenewalFranco) {
                        onRequestDocumentRenewalFranco(doc.id, doc.titulo);
                      } else {
                        setIsModalOpen(true);
                      }
                    }}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-bold text-[11px] transition-all active:scale-95 shrink-0"
                  >
                    Pedir Franco para Renovar
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Banner de Bienvenida del Empleado */}
      <div className="bg-gradient-to-br from-white via-white to-sky-50/80 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-card relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
        <div className="flex items-center gap-3 sm:gap-4 z-10">
          <div className="relative group shrink-0">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarUpload}
              className="hidden"
            />
            {currentUser.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={`${currentUser.nombre} ${currentUser.apellido}`}
                onClick={() => avatarInputRef.current?.click()}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-white dark:border-slate-700 shadow-md cursor-pointer"
                title="Haz clic para cambiar tu foto de perfil"
              />
            ) : (
              <div
                onClick={() => avatarInputRef.current?.click()}
                title="Haz clic para subir tu foto de perfil"
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center font-extrabold text-xl sm:text-2xl text-white shadow-md cursor-pointer ${
                  currentUser.puesto === 'CHOFER'
                    ? 'bg-gradient-to-br from-sky-500 to-blue-600 shadow-sky-500/25'
                    : currentUser.puesto === 'MECANICO'
                    ? 'bg-gradient-to-br from-amber-500 to-orange-600 shadow-amber-500/25'
                    : 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-500/25'
                }`}
              >
                {currentUser.nombre.charAt(0)}
                {currentUser.apellido.charAt(0)}
              </div>
            )}

            {onUpdateEmployee && (
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                title="Subir o cambiar mi foto de perfil"
                className="absolute -bottom-1 -right-1 p-1.5 rounded-xl bg-slate-900 hover:bg-sky-600 text-white border-2 border-white dark:border-slate-900 shadow-sm transition-colors"
              >
                <Camera className="w-3 h-3" />
              </button>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {currentUser.nombre} {currentUser.apellido}
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${posConfig.badgeClass}`}>
                {posConfig.label}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Legajo: <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{currentUser.legajo}</span> •
              Antigüedad: <span className="tabular-nums font-medium">{currentUser.antiguedadAnios} años</span> •{' '}
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="text-sky-600 dark:text-sky-400 font-bold hover:underline"
              >
                {currentUser.avatarUrl ? 'Cambiar foto' : 'Subir foto de perfil'}
              </button>
            </p>
          </div>
        </div>

        {/* Botones de Acción del Trabajador (Grilla táctil en celular, fila en tablet/desktop) */}
        <div className="z-10 w-full md:w-auto grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCredentialModal(true)}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-extrabold shadow-sm transition-all active:scale-95"
            title="Exhibir Credencial Operativa Digital con QR para controles de ruta o cabecera"
          >
            <FileCheck2 className="w-4 h-4 text-sky-400" />
            <span>Mi Credencial QR</span>
          </button>

          {currentUser.puesto === 'CHOFER' && onCreateIncident && (
            <button
              type="button"
              onClick={() => setShowFaultModal(true)}
              className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-sm transition-all active:scale-95"
            >
              <Wrench className="w-4 h-4" />
              <span>Reportar Falla a Taller</span>
            </button>
          )}
          {onConfirmRosterRead && currentUser.estadoPerfil === 'APROBADO' && (
            roster.confirmacionesLectura?.[currentUser.id] ? (
              <span
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-extrabold"
                title={`Confirmado el ${new Date(roster.confirmacionesLectura[currentUser.id]).toLocaleString('es-AR')}`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Lectura Confirmada</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onConfirmRosterRead(currentUser.id)}
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm transition-all active:scale-95"
                title="Confirmar que recibiste y leíste tu diagrama de turnos del mes"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirmar Lectura del Mes</span>
              </button>
            )
          )}

          <button
            type="button"
            disabled={currentUser.estadoPerfil !== 'APROBADO'}
            onClick={() => setIsModalOpen(true)}
            title={
              currentUser.estadoPerfil !== 'APROBADO'
                ? 'Solo disponible para personal activo y homologado'
                : 'Enviar pedido de cambio, permuta 1 a 1 o franco'
            }
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md shadow-sky-600/20 hover:shadow-lg hover:shadow-sky-500/25 hover:-translate-y-px transition-all duration-200 active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:translate-y-0"
          >
            <Send className="w-4 h-4" />
            <span>Solicitar Cambio de Turno / Franco</span>
          </button>
        </div>

        <div className="absolute -right-12 -bottom-12 w-56 h-56 bg-sky-400/10 dark:bg-sky-500/5 rounded-full blur-2xl pointer-events-none" />
      </div>

      {/* Métricas y Estado Rápido */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Próximo Turno */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3.5 sm:p-4 rounded-2xl shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
            <span className="font-medium">Turno Día {currentDay}</span>
            <span className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-500/10">
              <Clock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`px-2 py-0.5 rounded-md text-xs font-black border ${nextShiftDef.badgeBg}`}>
              {nextShiftCode}
            </span>
            <div className="truncate">
              <span className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm block truncate">
                {nextShiftDef.label}
              </span>
              <span className="text-[10px] sm:text-[11px] text-slate-500 block truncate tabular-nums">{nextShiftDef.timeRange}</span>
            </div>
          </div>
        </div>

        {/* Francos Asignados */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3.5 sm:p-4 rounded-2xl shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
            <span className="font-medium">Francos del Mes</span>
            <span className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            </span>
          </div>
          <div className="flex items-baseline gap-1 tabular-nums">
            <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">{compliance.totalFrancos}</span>
            <span className="text-xs text-slate-500">/ {requiredFrancos} días</span>
          </div>
          <span
            className={`text-[10px] font-semibold block truncate mt-0.5 ${
              compliance.totalFrancos >= requiredFrancos
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {compliance.totalFrancos >= requiredFrancos
              ? 'Garantizados por ley'
              : `Faltan ${requiredFrancos - compliance.totalFrancos} franco(s)`}
          </span>
        </div>

        {/* Horas Totales */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3.5 sm:p-4 rounded-2xl shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
            <span className="font-medium">Horas de Servicio</span>
            <span className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-500/10">
              <CalendarDays className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            </span>
          </div>
          <div className="flex items-baseline gap-1 tabular-nums">
            <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">{compliance.totalHorasMes}</span>
            <span className="text-xs text-slate-500">hs mes</span>
          </div>
          <span className="text-[10px] text-slate-500 block truncate mt-0.5">Jornadas regulares 8h</span>
        </div>

        {/* Estado de Documentación / Habilitaciones */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3.5 sm:p-4 rounded-2xl shadow-card hover:shadow-card-hover hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-center justify-between text-slate-500 text-xs mb-2">
            <span className="font-medium">Mis Habilitaciones</span>
            <span className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/10">
              <FileCheck2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            </span>
          </div>
          <div className="flex items-baseline gap-1 tabular-nums">
            <span
              className={`text-sm sm:text-base font-black ${
                docSummary.worstState === 'VENCIDO'
                  ? 'text-rose-600 dark:text-rose-400'
                  : docSummary.worstState === 'POR_VENCER'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {docSummary.worstState === 'VENCIDO'
                ? `${docSummary.expiredCount} Vencida(s)`
                : docSummary.worstState === 'POR_VENCER'
                ? `${docSummary.expiringSoonCount} Por Vencer`
                : '100% al Día'}
            </span>
          </div>
          <span className="text-[10px] text-slate-500 block truncate mt-1">
            {docSummary.evaluated.map((d) => `${d.tipo}: ${d.fechaVencimiento}`).join(' • ')}
          </span>
        </div>
      </div>

      {/* PANEL OPERATIVO ESPECÍFICO SEGÚN PUESTO (Chofer: Unidad/Tránsito/Relevo | Mecánico: Órdenes de Taller | Inspector: Alertas de Ruta) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Tarjeta Izquierda (7 cols): Servicio del Día según Rol */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-card space-y-3 text-xs">
          {currentUser.puesto === 'CHOFER' && assignedUnit ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bus className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    Mi Unidad Asignada y Estado de Tránsito en Ruta
                  </h2>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    assignedUnit.demoraMinutos >= 10
                      ? 'bg-rose-600 text-white'
                      : assignedUnit.demoraMinutos >= 5
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  }`}
                >
                  {assignedUnit.demoraMinutos === 0
                    ? '🟢 En Horario'
                    : `⏱️ Demora en ruta: +${assignedUnit.demoraMinutos} min`}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <p className="text-slate-500 text-[11px]">Coche / Línea</p>
                  <p className="font-extrabold text-sm text-slate-900 dark:text-white">
                    {assignedUnit.interno} ({assignedUnit.patente})
                  </p>
                  <p className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold">
                    {assignedUnit.linea}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 text-[11px]">Cabecera de Relevo & Tramo Actual</p>
                  <p className="font-bold text-slate-900 dark:text-white">
                    📍 Relevo en {assignedUnit.cabeceraRelevo} ({assignedUnit.horarioRelevoTeoricoM_T} hs)
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                    {assignedUnit.tramoActual}
                  </p>
                </div>
              </div>
            </>
          ) : currentUser.puesto === 'MECANICO' ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    Mis Órdenes de Reparación en Taller Central
                  </h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold">
                  {incidents.filter((i) => i.estado !== 'RESUELTA').length} activas
                </span>
              </div>

              <div className="space-y-2">
                {incidents.filter((i) => i.estado !== 'RESUELTA').length === 0 ? (
                  <p className="text-slate-500 p-3 bg-slate-50 dark:bg-slate-950 rounded-xl">
                    Todas las unidades tienen alta mecánica. No hay fallas pendientes en fosa.
                  </p>
                ) : (
                  incidents
                    .filter((i) => i.estado !== 'RESUELTA')
                    .map((inc) => (
                      <div
                        key={inc.id}
                        className="p-3 rounded-2xl bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div>
                          <p className="font-extrabold text-slate-900 dark:text-white">
                            {inc.interno} ({inc.patente}) • {SYSTEM_LABELS[inc.sistema]}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            {inc.descripcion} (Reportó: {inc.reportadoPorNombre})
                          </p>
                        </div>
                        {onUpdateIncidentStatus && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateIncidentStatus(
                                inc.id,
                                'RESUELTA',
                                currentUser.id,
                                `Alta mecánica otorgada por ${currentUser.nombre} ${currentUser.apellido}.`
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shrink-0"
                          >
                            Dar Alta Mecánica
                          </button>
                        )}
                      </div>
                    ))
                )}
              </div>
            </>
          ) : (
            /* INSPECTOR */
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                    Control de Frecuencia y Unidades con Demora en Ruta
                  </h2>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {fleetUnits.slice(0, 4).map((u) => (
                  <div
                    key={u.id}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-extrabold text-slate-900 dark:text-white block">
                        {u.interno}
                      </span>
                      <span className="text-[10px] text-slate-500">{u.cabeceraRelevo}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        u.demoraMinutos >= 10
                          ? 'bg-rose-600 text-white'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      }`}
                    >
                      +{u.demoraMinutos} min
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Tarjeta Derecha (5 cols): Estado Detallado de Credenciales y Licencias del Trabajador */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-card space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Legajo de Documentación Personal</span>
            </h2>
          </div>

          <div className="space-y-2">
            {docSummary.evaluated.map((doc) => (
              <div
                key={doc.id}
                className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                  doc.estado === 'VENCIDO'
                    ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                    : doc.estado === 'POR_VENCER'
                    ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                    : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white truncate">{doc.titulo}</p>
                  <p className="text-[11px] text-slate-500">
                    Vence: <strong>{doc.fechaVencimiento}</strong> ({doc.numeroDocumento})
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold shrink-0 ${
                    doc.estado === 'VENCIDO'
                      ? 'bg-rose-600 text-white'
                      : doc.estado === 'POR_VENCER'
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  }`}
                >
                  {doc.estado === 'VENCIDO'
                    ? 'VENCIDO'
                    : doc.estado === 'POR_VENCER'
                    ? `VENCE EN ${doc.diasRestantes}D`
                    : 'VIGENTE'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Modal para que el Chofer reporte una falla mecánica de su unidad */}
      {showFaultModal && assignedUnit && (
        <div
          role="dialog"
          aria-modal="true"
          className="ts-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-sm animate-backdrop"
        >
          <div className="ts-modal-panel bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-md p-5 sm:p-6 shadow-2xl animate-modal-panel text-xs">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Wrench className="w-4 h-4 text-amber-500" />
                <span>Reportar Falla en {assignedUnit.interno}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowFaultModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleReportFaultSubmit} className="space-y-3">
              <div>
                <label className="block font-bold mb-1">Sistema:</label>
                <select
                  value={faultSystem}
                  onChange={(e) => setFaultSystem(e.target.value as MechanicalSystemType)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 font-semibold"
                >
                  {(Object.keys(SYSTEM_LABELS) as MechanicalSystemType[]).map((sys) => (
                    <option key={sys} value={sys}>
                      {SYSTEM_LABELS[sys]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Urgencia:</label>
                <select
                  value={faultPriority}
                  onChange={(e) => setFaultPriority(e.target.value as IncidentPriority)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 font-semibold"
                >
                  <option value="ALTA_FIN_VUELTA">Revisar al terminar la vuelta</option>
                  <option value="CRITICA_PARADA">Urgente (Solicitar cambio de coche)</option>
                  <option value="PREVENTIVA">Observación preventiva</option>
                </select>
              </div>
              <div>
                <label className="block font-bold mb-1">Detalle para el Mecánico de Guardia:</label>
                <textarea
                  rows={3}
                  required
                  value={faultDesc}
                  onChange={(e) => setFaultDesc(e.target.value)}
                  placeholder="Describe el síntoma detectado en la unidad..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFaultModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                >
                  Enviar Orden al Taller
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Calendario Mensual Visual Responsivo del Operativo */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Mi Diagrama Mensual: {MONTH_NAMES[roster.mes - 1]} {roster.anio}
            </h2>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            {/* Selector de vista en celulares y tablets (< lg) */}
            <div className="lg:hidden flex items-center bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200/80 dark:border-slate-800 text-[11px]">
              <button
                type="button"
                onClick={() => setCalendarMobileView('compact')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  calendarMobileView === 'compact'
                    ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                7 Cols Compacto
              </button>
              <button
                type="button"
                onClick={() => setCalendarMobileView('cards')}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  calendarMobileView === 'cards'
                    ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Tarjetas Detalle
              </button>
            </div>
            <span className="hidden lg:inline text-xs text-slate-500">
              Vista individual de turnos y descansos
            </span>
          </div>
        </div>

        {/* Matriz Calendario mensual adaptativa: 7 columnas compactas en móvil/tablet cuando calendarMobileView === 'compact', o tarjetas detalladas */}
        <div
          className={
            calendarMobileView === 'compact'
              ? 'grid grid-cols-7 gap-1 sm:gap-2'
              : 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2'
          }
        >
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const shift = userAssignments[day] || 'F';
            const shiftDef = SHIFTS[shift] || SHIFTS.F;
            const dayOfWeek = getDayOfWeek(roster.anio, roster.mes, day);
            const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
            const dayAlert = compliance.alerts.find((a) => a.day === day);

            return (
              <div
                key={day}
                title={dayAlert ? `${dayAlert.title}: ${dayAlert.message}` : `${shiftDef.label} (${shiftDef.timeRange})`}
                className={`rounded-xl sm:rounded-2xl border transition-all duration-150 hover:-translate-y-0.5 hover:shadow-xs flex flex-col justify-between relative ${
                  calendarMobileView === 'compact'
                    ? 'p-1.5 sm:p-2.5 lg:p-3 min-h-[58px] sm:h-20 lg:h-24'
                    : 'p-2.5 sm:p-3 h-20 sm:h-24'
                } ${
                  dayAlert?.severity === 'DANGER'
                    ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700'
                    : dayAlert?.severity === 'WARNING'
                    ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700'
                    : shiftDef.isRest
                    ? 'bg-emerald-50/55 dark:bg-emerald-950/20 border-emerald-200/90 dark:border-emerald-800/40'
                    : isWeekend
                    ? 'bg-amber-50/45 dark:bg-slate-950/80 border-amber-200/90 dark:border-slate-700'
                    : 'bg-slate-50/80 hover:bg-white dark:bg-slate-950/40 border-slate-200/90 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-0.5">
                  <span
                    className={`font-bold tabular-nums flex items-center gap-0.5 ${
                      calendarMobileView === 'compact'
                        ? 'text-[10px] sm:text-xs'
                        : 'text-xs'
                    } ${
                      isWeekend ? 'text-amber-700 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span className={calendarMobileView === 'compact' ? 'hidden sm:inline' : ''}>
                      {DAY_NAMES_SHORT[dayOfWeek]}{' '}
                    </span>
                    <span>{day}</span>
                    {dayAlert && (
                      <span
                        className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${
                          dayAlert.severity === 'DANGER' ? 'bg-rose-500 animate-pulse' : 'bg-amber-500'
                        }`}
                      />
                    )}
                  </span>
                  <span
                    className={`rounded-md sm:rounded-lg flex items-center justify-center font-black border shadow-xs ${
                      calendarMobileView === 'compact'
                        ? 'w-5 h-5 sm:w-6 sm:h-6 text-[10px] sm:text-xs'
                        : 'w-5 h-5 sm:w-6 sm:h-6 text-xs'
                    } ${shiftDef.badgeBg}`}
                  >
                    {shift}
                  </span>
                </div>

                <div className={calendarMobileView === 'compact' ? 'hidden sm:block' : ''}>
                  <span className="font-bold text-xs text-slate-800 dark:text-slate-200 block truncate">
                    {shiftDef.shortLabel}
                  </span>
                  <span className="text-[10px] text-slate-500 block truncate tabular-nums">
                    {dayAlert ? `⚠️ ${dayAlert.title}` : shiftDef.timeRange}
                  </span>
                </div>

                {calendarMobileView === 'compact' && (
                  <span className="sm:hidden text-[9px] font-semibold text-slate-500 dark:text-slate-400 truncate text-center">
                    {DAY_NAMES_SHORT[dayOfWeek]}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Historial de Solicitudes y Observaciones */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-card space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <span>Mis Solicitudes y Observaciones</span>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
            {userSuggestions.length}
          </span>
        </h3>

        {userSuggestions.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs bg-slate-50/70 dark:bg-slate-950/50 rounded-2xl border border-slate-200/70 dark:border-slate-800">
            No has enviado solicitudes aún. Utiliza el botón superior para pedir cambio de turno o franco.
          </div>
        ) : (
          <div className="space-y-3">
            {userSuggestions.map((sug) => (
              <div
                key={sug.id}
                className="p-4 rounded-2xl bg-slate-50/80 hover:bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 shadow-xs hover:shadow-card transition-all duration-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {sug.tipo === 'CAMBIO_TURNO'
                        ? '🔄 Cambio de Turno'
                        : sug.tipo === 'PERMUTA_1_A_1'
                        ? `🤝 Permuta 1 a 1${sug.companeroNombre ? ` con ${sug.companeroNombre}` : ''}`
                        : sug.tipo === 'PEDIDO_FRANCO'
                        ? '🏖️ Pedido de Franco'
                        : '📝 Observación'}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      • Día {sug.dia} ({MONTH_NAMES[(sug.mes || roster.mes) - 1]} {sug.anio || roster.anio})
                    </span>
                    {sug.turnoDeseado && SHIFTS[sug.turnoDeseado] && (
                      <span className="text-sky-700 dark:text-sky-400 font-bold">
                        (Solicita: {SHIFTS[sug.turnoDeseado].label})
                      </span>
                    )}
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 italic">"{sug.motivo}"</p>
                  {sug.respuestaAdmin && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">
                      <strong className="text-slate-700 dark:text-slate-300">Respuesta:</strong> {sug.respuestaAdmin}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {sug.estado === 'PENDIENTE' && (
                    <span className="px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 font-bold text-xs">
                      En revisión
                    </span>
                  )}
                  {sug.estado === 'APROBADA' && (
                    <span className="px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 font-bold text-xs flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Aprobada en Diagrama
                    </span>
                  )}
                  {sug.estado === 'RECHAZADA' && (
                    <span className="px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 font-bold text-xs">
                      Rechazada
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal de Credencial Operativa Digital de Bolsillo (QR Verificable) */}
      {showCredentialModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="ts-modal-backdrop fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-900/55 dark:bg-slate-950/80 backdrop-blur-sm animate-backdrop"
          onClick={() => setShowCredentialModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden animate-modal-panel text-xs"
          >
            {/* Cabecera Corporativa de la Credencial */}
            <div className="bg-gradient-to-br from-slate-900 via-sky-950 to-indigo-950 text-white p-5 relative">
              <button
                type="button"
                onClick={() => setShowCredentialModal(false)}
                className="absolute top-3.5 right-3.5 p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest font-extrabold text-sky-300 mb-3">
                <Bus className="w-3.5 h-3.5" />
                <span>TurnoSmart Enterprise • Transporte Tucumán</span>
              </div>

              <div className="flex items-center gap-3.5">
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={`${currentUser.nombre} ${currentUser.apellido}`}
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-white/40 shadow-lg shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center font-black text-2xl text-white border-2 border-white/25 shadow-lg shrink-0">
                    {currentUser.nombre.charAt(0)}
                    {currentUser.apellido.charAt(0)}
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-black tracking-tight">
                    {currentUser.nombre} {currentUser.apellido}
                  </h3>
                  <p className="text-xs text-sky-200 font-bold">
                    {posConfig.label} • Legajo {currentUser.legajo}
                  </p>
                  {assignedUnit && currentUser.puesto === 'CHOFER' && (
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      Unidad Asignada: <strong>{assignedUnit.interno} ({assignedUnit.patente})</strong>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Sello de Estado de Habilitación */}
            <div
              className={`px-4 py-2.5 text-center font-extrabold text-xs tracking-wide ${
                docSummary.worstState === 'VENCIDO' || currentUser.estadoPerfil !== 'APROBADO'
                  ? 'bg-rose-600 text-white'
                  : docSummary.worstState === 'POR_VENCER'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-emerald-600 text-white'
              }`}
            >
              {docSummary.worstState === 'VENCIDO' || currentUser.estadoPerfil !== 'APROBADO'
                ? '⛔ INHABILITADO — DOCUMENTACIÓN VENCIDA'
                : docSummary.worstState === 'POR_VENCER'
                ? '⚠️ HABILITADO — RENOVACIÓN PRÓXIMA (≤15 DÍAS)'
                : '✅ HABILITADO PARA SERVICIO ACTIVO'}
            </div>

            {/* Cuerpo con QR Vectorial Dinámico y Credenciales */}
            <div className="p-5 space-y-4">
              {/* QR Vectorial Determinístico basado en el Legajo */}
              <div className="mx-auto w-40 h-40 p-3 rounded-2xl bg-white border-2 border-slate-200 shadow-inner flex items-center justify-center">
                <svg viewBox="0 0 21 21" className="w-full h-full fill-slate-900">
                  {/* Esquinas de posicionamiento QR */}
                  <path d="M0,0 h7 v7 h-7 z M1,1 v5 h5 v-5 z M2,2 h3 v3 h-3 z" />
                  <path d="M14,0 h7 v7 h-7 z M15,1 v5 h5 v-5 z M16,2 h3 v3 h-3 z" />
                  <path d="M0,14 h7 v7 h-7 z M1,15 v5 h5 v-5 z M2,16 h3 v3 h-3 z" />
                  {/* Módulos centrales codificados según legajo */}
                  {Array.from({ length: 13 }).map((_, r) =>
                    Array.from({ length: 13 }).map((__, c) => {
                      const row = r + 4;
                      const col = c + 4;
                      if (
                        (row < 7 && col < 7) ||
                        (row < 7 && col >= 14) ||
                        (row >= 14 && col < 7)
                      ) {
                        return null;
                      }
                      const seedChar =
                        currentUser.legajo.charCodeAt((r + c) % currentUser.legajo.length) || 65;
                      const on = (seedChar + r * 7 + c * 11) % 3 !== 0;
                      return on ? (
                        <rect key={`${r}-${c}`} x={col} y={row} width={1} height={1} />
                      ) : null;
                    })
                  )}
                </svg>
              </div>

              <div className="text-center">
                <p className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  ID VERIFICACIÓN: TS-{currentUser.legajo}-2026
                </p>
                <p className="text-[10px] text-slate-400">
                  Turno Día {currentDay}: {nextShiftDef.label} ({nextShiftDef.timeRange})
                </p>
              </div>

              <div className="space-y-1.5 border-t border-slate-200 dark:border-slate-800 pt-3">
                {docSummary.evaluated.map((d) => (
                  <div key={d.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 dark:text-slate-400 truncate max-w-[200px]">
                      {d.titulo}
                    </span>
                    <span
                      className={`font-bold ${
                        d.estado === 'VENCIDO'
                          ? 'text-rose-600'
                          : d.estado === 'POR_VENCER'
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {d.fechaVencimiento}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowCredentialModal(false)}
                className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 text-white font-bold"
              >
                Cerrar Credencial
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Enviar Solicitud */}
      <SuggestionBoxModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        currentUser={currentUser}
        employees={employees}
        roster={roster}
        onSubmitRequest={onSubmitRequest}
      />
    </div>
  );
};
