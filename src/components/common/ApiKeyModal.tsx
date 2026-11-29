import React, { useState, useEffect } from 'react';
import { Key, X, CheckCircle2, ExternalLink, Shield, MapPin, Sparkles } from 'lucide-react';
import { storageService } from '../../services/storageService';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onKeySaved: (geminiKey: string, googleMapsKey?: string) => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  onKeySaved,
}) => {
  const [geminiKey, setGeminiKey] = useState(() => storageService.getApiKey());
  const [mapsKey, setMapsKey] = useState(() => storageService.getGoogleMapsApiKey());
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setGeminiKey(storageService.getApiKey());
      setMapsKey(storageService.getGoogleMapsApiKey());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    storageService.saveApiKey(geminiKey);
    storageService.saveGoogleMapsApiKey(mapsKey);
    onKeySaved(geminiKey, mapsKey);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="ts-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-sm animate-backdrop"
    >
      <div className="ts-modal-panel bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-3xl w-full max-w-lg max-h-[92dvh] overflow-y-auto shadow-2xl p-5 sm:p-6 animate-modal-panel">
        <div className="flex items-center justify-between mb-4 border-b border-slate-200/80 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/50">
              <Key className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Claves API: Google Maps & Gemini AI
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tránsito en vivo (Routes API) y Optimización Generativa
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          {/* 1. Google Maps Platform API Key / Demo Key */}
          <div className="p-3.5 rounded-2xl bg-sky-50/60 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/50 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>1. Google Maps Platform API Key (Tránsito y Flota)</span>
              </span>
              <a
                href="https://mapsplatform.google.com/maps-demo-key?utm_campaign=gmp_git_agentskills_v1"
                target="_blank"
                rel="noreferrer"
                className="text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1 text-[11px] font-bold"
              >
                <span>Maps Demo Key Gratis</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              Activa el mapa interactivo con <strong>AdvancedMarkerElement</strong> y el cálculo real de demoras con <strong>Google Routes API (computeRoutes)</strong>. Si lo dejas vacío, TurnoSmart utiliza el <strong>Radar y Simulador de Telemetría Local</strong>.
            </p>
            <input
              type="password"
              value={mapsKey}
              onChange={(e) => setMapsKey(e.target.value)}
              placeholder="AIzaSy... (Maps Demo Key o Cloud API Key)"
              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-slate-900 dark:text-white font-mono focus:ring-2 focus:ring-sky-500/20 focus:border-sky-400 focus:outline-none transition-all"
            />
          </div>

          {/* 2. Google Gemini AI Studio API Key */}
          <div className="p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-800/50 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>2. Google Gemini API Key (Optimizador de Turnos)</span>
              </span>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 text-[11px] font-bold"
              >
                <span>AI Studio Key</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              Opcional: El sistema incluye un <strong>Motor Heurístico 5x2 Autónomo</strong> (100% offline). Agrega tu clave si deseas usar <strong>Google Gemini Flash</strong>.
            </p>
            <input
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="AIzaSy... (Google AI Studio Key)"
              className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-slate-900 dark:text-white font-mono focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 focus:outline-none transition-all"
            />
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-[11px]">
              <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Guardado local en el navegador. En producción recuerda restringir tu clave por HTTP referrer.</span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold transition-all active:scale-95"
            >
              Cerrar
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold shadow-md shadow-sky-600/20 transition-all active:scale-95"
            >
              {saved ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  <span>¡Claves Guardadas!</span>
                </>
              ) : (
                <span>Guardar Configuración</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

