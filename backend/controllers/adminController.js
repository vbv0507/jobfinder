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

module.exports = {
    getUsers,
    getViewerStats,
    promoteUser,
    demoteUser,
    toggleUserStatus,
    getScraperHealth,
    grantViewAccess,
    revokeViewAccess
};
