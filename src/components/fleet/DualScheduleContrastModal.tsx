import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FileSpreadsheet,
  Upload,
  X,
  Download,
  CheckCircle2,
  AlertTriangle,
  ArrowLeftRight,
} from 'lucide-react';
import { FleetUnit } from '../../types';
import {
  contrastTwoSpreadsheets,
  downloadTheoreticalTemplateExcel,
  ParsedTheoreticalRow,
  parseTheoreticalScheduleExcel,
  recalibrateFleetTheoreticalTimes,
  SEASON_CONFIG,
  SeasonalPeriod,
  UnitScheduleComparison,
} from '../../services/seasonalScheduleEngine';
import {
  downloadTrackMeTemplateExcel,
  parseTrackMeMultipleFiles,
  TrackMeImportPreview,
} from '../../services/trackmeImport';

interface DualScheduleContrastModalProps {
  isOpen: boolean;
  onClose: () => void;
  fleetUnits: FleetUnit[];
  initialSeason: SeasonalPeriod;
  onApplyFleetUnits: (updatedUnits: FleetUnit[], seasonUsed: SeasonalPeriod) => void;
  onAccumulateSeasonProfile?: (
    season: SeasonalPeriod,
    comparisons: UnitScheduleComparison[],
    sampleWeight: number
  ) => void;
}

export const DualScheduleContrastModal: React.FC<DualScheduleContrastModalProps> = ({
  isOpen,
  onClose,
  fleetUnits,
  initialSeason,
  onApplyFleetUnits,
  onAccumulateSeasonProfile,
}) => {
  const [season, setSeason] = useState<SeasonalPeriod>(initialSeason);
  const [theoreticalRows, setTheoreticalRows] = useState<ParsedTheoreticalRow[] | null>(null);
  const [theoreticalFileName, setTheoreticalFileName] = useState('');
  const [trackMePreview, setTrackMePreview] = useState<TrackMeImportPreview | null>(null);
  const [trackMeFileName, setTrackMeFileName] = useState('');
  const [accumulateToSeason, setAccumulateToSeason] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const theoInputRef = useRef<HTMLInputElement>(null);
  const trackMeInputRef = useRef<HTMLInputElement>(null);

  const contrastResult = useMemo(() => {
    if (!theoreticalRows || !trackMePreview) return null;
    if (theoreticalRows.length === 0 || trackMePreview.matchedRows.length === 0) return null;
    return contrastTwoSpreadsheets({
      theoreticalRows,
      trackMePreview,
      fleetUnits,
      season,
    });
  }, [theoreticalRows, trackMePreview, fleetUnits, season]);

  if (!isOpen) return null;

  const processTheoreticalFile = async (file: File) => {
    setError(null);
    setIsLoading(true);
    setTheoreticalFileName(file.name);
    try {
      const parsed = await parseTheoreticalScheduleExcel(file, fleetUnits);
      if (parsed.length === 0) {
        setError(
          'No se detectaron internos válidos en la planilla de Horarios Teóricos. Verifica "Interno" y "Tiempo Teórico (min)" o "Hora Salida"/"Hora Llegada".'
        );
      }
      setTheoreticalRows(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error leyendo planilla teórica.');
      setTheoreticalRows(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTheoreticalUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processTheoreticalFile(file);
  };

  const processTrackMeFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    setIsLoading(true);
    setTrackMeFileName(
      files.length === 1 ? files[0].name : `${files.length} archivos seleccionados`
    );
    try {
      const parsed = await parseTrackMeMultipleFiles(files, fleetUnits);
      if (parsed.matchedRows.length === 0) {
        setError(
          'No se detectaron columnas válidas en las planillas de TrackMe. Verifica "Interno" o "Patente".'
        );
      }
      setTrackMePreview(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error leyendo planillas de TrackMe.');
      setTrackMePreview(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTrackMeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    const files = fileList ? Array.from(fileList) : [];
    e.target.value = '';
    if (files.length === 0) return;
    await processTrackMeFiles(files);
  };

  const handleApplyAndRecalibrate = (shouldRecalibrate: boolean) => {
    if (!contrastResult) return;
    if (accumulateToSeason && onAccumulateSeasonProfile) {
      const sampleWeight = Math.max(
        trackMePreview?.sheetsProcessedCount ?? 1,
        trackMePreview?.filesProcessedCount ?? 1
      );
      onAccumulateSeasonProfile(season, contrastResult.summary.comparisons, sampleWeight);
    }
    const finalFleet = shouldRecalibrate
      ? recalibrateFleetTheoreticalTimes(
          contrastResult.mergedFleetUnits,
          contrastResult.summary.comparisons
        )
      : contrastResult.mergedFleetUnits;
    onApplyFleetUnits(finalFleet, season);
    onClose();
  };

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="ts-modal-backdrop fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 dark:bg-slate-950/80 animate-backdrop"
    >
      <div className="ts-modal-panel w-full max-w-4xl max-h-[92dvh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-panel">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="p-2.5 rounded-2xl bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 shrink-0">
              <ArrowLeftRight className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                Contrastación Dual: Planilla Teórica vs. Reporte TrackMe
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Sube ambas planillas (.xlsx / .csv) y selecciona la época del año para detectar desvíos reales.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Selector de Época */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
            <span className="font-extrabold text-slate-700 dark:text-slate-200">
              Época del Año a Contrastar:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(SEASON_CONFIG) as SeasonalPeriod[]).map((key) => {
                const def = SEASON_CONFIG[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSeason(key)}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-all ${
                      season === key
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {def.shortLabel} ({def.monthsLabel})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dos Zonas de Carga Lado a Lado */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Planilla 1: Teórica */}
            <div className="p-4 rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
                  1. Horarios Teóricos (Empresa)
                </span>
                <button
                  type="button"
                  onClick={() => downloadTheoreticalTemplateExcel(fleetUnits)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-[10px] font-bold text-indigo-700 dark:text-indigo-300"
                >
                  <Download className="w-3 h-3" />
                  Plantilla
                </button>
              </div>
              <input
                ref={theoInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleTheoreticalUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => theoInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) void processTheoreticalFile(dropped);
                }}
                disabled={isLoading}
                className="w-full p-4 rounded-xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 hover:border-indigo-500 bg-white/80 dark:bg-slate-900/70 flex flex-col items-center gap-1.5 text-center"
              >
                <Upload className="w-5 h-5 text-indigo-600" />
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {theoreticalFileName
                    ? `✓ ${theoreticalFileName} (${theoreticalRows?.length || 0} coches)`
                    : 'Subir Excel/CSV de Horarios Teóricos'}
                </span>
                <span className="text-[10px] text-slate-500">
                  Acepta "Tiempo Teórico (min)" o "Hora Salida" + "Hora Llegada"
                </span>
              </button>
            </div>

            {/* Planilla 2: TrackMe */}
            <div className="p-4 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  2. Reporte Real TrackMe (Red Bus)
                </span>
                <button
                  type="button"
                  onClick={() => downloadTrackMeTemplateExcel(fleetUnits)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-700 text-[10px] font-bold text-emerald-700 dark:text-emerald-300"
                >
                  <Download className="w-3 h-3" />
                  Plantilla
                </button>
              </div>
              <input
                ref={trackMeInputRef}
                type="file"
                multiple
                accept=".xlsx,.xls,.csv"
                onChange={handleTrackMeUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => trackMeInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = Array.from(e.dataTransfer.files || []);
                  if (dropped.length > 0) void processTrackMeFiles(dropped);
                }}
                disabled={isLoading}
                className="w-full p-4 rounded-xl border-2 border-dashed border-emerald-300 dark:border-emerald-700 hover:border-emerald-500 bg-white/80 dark:bg-slate-900/70 flex flex-col items-center gap-1.5 text-center"
              >
                <Upload className="w-5 h-5 text-emerald-600" />
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {trackMeFileName
                    ? `✓ ${trackMeFileName} (${trackMePreview?.matchedRows.length || 0} coches • ${
                        trackMePreview?.sheetsProcessedCount || 1
                      } hoja(s))`
                    : 'Subir 1 o varios Excel/CSV de TrackMe (promedia días)'}
                </span>
                <span className="text-[10px] text-slate-500">
                  Soporta selección múltiple o Excel multi-hoja (Interno/Patente, Demora, Km, Adherencia)
                </span>
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Resultado de la Contrastación */}
          {contrastResult && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800">
                <div>
                  <p className="font-extrabold text-indigo-950 dark:text-indigo-100">
                    Resultado del Cruce ({contrastResult.summary.season.label})
                  </p>
                  <p className="text-[11px] text-indigo-800 dark:text-indigo-300">
                    Teórico promedio: <strong>{contrastResult.summary.promedioTeoricoHistoricoMin} min</strong> vs. Real:{' '}
                    <strong>{contrastResult.summary.promedioRealMedidoMin} min</strong> → Sugerido estacional:{' '}
                    <strong>{contrastResult.summary.promedioSugeridoEstacionalMin} min</strong> (brecha +{contrastResult.summary.brechaPromedioMin} min)
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] font-extrabold">
                  {contrastResult.summary.unidadesSubestimadasCount} coches desactualizados
                </span>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="max-h-56 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-50 dark:bg-slate-950 sticky top-0 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="p-2.5 font-bold">Unidad</th>
                        <th className="p-2.5 font-bold">Teórico Subido</th>
                        <th className="p-2.5 font-bold">Real TrackMe</th>
                        <th className="p-2.5 font-bold">Sugerido Época</th>
                        <th className="p-2.5 font-bold">Brecha</th>
                        <th className="p-2.5 font-bold">Diagnóstico</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {contrastResult.summary.comparisons.map((c) => (
                        <tr key={c.unitId}>
                          <td className="p-2.5 font-extrabold text-slate-900 dark:text-white">
                            {c.interno}
                          </td>
                          <td className="p-2.5 font-mono">{c.teoricoHistoricoMin} min</td>
                          <td className="p-2.5 font-mono font-bold">{c.realMedidoMin} min</td>
                          <td className="p-2.5 font-mono font-extrabold text-indigo-600 dark:text-indigo-400">
                            {c.sugeridoEstacionalMin} min
                          </td>
                          <td className="p-2.5 font-mono">
                            +{c.brechaMin}m ({c.brechaPct}%)
                          </td>
                          <td className="p-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                c.status === 'SUBESTIMADO_CRONICO'
                                  ? 'bg-rose-600 text-white'
                                  : c.status === 'AJUSTE_LEVE'
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {c.status === 'SUBESTIMADO_CRONICO'
                                ? 'Desactualizado'
                                : c.status === 'AJUSTE_LEVE'
                                ? 'Ajuste Leve'
                                : 'En Rango'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/60">
          {onAccumulateSeasonProfile ? (
            <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={accumulateToSeason}
                onChange={(e) => setAccumulateToSeason(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                Acumular promedio al perfil anual de <strong>{SEASON_CONFIG[season].shortLabel}</strong>
              </span>
            </label>
          ) : (
            <span />
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!contrastResult}
              onClick={() => handleApplyAndRecalibrate(false)}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold disabled:opacity-45"
            >
              Solo Cargar Datos
            </button>
            <button
              type="button"
              disabled={!contrastResult}
              onClick={() => handleApplyAndRecalibrate(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm disabled:opacity-45"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Cargar y Recalibrar Flota</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
