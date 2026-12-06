'use client';

import {
  Chart as ChartJS,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
} from 'chart.js';
import { Radar, Line, Bar } from 'react-chartjs-2';

ChartJS.register(
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement
);

export function TopicRadarChart({
  labels,
  studentScores,
  cohortAverages,
}: {
  labels: string[];
  studentScores: number[];
  cohortAverages: number[];
}) {
  return (
    <div className="h-[270px] sm:h-[320px] w-full">
      <Radar
        data={{
          labels,
          datasets: [
            {
              label: 'Skor Mahasiswa',
              data: studentScores,
              backgroundColor: 'rgba(37, 99, 235, 0.14)',
              borderColor: '#2563EB',
              borderWidth: 2,
              pointBackgroundColor: '#2563EB',
              pointBorderColor: '#FFFFFF',
              pointRadius: 4,
            },
            {
              label: 'Rata-rata Kelas',
              data: cohortAverages,
              backgroundColor: 'rgba(100, 116, 139, 0.06)',
              borderColor: '#64748B',
              borderWidth: 1.5,
              borderDash: [5, 4],
              pointBackgroundColor: '#64748B',
              pointRadius: 3,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                boxWidth: 12,
                color: '#475569',
                font: { family: 'Inter, sans-serif', size: 12 },
              },
            },
          },
          scales: {
            r: {
              min: 0,
              max: 100,
              ticks: {
                stepSize: 20,
                color: '#64748B',
                backdropColor: 'transparent',
                font: { family: 'JetBrains Mono, monospace', size: 10 },
              },
              grid: {
                color: 'rgba(15, 23, 42, 0.08)',
              },
              angleLines: {
                color: 'rgba(15, 23, 42, 0.08)',
              },
              pointLabels: {
                color: '#0F172A',
                font: { family: 'Inter, sans-serif', size: 12, weight: 500 },
              },
            },
          },
        }}
      />
    </div>
  );
}

export function YearlyTrendLineChart({
  years,
  scores,
  passingGrade = 70,
}: {
  years: string[];
  scores: number[];
  passingGrade?: number;
}) {
  return (
    <div className="h-[250px] sm:h-[300px] w-full">
      <Line
        data={{
          labels: years,
          datasets: [
            {
              label: 'Capaian Tahunan (%)',
              data: scores,
              borderColor: '#2563EB',
              backgroundColor: 'rgba(37, 99, 235, 0.1)',
              borderWidth: 2.25,
              pointBackgroundColor: '#2563EB',
              pointBorderColor: '#FFFFFF',
              pointBorderWidth: 2,
              pointRadius: 5,
              tension: 0.25,
              fill: true,
            },
            {
              label: `Batas KKM (${passingGrade}%)`,
              data: years.map(() => passingGrade),
              borderColor: '#94A3B8',
              borderWidth: 1.25,
              borderDash: [6, 4],
              pointRadius: 0,
              fill: false,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                boxWidth: 12,
                color: '#475569',
                font: { family: 'Inter, sans-serif', size: 12 },
              },
            },
          },
          scales: {
            y: {
              min: 0,
              max: 100,
              grid: { color: 'rgba(15, 23, 42, 0.06)' },
              ticks: {
                color: '#64748B',
                font: { family: 'JetBrains Mono, monospace', size: 11 },
                callback: (val) => `${val}%`,
              },
            },
            x: {
              grid: { display: false },
              ticks: {
                color: '#0F172A',
                font: { family: 'JetBrains Mono, monospace', size: 12 },
              },
            },
          },
        }}
      />
    </div>
  );
}

export function CohortTopicBarChart({
  topics,
}: {
  topics: Array<{ name: string; average: number }>;
}) {
  const dynamicHeight = Math.max(240, topics.length * 46);
  return (
    <div className="w-full" style={{ height: `${Math.min(dynamicHeight, 380)}px` }}>
      <Bar
        data={{
          labels: topics.map((t) =>
            t.name.length > 18 ? `${t.name.slice(0, 16)}…` : t.name
          ),
          datasets: [
            {
              label: 'Rata-rata Penguasaan (%)',
              data: topics.map((t) => t.average),
              backgroundColor: topics.map((t) =>
                t.average < 60 ? '#DC2626' : '#2563EB'
              ),
              borderRadius: 6,
              barThickness: 20,
            },
          ],
        }}
        options={{
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title: (items) => topics[items[0]?.dataIndex ?? 0]?.name ?? '',
                label: (ctx) => ` Rata-rata: ${ctx.parsed.x}%`,
              },
            },
          },
          scales: {
            x: {
              min: 0,
              max: 100,
              grid: { color: 'rgba(15, 23, 42, 0.06)' },
              ticks: {
                color: '#64748B',
                font: { family: 'JetBrains Mono, monospace', size: 11 },
                callback: (v) => `${v}%`,
              },
            },
            y: {
              grid: { display: false },
              ticks: {
                color: '#0F172A',
                font: { family: 'Inter, sans-serif', size: 11, weight: 500 },
              },
            },
          },
        }}
      />
    </div>
  );
}
