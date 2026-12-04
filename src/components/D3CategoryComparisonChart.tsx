import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';

interface CategoryDataPoint {
  category: string;
  label: string;
  requestsCount: number;
  totalRevenue: number;
  averageRating: number;
}

interface D3CategoryComparisonChartProps {
  data: CategoryDataPoint[];
}

export const D3CategoryComparisonChart: React.FC<D3CategoryComparisonChartProps> = ({ data }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [metric, setMetric] = useState<'requestsCount' | 'totalRevenue' | 'averageRating'>('requestsCount');
  const [tooltip, setTooltip] = useState<{ x: number; y: number; title: string; val: string } | null>(null);

  useEffect(() => {
    if (!svgRef.current || data.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const width = 600;
    const height = 300;
    const margin = { top: 20, right: 20, bottom: 50, left: 60 };

    svg.attr('viewBox', `0 0 ${width} ${height}`);

    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const x = d3
      .scaleBand()
      .domain(data.map((d) => d.label))
      .range([0, innerWidth])
      .padding(0.3);

    const yMax = d3.max(data, (d) => d[metric]) || 10;
    const y = d3
      .scaleLinear()
      .domain([0, yMax * 1.1])
      .nice()
      .range([innerHeight, 0]);

    // Axes
    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x))
      .selectAll('text')
      .attr('transform', 'rotate(-15)')
      .style('text-anchor', 'end')
      .attr('fill', '#64748b')
      .style('font-size', '10px');

    g.append('g')
      .call(d3.axisLeft(y).ticks(5))
      .selectAll('text')
      .attr('fill', '#64748b')
      .style('font-size', '10px');

    // Bars
    const bars = g
      .selectAll('.bar')
      .data(data)
      .enter()
      .append('rect')
      .attr('class', 'bar transition-all duration-500')
      .attr('x', (d) => x(d.label) || 0)
      .attr('y', innerHeight)
      .attr('width', x.bandwidth())
      .attr('height', 0)
      .attr('fill', '#0C74C9')
      .attr('rx', 6)
      .on('mouseenter', (event, d) => {
        const valFormatted =
          metric === 'totalRevenue'
            ? `${d[metric].toLocaleString('fr-FR')} FCFA`
            : metric === 'averageRating'
            ? `${d[metric]}/5`
            : `${d[metric]} demandes`;

        setTooltip({
          x: event.offsetX,
          y: event.offsetY - 40,
          title: d.label,
          val: valFormatted,
        });
      })
      .on('mouseleave', () => setTooltip(null));

    const rafId = window.requestAnimationFrame(() => {
      bars
        .attr('y', (d) => y(d[metric]))
        .attr('height', (d) => Math.max(0, innerHeight - y(d[metric])));
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [data, metric]);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Analyse D3.js — Comparaison par Filière
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Comparaison comparative des prestations à Niamey
          </p>
        </div>

        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMetric('requestsCount')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              metric === 'requestsCount'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Volume
          </button>
          <button
            type="button"
            onClick={() => setMetric('totalRevenue')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              metric === 'totalRevenue'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Revenus (FCFA)
          </button>
          <button
            type="button"
            onClick={() => setMetric('averageRating')}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              metric === 'averageRating'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Note ★
          </button>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto flex justify-center">
        <svg ref={svgRef} className="w-full max-w-2xl h-auto" />

        {tooltip && (
          <div
            className="absolute z-20 px-3 py-2 bg-slate-900 text-white text-xs rounded-xl shadow-lg pointer-events-none transform -translate-x-1/2"
            style={{ left: tooltip.x, top: tooltip.y }}
          >
            <p className="font-bold">{tooltip.title}</p>
            <p className="font-mono text-emerald-400">{tooltip.val}</p>
          </div>
        )}
      </div>
    </div>
  );
};
