"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = requireAuth;
const supabase_1 = require("../lib/supabase");
const apiError_1 = require("../lib/apiError");
const tokenBlocklist_1 = require("../lib/tokenBlocklist");
async function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    let token;
    if (authHeader?.startsWith("Bearer ")) {
        token = authHeader.slice(7);
    }
    else if (req.cookies && req.cookies["sb-access-token"]) {
        token = req.cookies["sb-access-token"];
    }
    if (!token) {
        res.status(401).json((0, apiError_1.apiError)("UNAUTHORIZED", "Authentication required."));
        return;
    }
    const revoked = await (0, tokenBlocklist_1.isTokenRevoked)(token);
    if (revoked) {
        res.status(401).json((0, apiError_1.apiError)("UNAUTHORIZED", "Session revoked. Please log in again."));
        return;
    }
    const { data: { user }, error } = await supabase_1.supabaseAdmin.auth.getUser(token);
    if (error || !user) {
        res.status(401).json((0, apiError_1.apiError)("UNAUTHORIZED", "Invalid or expired token."));
        return;
    }
    req.userId = user.id;
    next();
}
//# sourceMappingURL=auth.js.map