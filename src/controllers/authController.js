const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const prisma = require("../config/db");
const redis = require("../config/redis");

const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  setRefreshCookie,
} = require("../utils/tokenUtils");

const { successResponse, errorResponse } = require("../utils/apiUtils");
const { createAuditLog } = require("../utils/auditUtils");
const { sendPasswordResetEmail} = require("../utils/emailUtils");

// POST /api/v1/auth/register

const register = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return errorResponse(res, 400, "Email already registered");
    }
    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: role || "CUSTOMER",
      },
      select: { id: true, name: true, email: true, role: true },
    });

    const accessToken = generateAccessToken(user.id);
    const refreshToken = generateRefreshToken(user.id);

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    setRefreshCookie(res, refreshToken);

    await createAuditLog({
      userId: user.id,
      action: "USER_REGISTERED",
      entityType: "USER",
      entityId: user.id,
      ipAddress: req.ip,
    });

    successResponse(res, 201, " Registration Successful ", {
      accessToken,
      user,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/auth/login

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return errorResponse(res, 401, "Invalid Email or Password");
    }

    if (!user.isActive) {
      return errorResponse(res, 401, "Account is deactivated ");
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return errorResponse(res, 401, "Invalid Email or Password");
    }

    const accessToken = generateAccessToken(user.id);
    const refreshToken = generateRefreshToken(user.id);

    await prisma.refreshToken.create({
      data: {
        token: refreshToken,
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    setRefreshCookie(res, refreshToken);

    await createAuditLog({
      userId: user.id,
      action: "USER_LOGGED_IN",
      entityType: "USER",
      entityId: user.id,
      ipAddress: req.ip,
    });

    return successResponse(res, 200, "Login successful", {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/auth/logout

const logout = async (req, res, next) => {
  try {
    const token = req.cookies.refreshToken;
    if (token) {
      await prisma.refreshToken.deleteMany({ where: { token } });
    }

    res.clearCookie("refreshToken");

    await createAuditLog({
      userId: req.user.id,
      action: "USER_LOGGED_OUT",
      entityType: "USER",
      entityId: req.user.id,
      ipAddress: req.ip,
    });

    successResponse(res, 200, "Logged out successfully");
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/auth/refresh-token

const refreshToken = async (req, res, next) => {
  try {
    const token = req.cookies.refreshToken;
    if (!token) {
      return errorResponse(res, 401, "No refresh Token");
    }
    const decoded = verifyRefreshToken(token);

    const storedToken = await prisma.refreshToken.findFirst({
      where: { token, userId: decoded.id },
    });

    if (!storedToken) {
      return errorResponse(res, 401, "Invalid Refresh Token");
    }

    // Enforce refresh token DB expiry (even if JWT verification succeeds)
    if (storedToken.expiresAt && storedToken.expiresAt <= new Date()) {
      await prisma.refreshToken.delete({ where: { id: storedToken.id } });
      return errorResponse(res, 401, "Refresh Token expired");
    }

    // Rotation: invalidate old refresh token then issue a new one
    await prisma.refreshToken.delete({ where: { id: storedToken.id } });

    const newAccessToken = generateAccessToken(decoded.id);
    const newRefreshToken = generateRefreshToken(decoded.id);

    await prisma.refreshToken.create({
      data: {
        token: newRefreshToken,
        userId: decoded.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    setRefreshCookie(res, newRefreshToken);
    return successResponse(res, 200, "Token refreshed", {
      accessToken: newAccessToken,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/auth/forgot-password

const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      return successResponse(
        res,
        200,
        "If that email exists, a reset link was sent",
      );
    }
    const resetToken = crypto.randomBytes(32).toString("hex");

    await redis.set(`reset:${resetToken}`, user.id, "EX", 15 * 60);
    await sendPasswordResetEmail(user.email, user.name, resetToken);

    return successResponse(
      res,
      200,
      "If that email exists, a reset link was sent",
    );
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/auth/reset-password/:token

const resetPassword = async (req, res, next) => {
  try {
    const { token } = req.params;
    const { newPassword } = req.body;

    const userId = await redis.get(`reset:${token}`);
    if (!userId) {
      return errorResponse(res, 400, "Invalid or expired reset token");
    }
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });
    await redis.del(`reset:${token}`);

    successResponse(res, 200, "Password reset successfully");
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/auth/change-password

const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await prisma.user.findUnique({ where: { id: req.user.id } });

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res
        .status(400)
        .json({ success: false, message: "Current password is incorrect" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: req.user.id },
      data: { password: hashedPassword },
    });

    successResponse(res, 200, "Password changed successfully");
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  logout,
  refreshToken,
  forgotPassword,
  resetPassword,
  changePassword,
};
