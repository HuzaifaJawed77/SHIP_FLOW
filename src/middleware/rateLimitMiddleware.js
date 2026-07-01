const rateLimit = require("express-rate-limit");

// General API rate limit
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: { success: false, message: "Too many requests. Try again later." },
});

// Strict limit for login attempts
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { success: false, message: "Too many login attempts. Try again in 15 minutes." },
});

// Limit checkout attempts
const checkoutLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  message: { success: false, message: "Too many checkout attempts. Slow down." },
});

// Limit password reset requests
const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,
  message: { success: false, message: "Too many reset requests. Try again in 1 hour." },
});

module.exports = {
  globalLimiter,
  loginLimiter,
  checkoutLimiter,
  passwordResetLimiter,
};
