import {
  FleetSeasonalComparisonSummary,
  HeadwaySimulationResult,
} from './seasonalScheduleEngine';

function formatStatusLabel(status: FleetSeasonalComparisonSummary['comparisons'][number]['status']): string {
  if (status === 'SUBESTIMADO_CRONICO') return 'Teórico Desactualizado';
  if (status === 'AJUSTE_LEVE') return 'Ajuste Leve';
  return 'En Rango';
}

function formatRelevoLabel(
  relevoImpactoMin: number,
  relevoRiesgo: FleetSeasonalComparisonSummary['comparisons'][number]['relevoRiesgo']
): string {
  if (relevoImpactoMin === 0) return 'En horario (0 min)';
  const tag =
    relevoRiesgo === 'CRITICO'
      ? 'Crítico'
      : relevoRiesgo === 'DESFASADO'
      ? 'Desfasado'
      : 'Leve';
  return `+${relevoImpactoMin} min (${tag})`;
}

/**
 * Exporta la tabla de Contrastación Estacional (Teórico vs. Real TrackMe vs. Sugerido)
 * y el impacto en coches necesarios para frecuencia a un archivo Excel (.xlsx).
 */
export async function exportSeasonalContrastToExcel(
  summary: FleetSeasonalComparisonSummary,
  headwaySim: HeadwaySimulationResult
): Promise<void> {
  const XLSX = await import('xlsx');

  const detailRows = summary.comparisons.map((c) => ({
    Unidad: c.interno,
    Patente: c.patente,
    'Teórico Histórico (min)': c.teoricoHistoricoMin,
    'Real Medido (min)': c.realMedidoMin,
    [`Sugerido ${summary.season.shortLabel} (min)`]: c.sugeridoEstacionalMin,
    'Brecha (min)': c.brechaMin,
    'Brecha (%)': `${c.brechaPct}%`,
    'Impacto Relevo': formatRelevoLabel(c.relevoImpactoMin, c.relevoRiesgo),
    Diagnóstico: formatStatusLabel(c.status),
  }));

  const summaryRows = [
    { Indicador: 'Época Seleccionada', Valor: `${summary.season.label} (${summary.season.monthsLabel})` },
    { Indicador: 'Factor Estacional Aplicado', Valor: `x${summary.season.trafficFactor.toFixed(2)}` },
    { Indicador: 'Unidades / Servicios Evaluados', Valor: summary.comparisons.length },
    { Indicador: 'Teórico Histórico Promedio (min)', Valor: summary.promedioTeoricoHistoricoMin },
    { Indicador: 'Real Medido Promedio (min)', Valor: summary.promedioRealMedidoMin },
    { Indicador: `Sugerido ${summary.season.shortLabel} Promedio (min)`, Valor: summary.promedioSugeridoEstacionalMin },
    { Indicador: 'Brecha Promedio (min)', Valor: `+${summary.brechaPromedioMin}` },
    { Indicador: 'Unidades con Teórico Desactualizado', Valor: summary.unidadesSubestimadasCount },
    { Indicador: 'Frecuencia Objetivo Simulada (min)', Valor: headwaySim.targetHeadwayMin },
    { Indicador: 'Coches Necesarios (Teórico Histórico)', Valor: headwaySim.teoricoCochesNecesarios },
    { Indicador: `Coches Necesarios (Real ${summary.season.shortLabel})`, Valor: headwaySim.sugeridoCochesNecesarios },
    { Indicador: 'Coches Adicionales Requeridos', Valor: headwaySim.cochesAdicionales },
  ];

  const wb = XLSX.utils.book_new();
  const wsDetail = XLSX.utils.json_to_sheet(detailRows);
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);

  wsDetail['!cols'] = [
    { wch: 16 },
    { wch: 16 },
    { wch: 22 },
    { wch: 18 },
    { wch: 24 },
    { wch: 14 },
    { wch: 12 },
    { wch: 22 },
    { wch: 22 },
  ];
  wsSummary['!cols'] = [{ wch: 38 }, { wch: 32 }];

  XLSX.utils.book_append_sheet(wb, wsDetail, 'Contrastacion Unidades');
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen y Frecuencia');

  const dateStr = new Date().toISOString().slice(0, 10);
  const seasonSlug = summary.season.id.toLowerCase();
  XLSX.writeFile(wb, `Contrastacion_Horarios_${seasonSlug}_${dateStr}.xlsx`);
}

/**
 * Genera y descarga un informe PDF ejecutivo con la Contrastación Estacional
 * y la simulación de coches necesarios para mantener la frecuencia objetivo.
 */
export async function exportSeasonalContrastToPdf(
  summary: FleetSeasonalComparisonSummary,
  headwaySim: HeadwaySimulationResult
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const autoTableModule = await import('jspdf-autotable');
  const autoTable = autoTableModule.default;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const emissionDate = new Date().toLocaleString('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  // Encabezado Corporativo
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('TurnoSmart • Contrastación Teórico vs. Tránsito Real', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(199, 210, 254);
  doc.text(
    `Época: ${summary.season.label} (${summary.season.monthsLabel}) • Factor x${summary.season.trafficFactor.toFixed(2)}`,
    14,
    20
  );
  doc.setTextColor(148, 163, 184);
  doc.text(`Emitido: ${emissionDate}`, pageWidth - 14, 20, { align: 'right' });

  // Resumen KPIs + Simulador de Frecuencia
  autoTable(doc, {
    startY: 36,
    head: [['Indicador Operativo', 'Valor Calculado']],
    body: [
      ['Teórico Histórico Promedio', `${summary.promedioTeoricoHistoricoMin} min`],
      ['Real Medido Promedio (TrackMe)', `${summary.promedioRealMedidoMin} min`],
      [`Sugerido ${summary.season.shortLabel} Promedio`, `${summary.promedioSugeridoEstacionalMin} min`],
      ['Brecha Promedio vs. Teórico', `+${summary.brechaPromedioMin} min`],
      [
        `Coches para Frecuencia cada ${headwaySim.targetHeadwayMin} min`,
        `${headwaySim.sugeridoCochesNecesarios} coches (Teórico: ${headwaySim.teoricoCochesNecesarios} • Adicionales: +${headwaySim.cochesAdicionales})`,
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [79, 70, 229], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 78 } },
    margin: { left: 14, right: 14 },
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 85;

  // Tabla detallada por unidad
  autoTable(doc, {
    startY: lastY + 8,
    head: [
      [
        'Unidad',
        'Teórico',
        'Real',
        `Sug. ${summary.season.shortLabel}`,
        'Brecha',
        'Relevo Est.',
        'Diagnóstico',
      ],
    ],
    body: summary.comparisons.map((c) => [
      `${c.interno} (${c.patente})`,
      `${c.teoricoHistoricoMin} min`,
      `${c.realMedidoMin} min`,
      `${c.sugeridoEstacionalMin} min`,
      `+${c.brechaMin}m (${c.brechaPct}%)`,
      formatRelevoLabel(c.relevoImpactoMin, c.relevoRiesgo),
      formatStatusLabel(c.status),
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    margin: { left: 14, right: 14 },
  });

  const dateStr = new Date().toISOString().slice(0, 10);
  const seasonSlug = summary.season.id.toLowerCase();
  doc.save(`Contrastacion_Horarios_${seasonSlug}_${dateStr}.pdf`);
}
