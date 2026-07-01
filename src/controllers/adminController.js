const prisma = require("../config/db");
const {
  successResponse,
  errorResponse,
  getPagination,
} = require("../utils/apiUtils");
const { createAuditLog } = require("../utils/auditUtils");

// GET /api/v1/admin/analytics

const getAnalytics = async (req, res, next) => {
  try {
    const [
      totalOrders,
      totalRevenue,
      totalUsers,
      totalProducts,
      ordersByStatus,
      bestSellingProducts,
      dailySales,
      lowStockCount,
    ] = await Promise.all([
      //Total Orders

      prisma.order.count(),

      //Total Revenue from completed payments

      prisma.payment.aggregate({
        where: { status: "COMPLETED" },
        _sum: { amount: true },
      }),

      //Total users

      prisma.user.count(),

      //Total Products

      prisma.product.count({
        where: { isDeleted: false, isActive: true },
      }),

      //Orders broken down by Status

      prisma.order.groupBy({
        by: ["status"],
        _count: { status: true },
      }),

      // Top 10 best selling products by quantity sold

      prisma.orderItem.groupBy({
        by: ["productId"],
        _sum: { quantity: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 10,
      }),

      // Daily sales for last 30 days using raw SQL

      prisma.$queryRaw`
  SELECT
    DATE("createdAt") as date,
    COUNT(*)::int as total_orders,
    COALESCE(SUM("totalAmount"),0)::float as revenue
  FROM "Order"
  WHERE "createdAt" >= NOW() - INTERVAL '30 days'
  GROUP BY DATE("createdAt")
  ORDER BY date DESC
`,

      prisma.$queryRaw`
  SELECT COUNT(*)::int AS count
  FROM "Product"
  WHERE stock <= ${parseInt(process.env.LOW_STOCK_THRESHOLD) || 10}
    AND "isDeleted" = false
`,
    ]);

    const productIds = bestSellingProducts.map((item) => item.productId);

    const products = await prisma.product.findMany({
      where: {
        id: {
          in: productIds,
        },
      },
      select: {
        id: true,
        name: true,
      },
    });

    const bestSellers = bestSellingProducts.map((item) => ({
      ...item,
      product: products.find((p) => p.id === item.productId),
    }));

    successResponse(res, 200, "Analytics fetched", {
      overview: {
        totalOrders,
        totalRevenue: totalRevenue._sum.amount || 0,
        totalUsers,
        totalProducts,
        lowStockCount,
      },
      ordersByStatus,
      bestSellers,
      dailySales,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/admin/users

const getAllUsers = async (req, res, next) => {
  try {
    const { skip, limit, page } = getPagination(req.query);
    const { role } = req.query;

    const where = {};
    if (role) where.role = role;

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          createdAt: true,
          _count: { select: { orders: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);

    return successResponse(res, 200, "Users fetched", {
      total,
      page,
      totalPages: Math.ceil(total / limit),
      users,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/admin/users/:id/suspend

const suspendUser = async (req, res, next) => {
  try {
    const userId = req.params.id;
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return errorResponse(res, 404, "User not found");
    }

    if (user.id === req.user.id) {
      return errorResponse(res, 400, "Cannot Suspend yourself");
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { isActive: !user.isActive },
      select: {
        id: true,
        name: true,
        isActive: true,
      },
    });

    const action = updatedUser.isActive ? "USER_ACTIVATED" : "USER_SUSPENDED";

    await createAuditLog({
      userId: req.user.id,
      action,
      entityType: "USER",
      entityId: user.id,
      oldValue: { isActive: user.isActive },
      newValue: { isActive: updatedUser.isActive },
      ipAddress: req.ip,
    });

    return successResponse(
      res,
      200,
      `User ${updatedUser.isActive ? "activated" : "suspended"}`,
      updatedUser,
    );
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/admin/audit-logs

const getAuditLogs = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const { action, entityType, userId } = req.query;

    const where = {};
    if (action) where.action = action;
    if (entityType) where.entityType = entityType;
    if (userId) where.userId = userId;

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { user: { select: { name: true, email: true } } },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    successResponse(res, 200, "Audit logs fetched", {
      total,
      page,
      totalPages: Math.ceil(total / limit),
      logs,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/admin/categories
const createCategory = async (req, res, next) => {
  try {
    const { name, description } = req.body;

    const category = await prisma.category.create({
      data: { name, description },
    });

    successResponse(res, 201, "Category created", category);
  } catch (error) {
    next(error);
  }
};

const getAllCategories = async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: { name: "asc" },
    });

    successResponse(res, 200, "Categories fetched", categories);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAnalytics,
  getAllUsers,
  suspendUser,
  getAuditLogs,
  createCategory,
  getAllCategories,
};
