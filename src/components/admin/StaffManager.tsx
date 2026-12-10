import React, { useState, useRef } from 'react';
import {
  Users,
  UserPlus,
  Bus,
  Wrench,
  ShieldCheck,
  Search,
  Phone,
  Mail,
  Award,
  Clock,
  Plus,
  X,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RotateCcw,
  FileCheck2,
  Upload,
  Camera,
  Trash2,
  Pencil,
} from 'lucide-react';
import { Employee, JobPosition, ProfileStatus } from '../../types';
import { POSITION_CONFIG } from '../../data/constants';
import { getEmployeeDocumentSummary } from '../../services/legalEngine';
import { processAvatarFile } from '../../services/avatarHelper';

interface StaffManagerProps {
  employees: Employee[];
  onUpdateEmployee: (updated: Employee) => void;
  onAddEmployee: (newEmp: Employee) => void;
  onApproveProfile?: (employeeId: string) => void;
  onDenyProfile?: (employeeId: string, reason: string) => void;
  onOpenBulkImport?: () => void;
  onClearDemoData?: () => void;
  onResetData?: () => void;
}

export const StaffManager: React.FC<StaffManagerProps> = ({
  employees,
  onUpdateEmployee,
  onAddEmployee,
  onApproveProfile,
  onDenyProfile,
  onOpenBulkImport,
  onClearDemoData,
  onResetData,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPuesto, setSelectedPuesto] = useState<JobPosition | 'TODOS'>('TODOS');
  const [profileTab, setProfileTab] = useState<'APROBADOS' | 'PENDIENTES' | 'DENEGADOS'>('APROBADOS');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [uploadingForEmpId, setUploadingForEmpId] = useState<string | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement>(null);

  const handleCardAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uploadingForEmpId) return;
    const targetEmp = employees.find((emp) => emp.id === uploadingForEmpId);
    if (!targetEmp) return;
    try {
      const dataUrl = await processAvatarFile(file);
      onUpdateEmployee({
        ...targetEmp,
        avatarUrl: dataUrl,
      });
    } catch (err) {
      console.error('Error al subir foto:', err);
    } finally {
      setUploadingForEmpId(null);
      if (avatarFileInputRef.current) avatarFileInputRef.current.value = '';
    }
  };

  // Modal para denegar perfil
  const [denyingEmployee, setDenyingEmployee] = useState<Employee | null>(null);
  const [denyReason, setDenyReason] = useState('');

  // Formulario nuevo empleado
  const [newNombre, setNewNombre] = useState('');
  const [newApellido, setNewApellido] = useState('');
  const [newLegajo, setNewLegajo] = useState('');
  const [newPuesto, setNewPuesto] = useState<JobPosition>('CHOFER');
  const [newPreferencia, setNewPreferencia] = useState<'M' | 'T' | 'N' | 'ROTATIVO'>('M');
  const [newTelefono, setNewTelefono] = useState('');
  const [newCrearComo, setNewCrearComo] = useState<ProfileStatus>('APROBADO');
  const [formError, setFormError] = useState<string | null>(null);

  // Separación por estado de perfil
  const approvedEmployees = employees.filter(
    (e) => e.role === 'OPERATIVO' && (e.estadoPerfil === 'APROBADO' || e.estadoPerfil === undefined)
  );
  const pendingEmployees = employees.filter(
    (e) => e.role === 'OPERATIVO' && e.estadoPerfil === 'PENDIENTE'
  );
  const deniedEmployees = employees.filter(
    (e) => e.role === 'OPERATIVO' && e.estadoPerfil === 'DENEGADO'
  );

  const currentList =
    profileTab === 'APROBADOS'
      ? approvedEmployees
      : profileTab === 'PENDIENTES'
      ? pendingEmployees
      : deniedEmployees;

  const filteredEmployees = currentList.filter((emp) => {
    if (selectedPuesto !== 'TODOS' && emp.puesto !== selectedPuesto) return false;
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      emp.nombre.toLowerCase().includes(term) ||
      emp.apellido.toLowerCase().includes(term) ||
      emp.legajo.toLowerCase().includes(term)
    );
  });

  const handleApprove = (emp: Employee) => {
    if (onApproveProfile) {
      onApproveProfile(emp.id);
    } else {
      onUpdateEmployee({
        ...emp,
        estadoPerfil: 'APROBADO',
        activo: true,
        motivoRechazo: undefined,
      });
    }
  };

  const handleOpenDenyModal = (emp: Employee) => {
    setDenyingEmployee(emp);
    setDenyReason('Documentación incompleta o licencia inhabilitada.');
  };

  const handleConfirmDeny = (e: React.FormEvent) => {
    e.preventDefault();
    if (!denyingEmployee) return;

    if (onDenyProfile) {
      onDenyProfile(denyingEmployee.id, denyReason);
    } else {
      onUpdateEmployee({
        ...denyingEmployee,
        estadoPerfil: 'DENEGADO',
        activo: false,
        motivoRechazo: denyReason,
      });
    }
    setDenyingEmployee(null);
  };

  const sanitizeEmailPart = (val: string) =>
    val
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNombre = newNombre.trim();
    const cleanApellido = newApellido.trim();
    const normalizedLegajo = newLegajo.toUpperCase().trim();

    if (!cleanNombre || !cleanApellido || !normalizedLegajo) return;

    if (employees.some((emp) => emp.legajo.toUpperCase().trim() === normalizedLegajo)) {
      setFormError(`Ya existe un trabajador con el legajo ${normalizedLegajo}.`);
      return;
    }

    const isDirectApproved = newCrearComo === 'APROBADO';

    const newEmp: Employee = {
      id: `emp-new-${Date.now()}`,
      legajo: normalizedLegajo,
      nombre: cleanNombre,
      apellido: cleanApellido,
      email: `${sanitizeEmailPart(cleanNombre)}.${sanitizeEmailPart(cleanApellido)}@transporte-tucuman.com.ar`,
      role: 'OPERATIVO',
      puesto: newPuesto,
      preferenciaTurno: newPreferencia,
      activo: isDirectApproved,
      estadoPerfil: newCrearComo,
      telefono: newTelefono.trim() || '381-455-1234',
      antiguedadAnios: 0,
    };

    onAddEmployee(newEmp);
    setFormError(null);
    setShowAddModal(false);
    setNewNombre('');
    setNewApellido('');
    setNewLegajo('');
    setNewTelefono('');
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">
      {/* Input oculto para subir foto de perfil desde cualquier tarjeta */}
      <input
        ref={avatarFileInputRef}
        type="file"
        accept="image/*"
        onChange={handleCardAvatarFileChange}
        className="hidden"
      />

      {/* Cabecera y Acciones */}
      <div className="bg-gradient-to-br from-white via-white to-indigo-50/50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 sm:p-6 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2 tracking-tight">
            <span className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/20">
              <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </span>
            <span>Gestión y Homologación de Personal</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Validación gerencial de postulantes, fotos de perfil e importación masiva desde Excel o CSV
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {onClearDemoData && approvedEmployees.length > 0 && (
            <button
              type="button"
              onClick={onClearDemoData}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold shadow-xs transition-all duration-200 active:scale-95"
              title="Borrar todo el personal y turnos de prueba para iniciar desde cero con datos reales"
            >
              <Trash2 className="w-4 h-4" />
              <span>Borrar Datos de Prueba</span>
            </button>
          )}

          {onOpenBulkImport && (
            <button
              type="button"
              onClick={onOpenBulkImport}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/20 hover:shadow-lg hover:-translate-y-px transition-all duration-200 active:scale-95"
            >
              <Upload className="w-4 h-4" />
              <span>Importar Excel / CSV</span>
            </button>
          )}

          <button
            onClick={() => {
              setFormError(null);
              setShowAddModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white text-xs font-bold shadow-md shadow-sky-600/20 hover:shadow-lg hover:-translate-y-px transition-all duration-200 active:scale-95"
          >
            <UserPlus className="w-4 h-4" />
            <span>Registrar Personal</span>
          </button>
        </div>
      </div>

      {/* Selector de Pestañas de Homologación de Perfiles */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 dark:border-slate-800 pb-3 text-xs">
        <button
          onClick={() => setProfileTab('APROBADOS')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all duration-200 active:scale-95 tabular-nums ${
            profileTab === 'APROBADOS'
              ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/20'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200/90 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white hover:shadow-xs'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Personal Aprobado y Activo ({approvedEmployees.length})</span>
        </button>

        <button
          onClick={() => setProfileTab('PENDIENTES')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all duration-200 active:scale-95 relative tabular-nums ${
            profileTab === 'PENDIENTES'
              ? 'bg-amber-600 text-white shadow-sm shadow-amber-600/20'
              : 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-400 border border-amber-200/90 dark:border-amber-800/60 hover:bg-amber-50 dark:hover:bg-amber-950/20 hover:shadow-xs'
          }`}
        >
          <AlertCircle className="w-4 h-4" />
          <span>Pendientes de Aprobación ({pendingEmployees.length})</span>
          {pendingEmployees.length > 0 && (
            <span className="flex h-2.5 w-2.5 absolute -top-1 -right-1">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
            </span>
          )}
        </button>

        <button
          onClick={() => setProfileTab('DENEGADOS')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all duration-200 active:scale-95 tabular-nums ${
            profileTab === 'DENEGADOS'
              ? 'bg-rose-600 text-white shadow-sm shadow-rose-600/20'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200/90 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white hover:shadow-xs'
          }`}
        >
          <XCircle className="w-4 h-4" />
          <span>Perfiles Denegados ({deniedEmployees.length})</span>
        </button>
      </div>

      {/* Filtros de Puesto y Búsqueda */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-card">
        {/* Puestos */}
        <div className="flex items-center bg-slate-100/90 dark:bg-slate-950 p-1 rounded-xl border border-slate-200/80 dark:border-slate-800 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setSelectedPuesto('TODOS')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all duration-200 active:scale-95 whitespace-nowrap ${
              selectedPuesto === 'TODOS'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Todos
          </button>
          <button
            onClick={() => setSelectedPuesto('CHOFER')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all duration-200 active:scale-95 whitespace-nowrap ${
              selectedPuesto === 'CHOFER'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Choferes
          </button>
          <button
            onClick={() => setSelectedPuesto('MECANICO')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all duration-200 active:scale-95 whitespace-nowrap ${
              selectedPuesto === 'MECANICO'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Mecánicos
          </button>
          <button
            onClick={() => setSelectedPuesto('INSPECTOR')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all duration-200 active:scale-95 whitespace-nowrap ${
              selectedPuesto === 'INSPECTOR'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Inspectores
          </button>
        </div>

        {/* Búsqueda */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nombre o legajo..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full sm:w-56 bg-slate-50/90 dark:bg-slate-950 border border-slate-200/90 dark:border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-400 transition-all"
          />
        </div>
      </div>

      {/* Grid de Tarjetas de Empleados según Estado */}
      <div key={`${profileTab}-${selectedPuesto}`} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 animate-card-in">
        {filteredEmployees.length === 0 ? (
          <div className="col-span-full p-8 sm:p-10 text-center bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl shadow-card space-y-4">
            <div className="space-y-1">
              <p className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                {approvedEmployees.length === 0 && pendingEmployees.length === 0 && deniedEmployees.length === 0
                  ? '🚀 Base de Datos Limpia — Lista para Cargar tus Datos Reales'
                  : profileTab === 'PENDIENTES'
                  ? 'No hay perfiles pendientes de aprobación en este momento.'
                  : profileTab === 'DENEGADOS'
                  ? 'No hay perfiles denegados registrados.'
                  : 'No se encontraron empleados aprobados con el filtro seleccionado.'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {approvedEmployees.length === 0
                  ? 'Importa tu planilla Excel (.xlsx) o CSV (.csv) con tus choferes, mecánicos e inspectores reales o regístralos manualmente.'
                  : 'Puedes cambiar el filtro o agregar nuevo personal.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {onOpenBulkImport && (
                <button
                  type="button"
                  onClick={onOpenBulkImport}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-all active:scale-95"
                >
                  <Upload className="w-4 h-4" />
                  <span>Importar Personal desde Excel / CSV</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setShowAddModal(true);
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-sm transition-all active:scale-95"
              >
                <UserPlus className="w-4 h-4" />
                <span>Registrar Trabajador Manualmente</span>
              </button>

              {onResetData && approvedEmployees.length === 0 && (
                <button
                  type="button"
                  onClick={onResetData}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-all active:scale-95"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restaurar Datos Demo</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          filteredEmployees.map((emp) => {
            const posConfig = POSITION_CONFIG[emp.puesto];
            const isPending = emp.estadoPerfil === 'PENDIENTE';
            const isDenied = emp.estadoPerfil === 'DENEGADO';

            return (
              <div
                key={emp.id}
                className={`bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-card hover:shadow-card-hover hover:-translate-y-0.5 relative overflow-hidden transition-all duration-200 flex flex-col justify-between ${
                  isPending
                    ? 'border-amber-300/90 dark:border-amber-700/60 bg-gradient-to-br from-white to-amber-50/40 dark:from-slate-900 dark:to-amber-950/10'
                    : isDenied
                    ? 'border-rose-200/90 dark:border-rose-800/40 opacity-80'
                    : posConfig.borderAccent
                }`}
              >
                <div>
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <h3 className="font-extrabold text-slate-900 dark:text-white text-base tracking-tight">
                        {emp.nombre} {emp.apellido}
                      </h3>
                      <div className="flex items-center gap-2 mt-0.5 text-xs">
                        <span className="font-mono text-slate-500 dark:text-slate-400 font-bold">{emp.legajo}</span>
                        <span className="text-slate-300 dark:text-slate-600">•</span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${posConfig.badgeClass}`}>
                          {posConfig.label}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setUploadingForEmpId(emp.id);
                        avatarFileInputRef.current?.click();
                      }}
                      title="Subir o cambiar foto de perfil de este trabajador"
                      className="relative group shrink-0"
                    >
                      {emp.avatarUrl ? (
                        <img
                          src={emp.avatarUrl}
                          alt={`${emp.nombre} ${emp.apellido}`}
                          className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shadow-sm"
                        />
                      ) : (
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-sm ${
                            emp.puesto === 'CHOFER'
                              ? 'bg-gradient-to-br from-sky-500 to-blue-600'
                              : emp.puesto === 'MECANICO'
                              ? 'bg-gradient-to-br from-amber-500 to-orange-600'
                              : 'bg-gradient-to-br from-emerald-500 to-teal-600'
                          }`}
                        >
                          {emp.puesto === 'CHOFER' && <Bus className="w-4 h-4" />}
                          {emp.puesto === 'MECANICO' && <Wrench className="w-4 h-4" />}
                          {emp.puesto === 'INSPECTOR' && <ShieldCheck className="w-4 h-4" />}
                        </div>
                      )}
                      <span className="absolute -bottom-1 -right-1 p-1 rounded-lg bg-slate-900 text-white border border-white dark:border-slate-900 shadow-xs">
                        <Camera className="w-2.5 h-2.5" />
                      </span>
                    </button>
                  </div>

                  {/* Estado de Perfil */}
                  <div className="mb-3">
                    {isPending && (
                      <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200/90 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px] font-semibold flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>Perfil Postulante: Requiere validación de Gerencia</span>
                      </div>
                    )}
                    {isDenied && (
                      <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200/90 dark:border-rose-500/30 text-rose-800 dark:text-rose-300 text-[11px]">
                        <span className="font-bold block">❌ Perfil Denegado</span>
                        <span className="text-[10px] opacity-90">{emp.motivoRechazo || 'Sin motivo especificado.'}</span>
                      </div>
                    )}
                  </div>

                  {/* Detalles, Documentación Habilitante y Preferencia de Turno */}
                  <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
                    {/* Sección de Documentación y Licencias (Chofer, Mecánico, Inspector) */}
                    {(() => {
                      const docSummary = getEmployeeDocumentSummary(emp);
                      return (
                        <div className="space-y-1.5 pb-2 border-b border-slate-100 dark:border-slate-800/60">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1">
                              <FileCheck2 className="w-3.5 h-3.5 text-indigo-500" />
                              <span>Habilitaciones & Licencias:</span>
                            </span>
                            {docSummary.worstState !== 'VIGENTE' && (
                              <button
                                type="button"
                                onClick={() => {
                                  const renewedDocs = (emp.documentacion || []).map((d) => ({
                                    ...d,
                                    fechaVencimiento: '2027-11-27',
                                    renovacionEnTramite: false,
                                  }));
                                  onUpdateEmployee({
                                    ...emp,
                                    documentacion: renewedDocs,
                                  });
                                }}
                                className="px-2 py-0.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold transition-all active:scale-95"
                                title="Registrar renovación anual de documentación"
                              >
                                Renovar +1 Año
                              </button>
                            )}
                          </div>
                          {docSummary.evaluated.map((doc) => (
                            <div
                              key={doc.id}
                              className="flex items-center justify-between gap-2 text-[11px] bg-slate-50/90 dark:bg-slate-950/60 px-2.5 py-1.5 rounded-xl border border-slate-200/70 dark:border-slate-800"
                            >
                              <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                                {doc.titulo}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 tabular-nums ${
                                  doc.estado === 'VENCIDO'
                                    ? 'bg-rose-600 text-white'
                                    : doc.estado === 'POR_VENCER'
                                    ? 'bg-amber-400 text-slate-950'
                                    : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {doc.estado === 'VENCIDO'
                                  ? `VENCIDA (${doc.fechaVencimiento})`
                                  : doc.estado === 'POR_VENCER'
                                  ? `VENCE EN ${doc.diasRestantes}D`
                                  : `AL DÍA (${doc.fechaVencimiento})`}
                              </span>
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>Preferencia:</span>
                      </span>
                      <select
                        value={emp.preferenciaTurno}
                        disabled={isDenied}
                        onChange={(e) => {
                          onUpdateEmployee({
                            ...emp,
                            preferenciaTurno: e.target.value as any,
                          });
                        }}
                        className="bg-slate-50 dark:bg-slate-950 border border-slate-200/90 dark:border-slate-800 rounded-lg px-2 py-1 text-sky-700 dark:text-sky-400 font-bold text-xs cursor-pointer focus:ring-1 focus:ring-sky-500 transition-colors"
                      >
                        <option value="M">Mañana (06:00 - 14:00)</option>
                        <option value="T">Tarde (14:00 - 22:00)</option>
                        <option value="N">Noche (22:00 - 06:00)</option>
                        <option value="ROTATIVO">Rotativo Semanal</option>
                      </select>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>Contacto:</span>
                      </span>
                      <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">{emp.telefono || '381-455-1234'}</span>
                    </div>
                  </div>
                </div>

                {/* Acciones de Validación para el Super Administrador */}
                <div className="pt-3.5 mt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  {isPending ? (
                    <>
                      <button
                        onClick={() => handleApprove(emp)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 active:scale-95 transition-all"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Aceptar Perfil</span>
                      </button>

                      <button
                        onClick={() => handleOpenDenyModal(emp)}
                        className="flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-white hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/40 text-slate-700 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 text-xs font-semibold border border-slate-200/90 dark:border-slate-700 transition-all active:scale-95"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Denegar</span>
                      </button>
                    </>
                  ) : isDenied ? (
                    <button
                      onClick={() => handleApprove(emp)}
                      className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-50 hover:bg-emerald-50 dark:bg-slate-800 dark:hover:bg-emerald-950/40 text-slate-700 hover:text-emerald-600 dark:text-slate-300 dark:hover:text-emerald-400 text-xs font-bold border border-slate-200/90 dark:border-slate-700 transition-all active:scale-95"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reconsiderar y Habilitar</span>
                    </button>
                  ) : (
                    <div className="w-full flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditError(null);
                          setEditingEmployee({
                            ...emp,
                            documentacion: emp.documentacion ? emp.documentacion.map((d) => ({ ...d })) : [],
                          });
                        }}
                        className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 text-[11px] font-bold border border-sky-200/80 dark:border-sky-800 transition-all active:scale-95"
                        title="Editar legajo, contacto, turno y licencias"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenDenyModal(emp)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-slate-50/80 hover:bg-rose-50 dark:bg-slate-950 hover:text-rose-600 text-slate-500 text-[11px] font-medium border border-slate-200/80 dark:border-slate-800 transition-all active:scale-95"
                      >
                        <XCircle className="w-3 h-3 text-slate-400" />
                        <span>Suspender</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Modo Editor Completo de Personal */}
      {editingEmployee && (
        <div
          role="dialog"
          aria-modal="true"
          className="ts-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-sm animate-backdrop"
        >
          <div className="ts-modal-panel bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-3xl w-full max-w-lg max-h-[92dvh] overflow-y-auto shadow-2xl p-6 animate-modal-panel">
            <div className="flex items-center justify-between mb-4 border-b border-slate-200/80 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Pencil className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Modo Editor • {editingEmployee.nombre} {editingEmployee.apellido}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingEmployee(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleanNombre = editingEmployee.nombre.trim();
                const cleanApellido = editingEmployee.apellido.trim();
                const cleanLegajo = editingEmployee.legajo.toUpperCase().trim();
                if (!cleanNombre || !cleanApellido || !cleanLegajo) {
                  setEditError('Nombre, apellido y legajo son obligatorios.');
                  return;
                }
                const duplicate = employees.some(
                  (other) =>
                    other.id !== editingEmployee.id &&
                    other.legajo.toUpperCase().trim() === cleanLegajo
                );
                if (duplicate) {
                  setEditError(`Ya existe otro trabajador con el legajo ${cleanLegajo}.`);
                  return;
                }
                onUpdateEmployee({
                  ...editingEmployee,
                  nombre: cleanNombre,
                  apellido: cleanApellido,
                  legajo: cleanLegajo,
                  email: editingEmployee.email.trim(),
                  telefono: editingEmployee.telefono?.trim() || '381-455-1234',
                });
                setEditingEmployee(null);
                setEditError(null);
              }}
              className="space-y-3.5 text-xs"
            >
              {editError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold">
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Nombre
                  </label>
                  <input
                    type="text"
                    required
                    value={editingEmployee.nombre}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, nombre: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Apellido
                  </label>
                  <input
                    type="text"
                    required
                    value={editingEmployee.apellido}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, apellido: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-semibold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Legajo
                  </label>
                  <input
                    type="text"
                    required
                    value={editingEmployee.legajo}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, legajo: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono font-bold text-slate-900 dark:text-white uppercase"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Puesto
                  </label>
                  <select
                    value={editingEmployee.puesto}
                    onChange={(e) =>
                      setEditingEmployee({
                        ...editingEmployee,
                        puesto: e.target.value as JobPosition,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 font-bold text-slate-900 dark:text-white"
                  >
                    <option value="CHOFER">Chofer</option>
                    <option value="MECANICO">Mecánico</option>
                    <option value="INSPECTOR">Inspector</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Turno Habitual
                  </label>
                  <select
                    value={editingEmployee.preferenciaTurno}
                    onChange={(e) =>
                      setEditingEmployee({
                        ...editingEmployee,
                        preferenciaTurno: e.target.value as Employee['preferenciaTurno'],
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 font-bold text-slate-900 dark:text-white"
                  >
                    <option value="M">Mañana (M)</option>
                    <option value="T">Tarde (T)</option>
                    <option value="N">Noche (N)</option>
                    <option value="ROTATIVO">Rotativo</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={editingEmployee.telefono || ''}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, telefono: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={editingEmployee.email}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, email: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Antigüedad (años)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={editingEmployee.antiguedadAnios ?? 0}
                    onChange={(e) =>
                      setEditingEmployee({
                        ...editingEmployee,
                        antiguedadAnios: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {(editingEmployee.documentacion?.length ?? 0) > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                  <span className="block font-bold text-slate-700 dark:text-slate-300">
                    Vencimientos de Documentación / Licencias:
                  </span>
                  {editingEmployee.documentacion!.map((doc, dIdx) => (
                    <div key={doc.id} className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                        {doc.titulo}
                      </span>
                      <input
                        type="date"
                        value={doc.fechaVencimiento}
                        onChange={(e) => {
                          const nextDocs = [...(editingEmployee.documentacion || [])];
                          nextDocs[dIdx] = { ...doc, fechaVencimiento: e.target.value };
                          setEditingEmployee({ ...editingEmployee, documentacion: nextDocs });
                        }}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-900 dark:text-white"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingEmployee(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Guardar Cambios</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal para Denegar / Inhabilitar Perfil */}
      {denyingEmployee && (
        <div
          role="dialog"
          aria-modal="true"
          className="ts-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-sm animate-backdrop"
        >
          <div className="ts-modal-panel bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-3xl w-full max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl p-6 animate-modal-panel">
            <div className="flex items-center justify-between mb-4 border-b border-slate-200/80 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <XCircle className="w-5 h-5" />
                <span>Denegar / Suspender Perfil</span>
              </h3>
              <button
                type="button"
                onClick={() => setDenyingEmployee(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmDeny} className="space-y-4 text-xs">
              <p className="text-slate-700 dark:text-slate-300">
                Estás por denegar el perfil de{' '}
                <strong className="text-slate-900 dark:text-white">
                  {denyingEmployee.nombre} {denyingEmployee.apellido} ({denyingEmployee.puesto})
                </strong>
                . El empleado no podrá ser asignado a turnos en el diagrama mensual.
              </p>

              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  Motivo de la Denegación:
                </label>
                <textarea
                  required
                  rows={3}
                  value={denyReason}
                  onChange={(e) => setDenyReason(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400 focus:outline-none transition-all"
                  placeholder="Ej: Falta homologación de antecedentes o examen médico..."
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDenyingEmployee(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold shadow-md shadow-rose-600/20 transition-all active:scale-95"
                >
                  Confirmar Denegación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Registrar Nuevo Empleado */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="ts-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-sm animate-backdrop"
        >
          <div className="ts-modal-panel bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-3xl w-full max-w-md max-h-[92dvh] overflow-y-auto shadow-2xl p-6 animate-modal-panel">
            <div className="flex items-center justify-between mb-4 border-b border-slate-200/80 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <span>Alta y Registro de Personal</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
              {formError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Nombre:</label>
                  <input
                    type="text"
                    required
                    value={newNombre}
                    onChange={(e) => {
                      setNewNombre(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-400 focus:outline-none transition-all"
                    placeholder="Lucas"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Apellido:</label>
                  <input
                    type="text"
                    required
                    value={newApellido}
                    onChange={(e) => {
                      setNewApellido(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-400 focus:outline-none transition-all"
                    placeholder="Ceballos"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Legajo:</label>
                  <input
                    type="text"
                    required
                    value={newLegajo}
                    onChange={(e) => {
                      setNewLegajo(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-slate-900 dark:text-white font-mono uppercase focus:bg-white dark:focus:bg-slate-950 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-400 focus:outline-none transition-all"
                    placeholder="CH-120"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Puesto Laboral:</label>
                  <select
                    value={newPuesto}
                    onChange={(e) => setNewPuesto(e.target.value as JobPosition)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-400 focus:outline-none font-medium transition-all"
                  >
                    <option value="CHOFER">Chofer (Línea)</option>
                    <option value="MECANICO">Mecánico (Taller)</option>
                    <option value="INSPECTOR">Inspector (Control)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Preferencia:</label>
                  <select
                    value={newPreferencia}
                    onChange={(e) => setNewPreferencia(e.target.value as any)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-slate-900 dark:text-white focus:bg-white dark:focus:bg-slate-950 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-400 focus:outline-none font-medium transition-all"
                  >
                    <option value="M">Mañana (06:00 - 14:00)</option>
                    <option value="T">Tarde (14:00 - 22:00)</option>
                    <option value="N">Noche (22:00 - 06:00)</option>
                    <option value="ROTATIVO">Rotativo Semanal</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Teléfono:</label>
                  <input
                    type="text"
                    value={newTelefono}
                    onChange={(e) => setNewTelefono(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-slate-900 dark:text-white font-mono focus:bg-white dark:focus:bg-slate-950 focus:ring-2 focus:ring-sky-500/20 focus:border-sky-400 focus:outline-none transition-all"
                    placeholder="381-455-9988"
                  />
                </div>
              </div>

              {/* Estado Inicial de Homologación */}
              <div className="pt-1">
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">
                  Estado Inicial de Validación:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewCrearComo('APROBADO')}
                    className={`p-2 rounded-xl border text-center font-bold transition-all active:scale-95 ${
                      newCrearComo === 'APROBADO'
                        ? 'bg-emerald-50 dark:bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border-emerald-400 dark:border-emerald-500 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    Directamente Aprobado
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewCrearComo('PENDIENTE')}
                    className={`p-2 rounded-xl border text-center font-bold transition-all active:scale-95 ${
                      newCrearComo === 'PENDIENTE'
                        ? 'bg-amber-50 dark:bg-amber-600/20 text-amber-700 dark:text-amber-300 border-amber-400 dark:border-amber-500 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    Pendiente de Aprobación
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold shadow-md shadow-sky-600/20 transition-all active:scale-95"
                >
                  Guardar Personal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
