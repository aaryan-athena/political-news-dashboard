// Global variables
let currentData = null;

// Bias color mapping
const biasColors = {
    'Left': '#e53e3e',
    'Left-Center': '#e53e3e',
    'Center-Left': '#38a169',
    'Center': '#38a169',
    'Center-Right': '#3182ce',
    'Right-Center': '#3182ce',
    'Right': '#3182ce'
};

// Initialize the app
document.addEventListener('DOMContentLoaded', function() {
    loadArticles();
});

// Firebase analytics helper (compat layer)
function logAnalyticsEvent(name, params) {
    try {
        if (window.firebase && firebase.analytics) {
            firebase.analytics().logEvent(name, params || {});
        }
    } catch (e) {
        // ignore if analytics not configured
    }
}

// Load articles from the API
async function loadArticles() {
    const days = document.getElementById('days').value;
    const loading = document.getElementById('loading');
    const errorMessage = document.getElementById('error-message');
    
    // Show loading
    loading.style.display = 'flex';
    errorMessage.style.display = 'none';
    hideAllSections();
    
    try {
        const response = await fetch(`/api/articles?days=${days}`);
        const data = await response.json();
        
        if (data.error) {
            throw new Error(data.error);
        }
        
        currentData = data;
        renderDashboard(data);
        // Log analytics event for refresh
        logAnalyticsEvent('articles_fetch', {days: Number(days), total: data.total_articles || 0});
        
    } catch (error) {
        console.error('Error loading articles:', error);
        showError(error.message);
    } finally {
        loading.style.display = 'none';
    }
}

// Show error message
function showError(message) {
    const errorMessage = document.getElementById('error-message');
    const errorText = document.getElementById('error-text');
    
    errorText.textContent = message;
    errorMessage.style.display = 'flex';
    hideAllSections();
}

// Hide all sections
function hideAllSections() {
    document.getElementById('stats').style.display = 'none';
    document.getElementById('overall-bias').style.display = 'none';
    document.getElementById('source-credibility').style.display = 'none';
    document.getElementById('blindspots-section').style.display = 'none';
    document.getElementById('topics-section').style.display = 'none';
}

// Render the complete dashboard
function renderDashboard(data) {
    renderStats(data);
    renderOverallBias(data.overall_bias);
    renderSourceCredibility(data);
    renderBlindspots(data.blindspots);
    renderTopics(data.topics);
    
    // Show all sections
    document.getElementById('stats').style.display = 'flex';
    document.getElementById('overall-bias').style.display = 'block';
    document.getElementById('source-credibility').style.display = 'block';
    document.getElementById('blindspots-section').style.display = 'block';
    document.getElementById('topics-section').style.display = 'block';
}

// Render statistics
function renderStats(data) {
    document.getElementById('total-articles').textContent = data.total_articles;
    document.getElementById('total-topics').textContent = data.topics.length;
    
    // Calculate balance score (how evenly distributed the bias is)
    const biasValues = Object.values(data.overall_bias);
    const maxBias = Math.max(...biasValues);
    const minBias = Math.min(...biasValues);
    const balanceScore = Math.round(((1 - (maxBias - minBias) / 100) * 100));
    document.getElementById('bias-balance').textContent = `${balanceScore}%`;
    
    // Calculate coverage diversity (number of unique sources)
    const uniqueSources = new Set();
    data.topics.forEach(topic => {
        topic.articles.forEach(article => {
            uniqueSources.add(article.source);
        });
    });
    const coverageScore = Math.round((uniqueSources.size / 10) * 100); // Assuming 10 total sources
    document.getElementById('coverage-score').textContent = `${Math.min(coverageScore, 100)}%`;
}

// Render overall bias temperature bar
function renderOverallBias(overallBias) {
    const leftPercent = getLeftBiasTotal(overallBias);
    const centerPercent = getCenterBiasTotal(overallBias);
    const rightPercent = getRightBiasTotal(overallBias);
    
    document.getElementById('overall-left-percent').textContent = `${leftPercent.toFixed(1)}%`;
    document.getElementById('overall-center-percent').textContent = `${centerPercent.toFixed(1)}%`;
    document.getElementById('overall-right-percent').textContent = `${rightPercent.toFixed(1)}%`;
    
    // Set flex basis based on percentages
    document.getElementById('overall-left').style.flex = leftPercent;
    document.getElementById('overall-center').style.flex = centerPercent;
    document.getElementById('overall-right').style.flex = rightPercent;
    
    // Generate insights
    const insights = generateBiasInsights(leftPercent, centerPercent, rightPercent);
    const insightsContainer = document.getElementById('temperature-insights');
    insightsContainer.innerHTML = insights.map(insight => `
        <div class="insight-item">
            <i class="fas ${insight.icon} insight-icon"></i>
            <span>${insight.text}</span>
        </div>
    `).join('');
}

// Generate bias insights
function generateBiasInsights(left, center, right) {
    const insights = [];
    const dominant = Math.max(left, center, right);
    
    if (dominant === left && left > 50) {
        insights.push({
            icon: 'fa-arrow-left',
            text: `Left-leaning sources dominate coverage (${left.toFixed(1)}%)`
        });
    } else if (dominant === right && right > 50) {
        insights.push({
            icon: 'fa-arrow-right',
            text: `Right-leaning sources dominate coverage (${right.toFixed(1)}%)`
        });
    } else if (dominant === center && center > 40) {
        insights.push({
            icon: 'fa-balance-scale',
            text: `Center sources provide most coverage (${center.toFixed(1)}%)`
        });
    }
    
    if (Math.abs(left - right) < 10) {
        insights.push({
            icon: 'fa-check-circle',
            text: 'Good balance between left and right perspectives'
        });
    }
    
    if (insights.length === 0) {
        insights.push({
            icon: 'fa-info-circle',
            text: 'Coverage shows mixed political perspectives'
        });
    }
    
    return insights;
}

// Render source credibility
function renderSourceCredibility(data) {
    // Count articles per source
    const sourceStats = {};
    data.topics.forEach(topic => {
        topic.articles.forEach(article => {
            if (!sourceStats[article.source]) {
                sourceStats[article.source] = {
                    count: 0,
                    bias: article.bias
                };
            }
            sourceStats[article.source].count++;
        });
    });
    
    const sourcesContainer = document.getElementById('sources-grid');
    sourcesContainer.innerHTML = Object.entries(sourceStats)
        .sort((a, b) => b[1].count - a[1].count)
        .map(([source, stats]) => `
            <div class="source-card ${getBiasClass(stats.bias)}">
                <div class="source-header">
                    <span class="source-name">${source}</span>
                    <span class="bias-tag ${getBiasClass(stats.bias)}">${stats.bias}</span>
                </div>
                <div class="source-stats">
                    <span>${stats.count} articles</span>
                    <span>${((stats.count / data.total_articles) * 100).toFixed(1)}% of coverage</span>
                </div>
            </div>
        `).join('');
}

// Render blindspots
function renderBlindspots(blindspots) {
    const container = document.getElementById('blindspots-container');
    
    if (blindspots.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #38a169; font-weight: 500;"><i class="fas fa-check-circle"></i> No significant bias blindspots detected!</p>';
        return;
    }
    
    container.innerHTML = blindspots.map(blindspot => `
        <div class="blindspot-card">
            <i class="fas fa-exclamation-triangle"></i>
            <div class="blindspot-text">
                <strong>${blindspot.topic}</strong> is dominated by <strong>${blindspot.dominant_bias}</strong> sources (${blindspot.percent}%)
            </div>
        </div>
    `).join('');
}

// Render topics
function renderTopics(topics) {
    const container = document.getElementById('topics-container');
    
    container.innerHTML = topics.map(topic => {
        const biasDistribution = topic.bias_distribution;
        const leftPercent = getLeftBiasTotal(biasDistribution);
        const centerPercent = getCenterBiasTotal(biasDistribution);
        const rightPercent = getRightBiasTotal(biasDistribution);
        
        return `
            <div class="topic-card">
                <div class="topic-header">
                    <div class="topic-title">
                        <i class="fas fa-newspaper"></i>
                        ${topic.topic}
                    </div>
                    <div class="topic-meta">
                        ${topic.total_articles} articles
                    </div>
                </div>
                
                <div class="topic-temperature-bar">
                    <div class="topic-temp-segment" style="flex: ${leftPercent}; background: linear-gradient(135deg, #e53e3e 0%, #c53030 100%);">
                        ${leftPercent > 10 ? `${leftPercent.toFixed(0)}%` : ''}
                    </div>
                    <div class="topic-temp-segment" style="flex: ${centerPercent}; background: linear-gradient(135deg, #38a169 0%, #2f855a 100%);">
                        ${centerPercent > 10 ? `${centerPercent.toFixed(0)}%` : ''}
                    </div>
                    <div class="topic-temp-segment" style="flex: ${rightPercent}; background: linear-gradient(135deg, #3182ce 0%, #2c5aa0 100%);">
                        ${rightPercent > 10 ? `${rightPercent.toFixed(0)}%` : ''}
                    </div>
                </div>
                
                <div class="articles-list">
                    ${topic.articles.slice(0, 5).map(article => `
                        <div class="article-item">
                            <a href="${article.link}" target="_blank" class="article-title">
                                ${article.title}
                            </a>
                            <div class="article-meta">
                                <span>${article.source}</span>
                                <span class="bias-tag ${getBiasClass(article.bias)}">${article.bias}</span>
                            </div>
                        </div>
                    `).join('')}
                    ${topic.articles.length > 5 ? `<div style="text-align: center; color: #718096; font-size: 0.9rem; margin-top: 0.5rem;">... and ${topic.articles.length - 5} more articles</div>` : ''}
                </div>
            </div>
        `;
    }).join('');

    // Attach click handlers for analytics: log when a topic card is clicked
    setTimeout(() => {
        document.querySelectorAll('.topic-card').forEach(card => {
            card.addEventListener('click', (e) => {
                const titleEl = card.querySelector('.topic-title');
                const topicName = titleEl ? titleEl.textContent.trim() : 'unknown';
                logAnalyticsEvent('topic_click', {topic: topicName});
            });
        });
    }, 100);
}

// Helper functions
function getLeftBiasTotal(biasDistribution) {
    return (biasDistribution['Left'] || 0) + (biasDistribution['Left-Center'] || 0);
}

function getCenterBiasTotal(biasDistribution) {
    return (biasDistribution['Center-Left'] || 0) + (biasDistribution['Center'] || 0);
}

function getRightBiasTotal(biasDistribution) {
    return (biasDistribution['Center-Right'] || 0) + (biasDistribution['Right-Center'] || 0) + (biasDistribution['Right'] || 0);
}

function getBiasClass(bias) {
    return bias.toLowerCase().replace('-', '-').replace(' ', '-');
}

// Add refresh animation
function addRefreshAnimation() {
    const refreshBtn = document.querySelector('.refresh-btn i');
    refreshBtn.style.transform = 'rotate(180deg)';
    setTimeout(() => {
        refreshBtn.style.transform = 'rotate(0deg)';
    }, 300);
}
