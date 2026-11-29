import React, { useState, useRef } from 'react';
import {
  Upload,
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertTriangle,
  Download,
  Users,
  Calendar,
} from 'lucide-react';
import { Employee } from '../../types';
import { MONTH_NAMES, POSITION_CONFIG } from '../../data/constants';
import {
  BulkImportPreviewResult,
  downloadBulkImportTemplate,
  parseExcelOrCsvFile,
} from '../../services/excelImport';

interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingEmployees: Employee[];
  year: number;
  month: number;
  onConfirmImport: (preview: BulkImportPreviewResult) => void;
}

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  isOpen,
  onClose,
  existingEmployees,
  year,
  month,
  onConfirmImport,
}) => {
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<BulkImportPreviewResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileProcess = async (file: File) => {
    setError(null);
    setLoading(true);
    setFileName(file.name);
    try {
      const result = await parseExcelOrCsvFile(file, existingEmployees, year, month);
      setPreview(result);
    } catch (err: any) {
      setError(err?.message || 'Error al procesar el archivo Excel o CSV.');
      setPreview(null);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileProcess(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileProcess(file);
    }
  };

  const handleReset = () => {
    setFileName(null);
    setPreview(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="ts-modal-backdrop fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-sm animate-backdrop"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ts-modal-panel bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-3xl w-full max-w-2xl max-h-[92dvh] overflow-y-auto shadow-2xl p-5 sm:p-6 animate-modal-panel text-xs space-y-4"
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Importación Masiva desde Excel (.xlsx) o CSV (.csv)
              </h2>
              <p className="text-[11px] text-slate-500">
                Carga nómina de personal y/o turnos diarios para {MONTH_NAMES[month - 1]} {year}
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

        {/* Barra de Plantilla Descargable */}
        <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="font-bold text-slate-900 dark:text-white">
              ¿Necesitas el formato modelo de columnas?
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Acepta columnas <strong>Legajo, Nombre, Apellido, Puesto, Preferencia, Teléfono</strong> y opcionalmente los días <strong>1 al 31</strong> (`M`, `T`, `N`, `F`, `V`, `L`).
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadBulkImportTemplate(year, month)}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-700 font-bold shadow-xs shrink-0 transition-all active:scale-95"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Descargar Plantilla (.xlsx)</span>
          </button>
        </div>

        {/* Zona Drag & Drop */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`p-6 rounded-2xl border-2 border-dashed text-center cursor-pointer transition-all ${
            isDragging
              ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/30'
              : 'border-slate-300 dark:border-slate-700 hover:border-sky-400 bg-slate-50/70 dark:bg-slate-950/40'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <Upload className="w-8 h-8 text-sky-600 dark:text-sky-400 mx-auto mb-2" />
          <p className="font-extrabold text-sm text-slate-900 dark:text-white">
            {fileName ? `Archivo cargado: ${fileName}` : 'Haz clic o arrastra tu archivo Excel (.xlsx / .xls) o CSV (.csv)'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Soporta planillas de RRHH, listados CSV o diagramas exportados de TurnoSmart
          </p>
        </div>

        {loading && (
          <div className="p-4 text-center text-sky-600 dark:text-sky-400 font-bold">
            Analizando estructura de columnas y validando legajos...
          </div>
        )}

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Vista Previa de Resultados antes de Impactar */}
        {preview && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex sm:block items-center justify-between">
                <span className="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  Nuevos Legajos
                </span>
                <span className="text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                  +{preview.newEmployeesCount}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 flex sm:block items-center justify-between">
                <span className="text-[11px] text-sky-800 dark:text-sky-300 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Actualizados
                </span>
                <span className="text-xl font-black text-sky-700 dark:text-sky-300 tabular-nums">
                  {preview.updatedEmployeesCount}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 flex sm:block items-center justify-between">
                <span className="text-[11px] text-indigo-800 dark:text-indigo-300 font-semibold flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  Turnos Detectados
                </span>
                <span className="text-xl font-black text-indigo-700 dark:text-indigo-300 tabular-nums">
                  {preview.totalShiftAssignmentsCount}
                </span>
              </div>
            </div>

            {preview.warnings.length > 0 && (
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 space-y-1">
                {preview.warnings.map((w, i) => (
                  <p key={i}>⚠️ {w}</p>
                ))}
              </div>
            )}

            {preview.rows.length > 0 && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-950 px-3 py-2 font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span>Vista Previa ({preview.rows.length} registros detectados)</span>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-[11px] text-rose-600 hover:underline"
                  >
                    Cambiar archivo
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {preview.rows.map((r) => {
                    const pos = POSITION_CONFIG[r.puesto];
                    const shiftsCount = Object.keys(r.dailyShifts).length;
                    return (
                      <div
                        key={r.legajo}
                        className="px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                            {r.legajo}
                          </span>
                          <span className="font-bold text-slate-900 dark:text-white truncate">
                            {r.nombre} {r.apellido}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${pos.badgeClass}`}>
                            {pos.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {shiftsCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                              {shiftsCount} días
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                              r.isExisting
                                ? 'bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300'
                                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {r.isExisting ? 'ACTUALIZAR' : 'NUEVO'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Pie de Acciones */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!preview || preview.rows.length === 0}
            onClick={() => {
              if (preview && preview.rows.length > 0) {
                onConfirmImport(preview);
                handleReset();
                onClose();
              }
            }}
            className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold shadow-md shadow-emerald-600/20 transition-all active:scale-95"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              Confirmar Importación {preview && preview.rows.length > 0 ? `(${preview.rows.length})` : ''}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
