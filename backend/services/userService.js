const mongoose = require('mongoose');
const { clerkClient } = require('@clerk/express');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');

const SUPER_ADMIN_EMAIL = 'vbvrai1407@gmail.com';

function getPrimaryEmailInfo(clerkUser) {
    const addresses = clerkUser.emailAddresses || [];
    const primary = addresses.find((a) => a.id === clerkUser.primaryEmailAddressId) || addresses[0];
    const email = (primary?.emailAddress || '').trim();
    const verified = primary?.verification?.status === 'verified';
    return { email, emailLower: email.toLowerCase(), verified };
}

function isVerifiedSuperAdminEmail(emailLower, verified) {
    return Boolean(verified && emailLower === SUPER_ADMIN_EMAIL);
}

/**
 * Synchronizes the Clerk user to the MongoDB database.
 * Only the exact verified super-admin email receives the 'admin' role on signup.
 */
async function syncUser(clerkId) {
    let dbUser = await User.findOne({ clerkId });

    const now = new Date();
    // If user exists and synced in the last 24 hours, just update lastLoginAt locally without fetching from Clerk
    if (dbUser && dbUser.lastLoginAt && (now - dbUser.lastLoginAt) < 24 * 60 * 60 * 1000) {
        dbUser.lastLoginAt = now;
        await dbUser.save();
        await AuditLog.create({ action: 'User Login', user: dbUser.email, details: 'User logged in (cached)' }).catch(() => {});
        return dbUser;
    }

    // Fetch latest info from Clerk
    let clerkUser;
    try {
        clerkUser = await clerkClient.users.getUser(clerkId);
    } catch (e) {
        console.error(`[UserService] Failed to fetch Clerk user ${clerkId}:`, e.message);
        // If we have a local dbUser, just return it so the session doesn't completely break
        if (dbUser) return dbUser;
        throw e;
    }

    const { email, emailLower, verified } = getPrimaryEmailInfo(clerkUser);
    const fullName = `${clerkUser.firstName || ''} ${clerkUser.lastName || ''}`.trim() || clerkUser.username || email;
    const imageUrl = clerkUser.imageUrl;

    if (!dbUser && email && verified) {
        // Only link an existing email to a new clerkId when Clerk has verified the email
        dbUser = await User.findOne({ email: emailLower });
        if (!dbUser) dbUser = await User.findOne({ email });
        if (dbUser) {
            console.log(`[UserService] Linking verified email ${emailLower} to new clerkId ${clerkId}`);
            dbUser.clerkId = clerkId;
        }
    }

    if (dbUser) {
        // Update returning user details without altering existing role
        if (email) dbUser.email = verified ? emailLower : email;
        dbUser.fullName = fullName;
        dbUser.imageUrl = imageUrl;
        dbUser.lastLoginAt = now;
        await dbUser.save();
        await AuditLog.create({ action: 'User Login', user: dbUser.email, details: 'User logged in (cached)' }).catch(() => {});
        return dbUser;
    }

    // New user: only the exact verified super-admin email gets admin
    const isSuper = isVerifiedSuperAdminEmail(emailLower, verified);
    const role = isSuper ? 'admin' : 'viewer';
    const session = await mongoose.startSession();
    try {
        let newUser;
        await session.withTransaction(async () => {
            let existing = await User.findOne({ clerkId }).session(session);
            if (existing) {
                newUser = existing;
                return;
            }

            newUser = new User({
                clerkId,
                email: verified ? emailLower : email,
                fullName,
                imageUrl,
                role,
                viewAccess: 'granted',
                isActive: true,
                lastLoginAt: now
            });
            await newUser.save({ session });
        });
        dbUser = newUser;
        await AuditLog.create({ action: 'User Login', user: dbUser.email, details: 'New user registered' }).catch(() => {});
    } catch (error) {
        console.warn('[UserService] Transaction failed, falling back to non-transactional creation:', error.message);

        dbUser = await User.findOne({ clerkId });
        if (!dbUser) {
            dbUser = new User({
                clerkId,
                email: verified ? emailLower : email,
                fullName,
                imageUrl,
                role,
                viewAccess: 'granted',
                isActive: true,
                lastLoginAt: now
            });
            try {
                await dbUser.save();
            } catch (err) {
                if (err.code === 11000) {
                    dbUser = await User.findOne({ clerkId });
                    if (!dbUser && verified) {
                        dbUser = await User.findOne({ email: emailLower });
                        if (dbUser) {
                            console.warn(`[UserService] Email collision for ${emailLower}. Updating clerkId.`);
                            dbUser.clerkId = clerkId;
                            await dbUser.save();
                        }
                    }
                    if (!dbUser) {
                        throw new Error(`Unique constraint violation but user not found: ${err.message}`);
                    }
                } else {
                    throw err;
                }
            }
        }
    } finally {
        await session.endSession();
    }

    if (!dbUser) {
        throw new Error(`Failed to sync user: user could not be created or found.`);
    }

    return dbUser;
}

module.exports = {
    syncUser
};
