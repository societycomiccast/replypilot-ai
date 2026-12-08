// v1.9 replaces manual database administrator creation/promotion with a protected login flow.
// This command intentionally does not change database roles or passwords.
console.error('Manual administrator scripts are disabled in ReplyPilot v1.9. Set GLOBAL_ADMIN_PASSWORD in Netlify Functions environment variables, redeploy, then open /admin.html and sign in as ninadxbuilds@gmail.com.');
process.exitCode=1;
