const prisma = require("../config/db");
const { successResponse, errorResponse, getPagination } = require("../utils/apiUtils");

// GET /api/v1/notifications
const getMyNotifications = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);

    const userId = req.user.id;

    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),

      prisma.notification.count({
        where: { userId },
      }),

      prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    return successResponse(res, 200, "Notifications fetched", {
      total,
      unreadCount,
      page,
      totalPages: Math.ceil(total / limit),
      notifications,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/notifications/:id/read
const markAsRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const notification = await prisma.notification.findUnique({
      where: { id },
    });

    if (!notification) {
      return errorResponse(res, 404, "Notification not found");
    }

    if (notification.userId !== userId) {
      return errorResponse(res, 403, "Not authorized");
    }

    if (notification.isRead) {
      return successResponse(res, 200, "Already marked as read");
    }

    await prisma.notification.update({
      where: { id },
      data: { isRead: true },
    });

    return successResponse(res, 200, "Notification marked as read");
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/notifications/read-all
const markAllAsRead = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const result = await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    return successResponse(res, 200, "All notifications marked as read", {
      updatedCount: result.count,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
};