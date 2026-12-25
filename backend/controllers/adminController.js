const User = require('../models/User');
const { logAuditAction } = require('../services/auditService');

const getUsers = async (req, res) => {
    try {
        const users = await User.find().sort({ createdAt: -1 });
        res.json(users);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const getScraperHealth = async (req, res) => {
    try {
        const Company = require('../models/Company');
        const companies = await Company.find({}, 'name lastSuccess lastFailure failureReason atsProvider successPercent avgResponseTime jobsFound lastScrapedAt active').sort({ name: 1 });
        res.json(companies);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const promoteUser = async (req, res) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).json({ error: 'User not found' });
        if (user.role === 'admin') return res.status(400).json({ error: 'User is already an admin' });

        user.role = 'admin';
        await user.save();

        await logAuditAction(req, 'Role Change', `Promoted ${user.email} to Admin`);

        res.json({ success: true, user });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const demoteUser = async (req, res) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).json({ error: 'User not found' });
        if (user.role === 'viewer') return res.status(400).json({ error: 'User is already a viewer' });

        const adminCount = await User.countDocuments({ role: 'admin' });
        if (adminCount <= 1) {
            return res.status(400).json({ error: 'Cannot demote the last admin' });
        }

        user.role = 'viewer';
        await user.save();

        await logAuditAction(req, 'Role Change', `Demoted ${user.email} to Viewer`);

        res.json({ success: true, user });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const toggleUserStatus = async (req, res) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).json({ error: 'User not found' });

        if (user.role === 'admin' && user.isActive) {
            const adminCount = await User.countDocuments({ role: 'admin', isActive: true });
            if (adminCount <= 1) {
                return res.status(400).json({ error: 'Cannot deactivate the last active admin' });
            }
        }

        user.isActive = !user.isActive;
        await user.save();

        await logAuditAction(req, user.isActive ? 'Activate User' : 'Deactivate User', `${user.isActive ? 'Activated' : 'Deactivated'} ${user.email}`);

        res.json({ success: true, user });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const grantViewAccess = async (req, res) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).json({ error: 'User not found' });

        user.viewAccess = 'granted';
        await user.save();

        await logAuditAction(req, 'Grant View Access', `Granted extended view access to ${user.email}`);

        res.json({ success: true, user });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const revokeViewAccess = async (req, res) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).json({ error: 'User not found' });

        user.viewAccess = 'none';
        await user.save();

        await logAuditAction(req, 'Revoke View Access', `Revoked extended view access from ${user.email}`);

        res.json({ success: true, user });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const getViewerStats = async (req, res) => {
    try {
        const viewers = await User.find({ role: 'viewer' }, 'fullName email viewAccess isActive').lean();
        res.json({
            success: true,
            total: viewers.length,
            requested: viewers.filter((v) => v.viewAccess === 'requested').length,
            granted: viewers.filter((v) => v.viewAccess === 'granted')
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
};

const SAFE_CONFIG_KEYS = [
    'NODE_ENV',
    'PORT',
    'BACKGROUND_JOBS_ENABLED',
    'SEED_COMPANIES_ON_START',
    'RUN_SEARCH_ON_START',
    'MAX_JOBS_PER_COMPANY',
    'MATCH_THRESHOLD',
    'STRICT_LOCATION_MATCH',
    'MIN_JOB_DESCRIPTION_CHARS',
    'MIN_JOB_DESCRIPTION_WORDS',
    'MAX_JOB_DESCRIPTION_CHARS',
    'RENDERED_PAGE_TIMEOUT_MS',
    'RENDERED_PAGE_SETTLE_MS',
    'JOB_DESCRIPTION_FETCH_TIMEOUT_MS',
    'JOB_DESCRIPTION_RENDER_TIMEOUT_MS',
    'JOB_DESCRIPTION_RENDER_SETTLE_MS',
    'JOB_DESCRIPTION_AFTER_RENDER_WAIT_MS',
    'ENABLE_GEMINI',
    'ENABLE_GROQ_FALLBACK',
    'ENABLE_OPENROUTER_FALLBACK',
    'ENABLE_LOCAL_MATCH_FALLBACK',
    'GEMINI_MODEL',
    'GROQ_MODEL',
    'OPENROUTER_MODEL',
    'CEREBRAS_MODEL',
    'DEEPSEEK_MODEL',
    'ZAI_MODEL',
    'TELEGRAM_HEALTH_ENABLED',
    'TELEGRAM_POLL_MESSAGE_LIMIT',
    'FRONTEND_URL'
];

const getSafeConfig = (req, res) => {
    const config = {};
    for (const key of SAFE_CONFIG_KEYS) {
        config[key] = process.env[key] ?? null;
    }
    res.json({ success: true, config });
};

module.exports = {
    getUsers,
    getViewerStats,
    getSafeConfig,
    promoteUser,
    demoteUser,
    toggleUserStatus,
    getScraperHealth,
    grantViewAccess,
    revokeViewAccess
};
