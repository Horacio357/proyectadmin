import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  FileSpreadsheet,
  Upload,
  X,
  CheckCircle2,
  AlertTriangle,
  Download,
  ExternalLink,
  Bus,
} from 'lucide-react';
import { FleetUnit } from '../../types';
import {
  applyTrackMeReportToFleet,
  downloadTrackMeTemplateExcel,
  parseTrackMeMultipleFiles,
  TrackMeImportPreview,
} from '../../services/trackmeImport';

interface TrackMeImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  fleetUnits: FleetUnit[];
  onApplyFleetUnits: (updatedUnits: FleetUnit[]) => void;
}

export const TrackMeImportModal: React.FC<TrackMeImportModalProps> = ({
  isOpen,
  onClose,
  fleetUnits,
  onApplyFleetUnits,
}) => {
  const [preview, setPreview] = useState<TrackMeImportPreview | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const processFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    setIsLoading(true);
    setFileName(
      files.length === 1 ? files[0].name : `${files.length} archivos diarios seleccionados`
    );
    try {
      const result = await parseTrackMeMultipleFiles(files, fleetUnits);
      if (result.matchedRows.length === 0) {
        setError(
          'No se detectaron columnas válidas de TrackMe. Asegúrate de incluir "Interno" (o "Patente") y "Demora".'
        );
      }
      setPreview(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? `No se pudo leer el archivo: ${err.message}`
          : 'Error al procesar las planillas de TrackMe.'
      );
      setPreview(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    const files = fileList ? Array.from(fileList) : [];
    e.target.value = '';
    if (files.length === 0) return;
    await processFiles(files);
  };

  const handleConfirm = () => {
    if (!preview || preview.matchedRows.length === 0) return;
    const updatedUnits = applyTrackMeReportToFleet(preview, fleetUnits);
    onApplyFleetUnits(updatedUnits);
    setPreview(null);
    setFileName('');
    onClose();
  };

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="ts-modal-backdrop fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-slate-900/55 dark:bg-slate-950/80 animate-backdrop"
    >
      <div className="ts-modal-panel w-full max-w-3xl max-h-[90dvh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-modal-panel">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="p-2.5 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                Importar Reporte TrackMe (Red Bus Tucumán)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Sincroniza demoras, ubicación, km recorridos y adherencia desde Excel (.xlsx / .csv)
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
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60">
            <div className="text-sky-900 dark:text-sky-200">
              <p className="font-bold">1. Exporta tu reporte desde TrackMe y súbelo aquí</p>
              <p className="text-[11px] opacity-85">
                Emparejamiento automático por número de Interno (#101–#108) o Patente.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="https://trackme-tuc.red-bus.com.ar/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-700 text-sky-700 dark:text-sky-300 font-bold hover:bg-sky-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir TrackMe</span>
              </a>
              <button
                type="button"
                onClick={() => downloadTrackMeTemplateExcel(fleetUnits)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Plantilla TrackMe (.xlsx)</span>
              </button>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = Array.from(e.dataTransfer.files || []);
              if (dropped.length > 0) void processFiles(dropped);
            }}
            disabled={isLoading}
            className="w-full p-6 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-500 dark:hover:border-sky-500 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col items-center justify-center gap-2 text-center transition-colors"
          >
            <Upload className="w-6 h-6 text-sky-600 dark:text-sky-400" />
            <span className="font-extrabold text-slate-800 dark:text-slate-200">
              {isLoading
                ? 'Procesando y promediando planillas de TrackMe...'
                : fileName
                ? `Cargado: ${fileName} • ${preview?.sheetsProcessedCount ?? 1} hoja(s) (clic para cambiar)`
                : 'Haz clic para seleccionar 1 o varios Excel (.xlsx / .xls) o CSV de TrackMe'}
            </span>
            <span className="text-[11px] text-slate-500">
              Si subes varios días o un Excel multi-hoja, promedia automáticamente demora, velocidad y adherencia
            </span>
          </button>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {preview && preview.matchedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-extrabold">
                    ✓ {preview.matchedRows.length} unidades emparejadas
                  </span>
                  {preview.delayedCount > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 font-extrabold">
                      🚨 {preview.delayedCount} con atraso crítico (≥10 min)
                    </span>
                  )}
                </div>
                {preview.unmatchedIdentifiers.length > 0 && (
                  <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                    {preview.unmatchedIdentifiers.length} fila(s) sin coincidencia en flota
                  </span>
                )}
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="max-h-60 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-slate-50 dark:bg-slate-950 sticky top-0 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="p-2.5 font-bold">Unidad</th>
                        <th className="p-2.5 font-bold">Demora</th>
                        <th className="p-2.5 font-bold">Km</th>
                        <th className="p-2.5 font-bold">Adherencia</th>
                        <th className="p-2.5 font-bold">Ubicación / Tramo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {preview.matchedRows.map((row) => (
                        <tr key={row.unitId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="p-2.5 font-extrabold text-slate-900 dark:text-white">
                            <span className="inline-flex items-center gap-1">
                              <Bus className="w-3.5 h-3.5 text-sky-600" />
                              {row.interno}
                            </span>
                            <span className="block text-[10px] font-normal text-slate-400">
                              {row.patente}
                            </span>
                          </td>
                          <td className="p-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full font-extrabold ${
                                row.riskRelevo
                                  ? 'bg-rose-600 text-white'
                                  : row.demoraMinutos >= 5
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              +{row.demoraMinutos} min
                            </span>
                          </td>
                          <td className="p-2.5 tabular-nums font-semibold">
                            {row.kmRecorridosTrackMe !== undefined ? `${row.kmRecorridosTrackMe} km` : '—'}
                          </td>
                          <td className="p-2.5 tabular-nums font-semibold">
                            {row.adherenciaPct !== undefined ? `${row.adherenciaPct}%` : '—'}
                          </td>
                          <td className="p-2.5 text-slate-600 dark:text-slate-300 truncate max-w-[200px]">
                            {row.tramoActual}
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
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/70 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!preview || preview.matchedRows.length === 0}
            onClick={handleConfirm}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-sm disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Aplicar Reporte TrackMe a la Flota</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
