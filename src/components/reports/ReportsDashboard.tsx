import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  FileDown,
  ShieldCheck,
  Clock,
  Bus,
  Wrench,
  FileWarning,
  CheckCircle2,
} from 'lucide-react';
import {
  Employee,
  FleetUnit,
  MechanicalIncident,
  MonthlyRoster,
  RosterAuditSummary,
  SuggestionRequest,
} from '../../types';
import { buildExecutiveReportAnalytics } from '../../services/reportAnalytics';
import { exportExecutivePdfReport, PdfReportScope } from '../../services/pdfReportExport';

interface ReportsDashboardProps {
  employees: Employee[];
  roster: MonthlyRoster;
  auditSummary: RosterAuditSummary;
  fleetUnits: FleetUnit[];
  incidents: MechanicalIncident[];
  suggestions: SuggestionRequest[];
  onShowToast?: (msg: string) => void;
}

export const ReportsDashboard: React.FC<ReportsDashboardProps> = ({
  employees,
  roster,
  auditSummary,
  fleetUnits,
  incidents,
  suggestions,
  onShowToast,
}) => {
  const [scope, setScope] = useState<PdfReportScope>('COMPLETO');
  const [isExporting, setIsExporting] = useState(false);

  const analytics = useMemo(
    () =>
      buildExecutiveReportAnalytics({
        employees,
        roster,
        auditSummary,
        fleetUnits,
        incidents,
        suggestions,
      }),
    [employees, roster, auditSummary, fleetUnits, incidents, suggestions]
  );

  const handleExportPdf = async () => {
    setIsExporting(true);
    try {
      await exportExecutivePdfReport(analytics, scope);
      onShowToast?.(`📄 Informe PDF (${analytics.monthLabel}) descargado correctamente.`);
    } finally {
      setIsExporting(false);
    }
  };

  const totalEmp = Math.max(analytics.auditSummary.totalEmployees, 1);
  const okPct = Math.round((analytics.auditSummary.totalCompliant / totalEmp) * 100);
  const warnPct = Math.round((analytics.auditSummary.totalWarnings / totalEmp) * 100);
  const dangerPct = Math.max(0, 100 - okPct - warnPct);

  // Circunferencia para SVG Donut (r=38 -> 2*PI*38 ≈ 238.76)
  const C = 238.76;
  const okLen = (okPct / 100) * C;
  const warnLen = (warnPct / 100) * C;
  const dangerLen = (dangerPct / 100) * C;

  const maxStaffHours = Math.max(...analytics.staffRows.map((r) => r.totalHoras), 160);
  const maxSystemOrders = Math.max(...analytics.workshopStats.bySystem.map((s) => s.total), 1);

  return (
    <div className="space-y-5">
      {/* Cabecera & Exportador PDF */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-3 rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-600 text-white shadow-md shrink-0">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Gráficas & Informes Ejecutivos — {analytics.monthLabel}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Analítica consolidada de RR.HH., cumplimiento LCT, TrackMe y Taller lista para exportar a PDF.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as PdfReportScope)}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-slate-200"
          >
            <option value="COMPLETO">Informe Ejecutivo Completo</option>
            <option value="RRHH_LEGAL">Solo RR.HH. & Legal LCT</option>
            <option value="FLOTA_TALLER">Solo Flota TrackMe & Taller</option>
          </select>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleExportPdf}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 hover:from-rose-500 hover:to-orange-500 text-white text-xs font-extrabold shadow-md shadow-rose-600/20 transition-all active:scale-95 disabled:opacity-50"
          >
            <FileDown className="w-4 h-4" />
            <span>{isExporting ? 'Generando PDF...' : 'Exportar Informe PDF'}</span>
          </button>
        </div>
      </div>

      {/* KPIs Principales */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
            <span className="font-semibold">Cumplimiento LCT</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {okPct}%
          </p>
          <span className="text-[11px] text-slate-500">
            {analytics.auditSummary.totalCompliant}/{analytics.auditSummary.totalEmployees} legajos OK
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
            <span className="font-semibold">Horas Diagramadas</span>
            <Clock className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {analytics.totalHorasMes} h
          </p>
          <span className="text-[11px] text-slate-500">
            Prom. {analytics.promedioHorasPorPersona} h/persona
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
            <span className="font-semibold">Flota & TrackMe</span>
            <Bus className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {analytics.fleetStats.adherenciaPromedioPct !== null
              ? `${analytics.fleetStats.adherenciaPromedioPct}%`
              : `+${analytics.fleetStats.demoraPromedioMin}m`}
          </p>
          <span className="text-[11px] text-slate-500">
            {analytics.fleetStats.totalKmTrackMe} km • {analytics.fleetStats.conDemora} con atraso
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 rounded-2xl shadow-card">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
            <span className="font-semibold">Lectura & Taller</span>
            <CheckCircle2 className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {analytics.tasaLecturaPct}%
          </p>
          <span className="text-[11px] text-slate-500">
            {analytics.lecturasConfirmadas} leídos • {analytics.workshopStats.abiertas + analytics.workshopStats.enReparacion} fallas abiertas
          </span>
        </div>
      </div>

      {/* Gráficas SVG */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {/* Gráfica 1: Dona de Cumplimiento Legal */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-card">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Distribución de Cumplimiento Legal (LCT 20.744)</span>
          </h2>

          <div className="flex flex-col sm:flex-row items-center gap-6">
            <svg viewBox="0 0 100 100" className="w-36 h-36 -rotate-90 shrink-0">
              <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" strokeWidth="12" className="text-slate-100 dark:text-slate-800" />
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="#10b981"
                strokeWidth="12"
                strokeDasharray={`${okLen} ${C}`}
                strokeDashoffset="0"
              />
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="12"
                strokeDasharray={`${warnLen} ${C}`}
                strokeDashoffset={-okLen}
              />
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="#e11d48"
                strokeWidth="12"
                strokeDasharray={`${dangerLen} ${C}`}
                strokeDashoffset={-(okLen + warnLen)}
              />
            </svg>

            <div className="space-y-2.5 text-xs flex-1 w-full">
              <div className="flex items-center justify-between p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30">
                <span className="font-bold text-emerald-800 dark:text-emerald-300">🟢 100% En Regla</span>
                <span className="font-black tabular-nums">{analytics.auditSummary.totalCompliant} ({okPct}%)</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-xl bg-amber-50 dark:bg-amber-950/30">
                <span className="font-bold text-amber-800 dark:text-amber-300">🟡 Alertas Preventivas</span>
                <span className="font-black tabular-nums">{analytics.auditSummary.totalWarnings} ({warnPct}%)</span>
              </div>
              <div className="flex items-center justify-between p-2 rounded-xl bg-rose-50 dark:bg-rose-950/30">
                <span className="font-bold text-rose-800 dark:text-rose-300">🔴 Con Infracción</span>
                <span className="font-black tabular-nums">{analytics.auditSummary.totalViolations} ({dangerPct}%)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Gráfica 2: Fallas de Taller por Sistema */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-card">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <Wrench className="w-4 h-4 text-amber-600" />
            <span>Incidencias de Taller por Sistema Mecánico</span>
          </h2>

          <div className="space-y-3 text-xs">
            {analytics.workshopStats.bySystem.map((stat) => {
              const pct = Math.round((stat.total / maxSystemOrders) * 100);
              return (
                <div key={stat.sistema} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 dark:text-slate-300">{stat.label}</span>
                    <span className="font-mono font-bold text-slate-500">
                      {stat.total} ({stat.abiertas} abiertas)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Gráfica 3: Carga Horaria por Trabajador */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-card">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <Clock className="w-4 h-4 text-sky-600" />
            <span>Horas Mensuales y Francos por Trabajador</span>
          </h2>

          <div className="max-h-64 overflow-y-auto space-y-2.5 pr-1 text-xs">
            {analytics.staffRows.length === 0 ? (
              <p className="text-slate-400 text-center py-6">Sin personal operativo cargado.</p>
            ) : (
              analytics.staffRows.map((row) => {
                const widthPct = Math.min(100, Math.round((row.totalHoras / maxStaffHours) * 100));
                return (
                  <div key={row.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                        {row.nombreCompleto} ({row.legajo})
                      </span>
                      <span className="font-mono text-[11px] font-bold text-slate-500 shrink-0">
                        {row.totalHoras}h • {row.francosAsignados}/{row.francosRequeridos}F
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          row.estadoLegal === 'DANGER'
                            ? 'bg-rose-500'
                            : row.estadoLegal === 'WARNING'
                            ? 'bg-amber-500'
                            : 'bg-sky-600'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Gráfica 4: Demoras y Adherencia TrackMe por Interno */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-card">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <Bus className="w-4 h-4 text-indigo-600" />
            <span>Desvío de Flota y Telemetría TrackMe por Interno</span>
          </h2>

          <div className="max-h-64 overflow-y-auto space-y-2.5 pr-1 text-xs">
            {analytics.fleetRows.map((f) => {
              const delayWidth = Math.min(100, Math.round((f.demoraMinutos / 25) * 100));
              return (
                <div key={f.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {f.interno} <span className="text-slate-400 font-normal">({f.patente})</span>
                    </span>
                    <span className="font-mono text-[11px] font-bold text-slate-500">
                      +{f.demoraMinutos}m
                      {f.kmTrackMe !== undefined ? ` • ${f.kmTrackMe}km` : ''}
                      {f.adherenciaPct !== undefined ? ` • ${f.adherenciaPct}%` : ''}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        f.demoraMinutos >= 10
                          ? 'bg-rose-500'
                          : f.demoraMinutos >= 5
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.max(delayWidth, 6)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Radar de Vencimientos */}
      {analytics.urgentDocs.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-5 shadow-card space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileWarning className="w-4 h-4 text-rose-600" />
            <span>Documentación Vencida o Próxima a Vencer ({analytics.urgentDocs.length})</span>
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="p-2 font-bold">Trabajador</th>
                  <th className="p-2 font-bold">Documento</th>
                  <th className="p-2 font-bold">Vencimiento</th>
                  <th className="p-2 font-bold">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {analytics.urgentDocs.map((d, idx) => (
                  <tr key={`${d.legajo}-${idx}`}>
                    <td className="p-2 font-bold text-slate-900 dark:text-white">
                      {d.empleado} <span className="text-slate-400 font-normal">({d.legajo})</span>
                    </td>
                    <td className="p-2">{d.documento}</td>
                    <td className="p-2 font-mono">{d.vencimiento}</td>
                    <td className="p-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          d.estado === 'VENCIDO'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-500 text-slate-950'
                        }`}
                      >
                        {d.estado === 'VENCIDO'
                          ? `Vencido (${Math.abs(d.diasRestantes)}d)`
                          : `En ${d.diasRestantes}d`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
