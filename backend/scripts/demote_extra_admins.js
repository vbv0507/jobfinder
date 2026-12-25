/**
 * Demotes every admin user whose email is not exactly vbvrai1407@gmail.com.
 * Dry-run by default. Pass --apply to persist changes.
 *
 * Usage:
 *   node scripts/demote_extra_admins.js
 *   node scripts/demote_extra_admins.js --apply
 */
const User = require("../models/User");
const { runScript } = require("./jobRuntime");

const SUPER_ADMIN_EMAIL = "vbvrai1407@gmail.com";
const applyChanges = process.argv.includes("--apply");

runScript("demote_extra_admins", async () => {
    const admins = await User.find({ role: "admin" }).select("email fullName role isActive");
    const extraAdmins = admins.filter(
        (user) => (user.email || "").toLowerCase().trim() !== SUPER_ADMIN_EMAIL
    );

    if (extraAdmins.length === 0) {
        console.log(`No extra admins found. Only ${SUPER_ADMIN_EMAIL} can remain admin.`);
        return;
    }

    console.log(`Found ${extraAdmins.length} extra admin account(s):`);
    for (const user of extraAdmins) {
        console.log(`  - ${user.email} (${user.fullName || "Unnamed"}) [active=${user.isActive}]`);
    }

    if (!applyChanges) {
        console.log("Dry run only. Re-run with --apply to demote them to viewer.");
        return;
    }

    const ids = extraAdmins.map((u) => u._id);
    const result = await User.updateMany(
        { _id: { $in: ids } },
        { $set: { role: "viewer" } }
    );
    console.log(`Demoted ${result.modifiedCount} user(s) to viewer.`);
});
