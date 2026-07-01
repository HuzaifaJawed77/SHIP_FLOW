const prisma = require("../config/db");
const { successResponse, errorResponse } = require("../utils/apiUtils");

// GET /api/v1/users/me
const getMyProfile = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        _count: { select: { orders: true } },
      },
    });
    return successResponse(res, 200, "Profile Fetched", user);
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/users/me
const updateMyProfile = async (req, res, next) => {
  try {
    const { name } = req.body;

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: { name },
      select: { id: true, name: true, email: true, role: true },
    });

    successResponse(res, 200, "Profile updated", user);
  } catch (error) {
    next(error);
  }
};

// DELETE /api/v1/users/me
const deleteMyAccount = async (req, res, next) => {
  try {
    await prisma.user.delete({ where: { id: req.user.id } });
    res.clearCookie("refreshToken");
    successResponse(res, 200, "Account Deleted");
  } catch (error) {
    next(error);
  }
};

module.exports = { getMyProfile, updateMyProfile, deleteMyAccount };
