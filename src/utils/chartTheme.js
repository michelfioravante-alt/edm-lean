import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    PointElement,
    LineElement,
    ArcElement,
    Filler,
    Tooltip,
    Legend,
    Title,
} from 'chart.js';

ChartJS.register(
    CategoryScale,
    LinearScale,
    BarElement,
    PointElement,
    LineElement,
    ArcElement,
    Filler,
    Tooltip,
    Legend,
    Title,
);

const PALETAS = {
    dark: {
        brand: '#D97D3D',
        brandSoft: 'rgba(217,125,61,0.18)',
        ink: '#E7E9ED',
        muted: '#7B808F',
        faint: '#565B68',
        grid: 'rgba(255,255,255,0.045)',
        surface: '#111318',
        tooltipBg: 'rgba(18, 21, 28, 0.94)',
        tooltipBody: '#C5C8D0',
        tooltipBorder: 'rgba(255,255,255,0.08)',
        ok: '#4A9D74',
        alert: '#C85558',
        warn: '#C99A4A',
        steel: '#8B90A0',
    },
    light: {
        brand: '#C96B2B',
        brandSoft: 'rgba(201,107,43,0.16)',
        ink: '#141821',
        muted: '#4D5566',
        faint: '#6C7588',
        grid: 'rgba(20,24,33,0.07)',
        surface: '#FFFFFF',
        tooltipBg: 'rgba(20, 24, 33, 0.94)',
        tooltipBody: '#E7E9ED',
        tooltipBorder: 'rgba(20,24,33,0.12)',
        ok: '#2E855A',
        alert: '#C03F43',
        warn: '#B57F26',
        steel: '#647085',
    },
};

export const CHART = {
    ...PALETAS.dark,
    series: ['#D97D3D', '#4A9D74', '#5B8DEF', '#C99A4A', '#C85558', '#8A6A4A', '#6B7080'],
};

const FONT = "'IBM Plex Sans', sans-serif";
const MONO = "'IBM Plex Mono', ui-monospace, monospace";

export function applyChartTheme(mode = 'dark') {
    const p = mode === 'light' ? PALETAS.light : PALETAS.dark;
    Object.assign(CHART, p);
    ChartJS.defaults.color = p.muted;
    ChartJS.defaults.plugins.legend.labels.color = p.muted;
    ChartJS.defaults.plugins.tooltip.backgroundColor = p.tooltipBg;
    ChartJS.defaults.plugins.tooltip.titleColor = '#F3F5F8';
    ChartJS.defaults.plugins.tooltip.bodyColor = p.tooltipBody;
    ChartJS.defaults.plugins.tooltip.borderColor = p.tooltipBorder;
}

ChartJS.defaults.font.family = FONT;
ChartJS.defaults.font.size = 11;
ChartJS.defaults.font.weight = '500';
ChartJS.defaults.borderColor = 'transparent';
ChartJS.defaults.animation = {
    duration: 600,
    easing: 'easeOutQuart',
};
ChartJS.defaults.layout.padding = { top: 4, right: 4, bottom: 2, left: 2 };
ChartJS.defaults.plugins.legend.labels.usePointStyle = true;
ChartJS.defaults.plugins.legend.labels.pointStyle = 'rectRounded';
ChartJS.defaults.plugins.legend.labels.boxWidth = 8;
ChartJS.defaults.plugins.legend.labels.boxHeight = 8;
ChartJS.defaults.plugins.legend.labels.padding = 16;
ChartJS.defaults.plugins.tooltip.enabled = true;
ChartJS.defaults.plugins.tooltip.borderWidth = 1;
ChartJS.defaults.plugins.tooltip.cornerRadius = 8;
ChartJS.defaults.plugins.tooltip.padding = 12;
ChartJS.defaults.plugins.tooltip.displayColors = true;
ChartJS.defaults.plugins.tooltip.boxPadding = 4;
ChartJS.defaults.plugins.tooltip.titleFont = { family: FONT, size: 12, weight: '600' };
ChartJS.defaults.plugins.tooltip.bodyFont = { family: MONO, size: 11, weight: '500' };
ChartJS.defaults.elements.bar.borderRadius = 5;
ChartJS.defaults.elements.bar.borderSkipped = false;
ChartJS.defaults.elements.line.tension = 0.38;
ChartJS.defaults.elements.line.borderWidth = 2.25;
ChartJS.defaults.elements.point.radius = 0;
ChartJS.defaults.elements.point.hoverRadius = 5;
ChartJS.defaults.elements.point.hitRadius = 12;
ChartJS.defaults.elements.point.hoverBorderWidth = 2;

if (typeof window !== 'undefined') {
    const initial = localStorage.getItem('edm_theme') === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = initial;
    applyChartTheme(initial);
} else {
    applyChartTheme('dark');
}

export function vGradient(ctx, from, to) {
    const { chart, chartArea } = ctx;
    if (!chartArea) return from;
    const g = chart.ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
}

export function hGradient(ctx, from, to) {
    const { chart, chartArea } = ctx;
    if (!chartArea) return from;
    const g = chart.ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
}

export function areaGradient(ctx, color) {
    const { chart, chartArea } = ctx;
    if (!chartArea) return color;
    const g = chart.ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(17,19,24,0)');
    return g;
}

export function scaleY(tickFn) {
    return {
        beginAtZero: true,
        border: { display: false },
        grid: { color: CHART.grid, drawTicks: false },
        ticks: {
            color: CHART.faint,
            font: { family: MONO, size: 10 },
            padding: 8,
            maxTicksLimit: 5,
            callback: tickFn || ((v) => v),
        },
    };
}

export function scaleX(opts = {}) {
    return {
        border: { display: false },
        grid: { display: false },
        ticks: {
            color: CHART.faint,
            font: { size: 10, weight: '500' },
            maxRotation: opts.maxRotation ?? 0,
            autoSkip: true,
            autoSkipPadding: 8,
            ...opts.ticks,
        },
    };
}

export function barOpts({ horizontal = false, legend = false, tickY, tickX } = {}) {
    return {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: horizontal ? 'y' : 'x',
        interaction: { mode: 'index', intersect: false },
        plugins: {
            legend: { display: !!legend, position: 'top', align: 'end' },
        },
        scales: horizontal
            ? { x: scaleY(tickX || tickY), y: scaleX() }
            : { y: scaleY(tickY), x: scaleX() },
    };
}

export function lineOpts({ legend = true, tickY } = {}) {
    return {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: legend, position: 'top', align: 'end' } },
        scales: { y: scaleY(tickY), x: scaleX({ maxRotation: 32 }) },
    };
}

export function doughnutOpts({ cutout = '74%' } = {}) {
    return {
        responsive: true,
        maintainAspectRatio: false,
        cutout,
        plugins: {
            legend: {
                position: 'bottom',
                labels: { padding: 14, color: CHART.muted },
            },
        },
        animation: { animateRotate: true, animateScale: true, duration: 700 },
    };
}
