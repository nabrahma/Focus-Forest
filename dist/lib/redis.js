"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.redis = exports.isUpstashConfigured = void 0;
const redis_1 = require("@upstash/redis");
exports.isUpstashConfigured = Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
exports.redis = global.__redis ??
    (global.__redis = exports.isUpstashConfigured
        ? new redis_1.Redis({
            url: process.env.UPSTASH_REDIS_REST_URL,
            token: process.env.UPSTASH_REDIS_REST_TOKEN,
        })
        : null);
//# sourceMappingURL=redis.js.map