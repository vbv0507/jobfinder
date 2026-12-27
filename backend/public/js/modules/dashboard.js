import { createSocket } from './socketClient.js';

let isRunning = false;
let charts = {};
let currentMetrics = {};
let socket = null;

document.addEventListener('DOMContentLoaded', () => {
    initSocket();
    initButtons();
    initCharts();
});

async function initSocket() {
    try {
        socket = await createSocket();
    } catch (error) {
        console.error(error);
        updateConnectionStatus("Disconnected");
        return;
    }

    // Connection Status handling
    socket.on('connect', () => {
        updateConnectionStatus("🟢 Connected");
        // Ask for the current state to avoid missing init payloads sent prior to listener attachment
        socket.emit('dashboard:refresh');
    });
    socket.on('disconnect', () => updateConnectionStatus("Disconnected"));
    socket.on('connect_error', () => updateConnectionStatus("Reconnecting"));

    socket.on('dashboard:init', (payload) => {
        currentMetrics = payload.metrics || {};
        updateDOM(payload);
        updateButtons(payload.pipeline?.running);
        updateCharts(payload.charts || {});
    });

    socket.on('dashboard:update', (payload) => {
        if (payload.metrics) currentMetrics = payload.metrics;
        updateDOM(payload);
        updateCharts(payload.charts || {});
    });

    socket.on('pipeline:update', (payload) => {
        updateDOM(payload);
        updateButtons(payload.pipeline?.running);
    });

    socket.on('pipeline:init', (pipeline) => {
        updateDOM({ pipeline });
        updateButtons(pipeline?.running);
    });

    socket.on('analytics:update', (payload) => {
        currentMetrics = payload.metrics || currentMetrics;
        updateDOM({
            metrics: currentMetrics,
            historicalSearchMetrics: payload.historicalSearchMetrics
        });
        updateCharts(payload.charts || {});
    });
    
    socket.on('validation_funnel_update', (payload) => {
        // payload = { company, funnel: { parsed, duplicate, ..., passed, aiEvaluated, aiRejected, matched, saved } }
        updateFunnelChart(payload.company, payload.funnel);
    });

    socket.on('pipeline:started', () => {
        isRunning = true;
        updateButtons(true);
    });

    socket.on('pipeline:finished', () => {
        isRunning = false;
        updateButtons(false);
    });

    socket.on('pipeline:stopped', () => {
        isRunning = false;
        updateButtons(false);
    });

    socket.on('pipeline:error', (payload) => {
        updateConnectionStatus(payload?.message || payload || "Pipeline error");
        isRunning = false;
        updateButtons(false);
    });
}

function updateConnectionStatus(text) {
    const el = document.getElementById('socket-status');
    if (el) el.innerText = text;
}

function updateDOM(data) {
    if (data.metrics) currentMetrics = data.metrics;


    const pipeline = data.pipeline || {};
    const metrics = currentMetrics;

    const aiSuccessRate = metrics["AI Evaluations"] > 0
        ? Math.round((metrics["Matched Jobs"] / metrics["AI Evaluations"]) * 100)
        : null;

    const hasCacheActivity = metrics["Actually Scraped"] > 0 || metrics["Cached Companies"] > 0;
    const cacheHitRate = hasCacheActivity
        ? Math.round((metrics["Cached Companies"] / ((metrics["Actually Scraped"] || 0) + (metrics["Cached Companies"] || 0))) * 100)
        : null;

    const totalScraped = metrics["Actually Scraped"] || 0;
    const successful = metrics["Successful Companies"] || 0;
    const healthScore = totalScraped > 0 ? Math.round((successful / totalScraped) * 100) : null;

    const statsMap = {
        'stat-health-score': healthScore === null ? 'N/A' : healthScore + "%",
        'stat-health-trend': healthScore === null ? 'No data' : (healthScore >= 90 ? 'Healthy' : (healthScore >= 70 ? 'Degraded' : 'Critical')),
        'stat-ai-accuracy': aiSuccessRate === null ? 'N/A' : aiSuccessRate + '%',
        'stat-cache-hit': cacheHitRate === null ? 'N/A' : cacheHitRate + '%',
        'stat-discovery-success': "N/A",

        // Live Pipeline Stats
        'metric-companies': pipeline.running ? `${pipeline.companyIndex} / ${pipeline.totalCompanies}` : (pipeline.totalCompanies || metrics["Actually Scraped"]),

        'metric-healthy': metrics["Successful Companies"] || 0,
        'metric-failed': metrics["Failed Companies"] || 0,
        'metric-parser-err': metrics["Parser Failures"] || 0,
        'metric-ats-changed': metrics["ATS Changed"] || 0,

        'metric-cached': data.cache ? (data.cache.cachedCompanies || 0) : (metrics["Cached Companies"] || 0),
        'metric-scraped': metrics["Actually Scraped"] || 0,
        'metric-retry': pipeline.running ? pipeline.retryCount : (metrics["Recovered Nodes"] || 0),
        'metric-recovered': metrics["Recovered Nodes"] || 0,

        'metric-cf-blocks': metrics["Cloudflare Blocks"] || 0,
        'metric-headers': pipeline.running ? (pipeline.headerSanitizedCount || 0) : (metrics["Headers Sanitized"] || 0),
        'metric-axios': pipeline.running ? (pipeline.axiosSuccessCount || 0) : (metrics["Axios Requests"] || 0),
        'metric-puppeteer': pipeline.running ? (pipeline.puppeteerFallbackCount || 0) : (metrics["Puppeteer Fallbacks"] || 0),

        'metric-savings': data.cache ? (data.cache.cacheSavings / 1000).toFixed(1) + 's' : ((metrics["Cached Companies"] || 0) * 4.5).toFixed(1) + 's',
        'metric-avg-run': pipeline.running
            ? ((pipeline.elapsedTime || 0) / 1000).toFixed(1) + 's'
            : (Number.isFinite(metrics["Average Runtime"]) ? (metrics["Average Runtime"] / 1000).toFixed(1) + 's' : 'N/A'),
        'metric-avg-comp': Number.isFinite(metrics["Average Company Time"])
            ? (metrics["Average Company Time"] / 1000).toFixed(1) + 's'
            : 'N/A'
    };

    const formatTime = (d) => d ? new Date(d).toLocaleString('en-US', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) + ' IST' : 'N/A';
    
    if (data.scheduler) {
        statsMap['scheduler-status'] = data.scheduler.status || "Idle";
        statsMap['scheduler-next'] = formatTime(data.scheduler.nextScheduledRun);
        statsMap['scheduler-last'] = formatTime(data.scheduler.lastScheduledRun);
        statsMap['scheduler-success'] = formatTime(data.scheduler.lastSuccessfulRun);
        statsMap['scheduler-failed'] = formatTime(data.scheduler.lastFailedRun);
        statsMap['scheduler-trigger'] = data.scheduler.triggerSource || "Scheduler";
    }

    if (data.stats) {
        statsMap['metric-ats-today'] = data.stats.atsMatchesToday || 0;
        statsMap['metric-telegram-today'] = data.stats.telegramMatchesToday || 0;
        statsMap['metric-verified-gemini'] = data.stats.verifiedGemini || 0;
        statsMap['metric-verified-groq'] = data.stats.verifiedGroq || 0;
        statsMap['metric-pending-local'] = data.stats.pendingLocal || 0;
        statsMap['metric-digest-sent'] = data.stats.dailyDigestSent ? `Yes (${formatTime(data.stats.dailyDigestSentTime)})` : "No";
        statsMap['metric-next-digest'] = "20:00:00 IST"; // Static as per schedule

        statsMap["metric-jobs"] = data.stats.totalRawInDatabase;
        statsMap["metric-matched"] = data.stats.matchedJobsCount;
        statsMap["metric-ai-eval"] = data.stats.aiEvaluatedCount;
    }

    for (const [id, val] of Object.entries(statsMap)) {
        const el = document.getElementById(id);
        if (el && el.innerText !== String(val)) {
            el.innerText = val;
        }
    }

    const newJobsCount = data.stats?.newJobsToday ?? metrics["New Jobs Today"] ?? 0;

    const newJobsBadge = document.getElementById('metric-new-jobs');
    if (newJobsBadge) {
        newJobsBadge.innerText = `+${newJobsCount} New Today`;
        newJobsBadge.classList.remove('hidden');
    }
}

function updateButtons(running) {
    const btnRun = document.getElementById('btn-run');
    const btnForce = document.getElementById('btn-force');
    const btnStop = document.getElementById('btn-stop');

    if (!btnRun || !btnForce || !btnStop) return;

    isRunning = !!running;
    if (running) {
        btnRun.disabled = true;
        btnRun.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> Running...';
        btnForce.disabled = true;
        btnStop.disabled = false;
    } else {
        btnRun.disabled = false;
        btnRun.innerHTML = '<i class="fa-solid fa-play mr-2"></i> Run Pipeline';
        btnForce.disabled = false;
        btnStop.disabled = true;
    }
}

function initButtons() {
    const btnRun = document.getElementById('btn-run');
    const btnForce = document.getElementById('btn-force');
    const btnStop = document.getElementById('btn-stop');

    if (btnRun) {
        btnRun.addEventListener('click', () => {
            if (socket) socket.emit('pipeline:start', false);
        });
    }

    if (btnForce) {
        btnForce.addEventListener('click', () => {
            if (socket) socket.emit('pipeline:start', true);
        });
    }

    if (btnStop) {
        btnStop.addEventListener('click', () => {
            if (socket) socket.emit('pipeline:stop');
        });
    }
}

function initCharts() {
    const ctx1 = document.getElementById('chart-pipeline-runtime');
    const ctx2 = document.getElementById('chart-cache-hit');
    const ctx3 = document.getElementById('chart-validation-funnel');

    if (ctx1 && window.Chart) {
        charts.runtime = new Chart(ctx1, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'New distinct jobs',
                    data: [],
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    fill: true,
                    tension: 0.4
                }]
            },
            options: { responsive: true, maintainAspectRatio: false }
        });
    }

    if (ctx2 && window.Chart) {
        charts.cache = new Chart(ctx2, {
            type: 'bar',
            data: {
                labels: ['Live'],
                datasets: [{
                    label: 'Cached',
                    data: [0],
                    backgroundColor: '#f59e0b',
                }, {
                    label: 'Scraped',
                    data: [0],
                    backgroundColor: '#3b82f6',
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } } }
        });
    }

    if (ctx3 && window.Chart) {
        charts.funnel = new Chart(ctx3, {
            type: 'bar',
            data: {
                labels: ['Parsed', 'Passed', 'Matched'],
                datasets: [{
                    label: 'Jobs',
                    data: [0, 0, 0],
                    backgroundColor: ['#94a3b8', '#3b82f6', '#22c55e']
                }]
            },
            options: { 
                indexAxis: 'y',
                responsive: true, 
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                }
            }
        });
    }

}

function updateCharts(chartData) {
    if (charts.runtime && chartData.dailyTrend) {
        charts.runtime.data.labels = chartData.dailyTrend.map(item => item._id);
        charts.runtime.data.datasets[0].data = chartData.dailyTrend.map(item => item.jobsFound || 0);
        charts.runtime.update();
    }

    if (charts.cache && currentMetrics) {
        charts.cache.data.datasets[0].data = [currentMetrics["Cached Companies"] || 0];
        charts.cache.data.datasets[1].data = [currentMetrics["Actually Scraped"] || 0];
        charts.cache.update();
    }


}

// Global function to update funnel chart
window.updateFunnelChart = function(companyName, funnelData) {
    if (!charts.funnel) return;
    
    const nameEl = document.getElementById('funnel-company-name');
    if (nameEl) nameEl.innerText = companyName;

    charts.funnel.data.labels = [
        'Parsed', 
        'Valid (Pre-AI)', 
        'AI Rejected',
        'AI Matched'
    ];
    
    charts.funnel.data.datasets[0].data = [
        funnelData.parsed || 0,
        funnelData.passed || 0,
        funnelData.aiRejected || 0,
        funnelData.matched || 0
    ];
    
    charts.funnel.data.datasets[0].backgroundColor = [
        '#64748b', // Parsed (gray)
        '#3b82f6', // Valid (blue)
        '#ef4444', // AI Rejected (red)
        '#22c55e'  // AI Matched (green)
    ];

    charts.funnel.update();
};
