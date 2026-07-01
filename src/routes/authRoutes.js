const express = require("express");
const authRouter = express.Router();
const {
  register,
  login,
  logout,
  refreshToken,
  forgotPassword,
  resetPassword,
  changePassword,
} = require("../controllers/authController");

const { protect } = require("../middleware/authMiddleware");

const {
  registerValidation,
  loginValidation,
} = require("../middleware/validationMiddleware");
const {
  loginLimiter,
  passwordResetLimiter,
} = require("../middleware/rateLimitMiddleware");

authRouter.post("/register", registerValidation, register);
authRouter.post("/login", loginLimiter, loginValidation, login);
authRouter.post("/logout", protect, logout);
authRouter.post("/refresh-token", refreshToken);
authRouter.post("/forgot-password", passwordResetLimiter, forgotPassword);
authRouter.post("/reset-password/:token", resetPassword);
authRouter.put("/change-password", protect, changePassword);

module.exports = authRouter;
