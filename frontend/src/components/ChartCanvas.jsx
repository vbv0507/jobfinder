import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';

const PALETTE = ['#25664d', '#416b91', '#946518', '#6c7871', '#287451', '#b14b4b'];

function applyWorkspacePalette(type, data) {
  const circular = ['pie', 'doughnut', 'polarArea'].includes(type);
  return {
    ...data,
    datasets: (data?.datasets || []).map((ds, idx) => ({
      ...ds,
      borderColor: circular ? '#ffffff' : PALETTE[idx % PALETTE.length],
      backgroundColor: circular ? PALETTE : PALETTE[idx % PALETTE.length],
      borderWidth: circular ? 2 : 1.5,
    })),
  };
}

Chart.defaults.color = '#6c7871';
Chart.defaults.font.family = "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

export default function ChartCanvas({ type, data, options, className = '' }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current) return undefined;
    chartRef.current = new Chart(canvasRef.current, {
      type,
      data: applyWorkspacePalette(type, data),
      options,
    });
    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
    // Recreate only when chart type changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.data = applyWorkspacePalette(type, data);
    if (options) chartRef.current.options = options;
    chartRef.current.update();
  }, [type, data, options]);

  return <canvas ref={canvasRef} className={className} />;
}
