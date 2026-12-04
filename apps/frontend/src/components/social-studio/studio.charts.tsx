'use client';

import { FC, useEffect, useMemo, useRef } from 'react';
import DrawChart from 'chart.js/auto';
import useCookie from 'react-use-cookie';
import clsx from 'clsx';

export interface StudioChartPoint {
  date: string;
  value: number | null;
}

const shortDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(+date)) return value;
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
  }).format(date);
};

const longDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(+date)) return value;
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
};

const defaultFormat = (value: number) =>
  new Intl.NumberFormat('fr-FR', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);

export const StudioLineChart: FC<{
  points: StudioChartPoint[];
  label: string;
  formatValue?: (value: number) => string;
  className?: string;
  emptyLabel?: string;
}> = ({
  points,
  label,
  formatValue = defaultFormat,
  className,
  emptyLabel = 'Aucun relevé exploitable sur cette métrique',
}) => {
  const [mode] = useCookie('mode', 'dark');
  const ref = useRef<HTMLCanvasElement>(null);
  const values = useMemo(() => points.map((point) => point.value), [points]);
  const numericValues = useMemo(
    () => values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value)),
    [values]
  );
  const average = useMemo(
    () =>
      numericValues.length
        ? numericValues.reduce((all, value) => all + value, 0) / numericValues.length
        : null,
    [numericValues]
  );
  const peak = useMemo(
    () =>
      points.reduce(
        (best, point) =>
          typeof point.value === 'number' && (!best || point.value > (best.value || 0))
            ? point
            : best,
        undefined as StudioChartPoint | undefined
      ),
    [points]
  );

  useEffect(() => {
    if (!ref.current || !numericValues.length) return;
    const dark = mode === 'dark';
    const text = dark ? '#999999' : '#777b7f';
    const grid = dark ? '#2b2b2b' : '#e7e9eb';
    const chart = new DrawChart(ref.current, {
      type: 'line',
      data: {
        labels: points.map((point) => point.date),
        datasets: [
          {
            label,
            data: values,
            borderColor: '#00c896',
            borderWidth: 2,
            backgroundColor(context) {
              const { ctx, chartArea } = context.chart;
              if (!chartArea) return 'transparent';
              const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
              gradient.addColorStop(0, 'rgba(0, 200, 150, 0.18)');
              gradient.addColorStop(1, 'rgba(0, 200, 150, 0)');
              return gradient;
            },
            fill: true,
            tension: 0.32,
            spanGaps: false,
            pointRadius: 2,
            pointHoverRadius: 5,
            pointBackgroundColor: '#00c896',
            pointHoverBackgroundColor: '#00c896',
            pointHoverBorderColor: dark ? '#1e1d1d' : '#ffffff',
            pointHoverBorderWidth: 2,
          },
          ...(average !== null
            ? [
                {
                  label: 'Moyenne',
                  data: points.map(() => average),
                  borderColor: text,
                  borderWidth: 1,
                  borderDash: [4, 4],
                  pointRadius: 0,
                  pointHoverRadius: 0,
                  fill: false,
                },
              ]
            : []),
        ],
      },
      options: {
        maintainAspectRatio: false,
        responsive: true,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: text,
              maxTicksLimit: 7,
              maxRotation: 0,
              callback(value) {
                return shortDate(points[Number(value)]?.date || '');
              },
            },
          },
          y: {
            beginAtZero: true,
            grid: { color: grid },
            border: { display: false },
            ticks: {
              color: text,
              maxTicksLimit: 5,
              callback(value) {
                return formatValue(Number(value));
              },
            },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: dark ? '#1e1d1d' : '#ffffff',
            titleColor: dark ? '#ffffff' : '#000000',
            bodyColor: dark ? '#9c9c9c' : '#777b7f',
            borderColor: grid,
            borderWidth: 1,
            padding: 10,
            cornerRadius: 8,
            displayColors: false,
            callbacks: {
              title(items) {
                return longDate(points[items[0]?.dataIndex]?.date || '');
              },
              label(item) {
                if (item.raw === null) return `${item.dataset.label} : indisponible`;
                return `${item.dataset.label} : ${formatValue(Number(item.raw))}`;
              },
            },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [points, values, numericValues.length, average, label, formatValue, mode]);

  if (!points.length || !numericValues.length) {
    return (
      <div className="h-[250px] mobile:h-[190px] rounded-[12px] border border-dashed border-newTableBorder flex items-center justify-center text-center px-[20px] text-[13px] text-textItemBlur">
        {emptyLabel}. Les valeurs manquantes ne sont pas converties en zéro.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[10px] min-w-0">
      <div className="flex items-center justify-between gap-[10px] text-[12px] text-textItemBlur">
        <span className="font-[700] text-newTextColor">{label}</span>
        {!!peak && typeof peak.value === 'number' && (
          <span className="truncate">
            Pic : {formatValue(peak.value)} le {shortDate(peak.date)}
          </span>
        )}
      </div>
      <div className={clsx('h-[280px] mobile:h-[210px]', className)}>
        <canvas ref={ref} />
      </div>
    </div>
  );
};

export const StudioBarChart: FC<{
  points: Array<{ date: string; value: number }>;
  label: string;
  className?: string;
}> = ({ points, label, className }) => {
  const [mode] = useCookie('mode', 'dark');
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!ref.current || !points.length) return;
    const dark = mode === 'dark';
    const text = dark ? '#999999' : '#777b7f';
    const grid = dark ? '#2b2b2b' : '#e7e9eb';
    const chart = new DrawChart(ref.current, {
      type: 'bar',
      data: {
        labels: points.map((point) => point.date),
        datasets: [
          {
            label,
            data: points.map((point) => point.value),
            backgroundColor: 'rgba(0, 168, 132, 0.72)',
            hoverBackgroundColor: '#00c896',
            borderRadius: 7,
            maxBarThickness: 34,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        responsive: true,
        animation: false,
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: text,
              maxTicksLimit: 8,
              maxRotation: 0,
              callback(value) {
                return shortDate(points[Number(value)]?.date || '');
              },
            },
          },
          y: {
            beginAtZero: true,
            grid: { color: grid },
            border: { display: false },
            ticks: {
              color: text,
              precision: 0,
              maxTicksLimit: 5,
            },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: dark ? '#1e1d1d' : '#ffffff',
            titleColor: dark ? '#ffffff' : '#000000',
            bodyColor: dark ? '#9c9c9c' : '#777b7f',
            borderColor: grid,
            borderWidth: 1,
            padding: 10,
            cornerRadius: 8,
            displayColors: false,
            callbacks: {
              title(items) {
                return longDate(points[items[0]?.dataIndex]?.date || '');
              },
              label(item) {
                return `${label} : ${defaultFormat(Number(item.raw))}`;
              },
            },
          },
        },
      },
    });
    return () => chart.destroy();
  }, [points, label, mode]);

  if (!points.length) {
    return (
      <div className="h-[190px] rounded-[12px] border border-dashed border-newTableBorder flex items-center justify-center text-center px-[20px] text-[13px] text-textItemBlur">
        Aucune publication ne correspond à cette période et à ces filtres.
      </div>
    );
  }

  return (
    <div className={clsx('h-[220px] mobile:h-[180px]', className)}>
      <canvas ref={ref} />
    </div>
  );
};
