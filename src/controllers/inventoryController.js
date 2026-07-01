const prisma = require("../config/db");
const {
  successResponse,
  errorResponse,
  getPagination,
} = require("../utils/apiUtils");
const { createAuditLog } = require("../utils/auditUtils");
const { deleteCache, deleteCachePattern } = require("../utils/cacheUtils");

// PUT /api/v1/inventory/:productId/adjust
const adjustStock = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const { quantity, type, reason } = req.body;

    const product = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product || product.isDeleted) {
      return errorResponse(res, 404, "Product not found");
    }

    if (type === "DECREASE" && product.stock < quantity) {
      return errorResponse(
        res,
        400,
        `Cannot decrease. Only ${product.stock} units in stock.`,
      );
    }

    const newStock =
      type === "INCREASE"
        ? product.stock + quantity
        : product.stock - quantity;

    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: {
          stock: newStock,
          version: { increment: 1 },
        },
      });

      await tx.stockMovement.create({
        data: {
          productId,
          userId: req.user.id,
          type: "ADJUSTMENT",
          quantity,
          reason:
            reason ||
            `Manual ${type.toLowerCase()} by warehouse manager`,
        },
      });
    });

    await deleteCache(`product:${productId}`);
    await deleteCachePattern("products:*");

    await createAuditLog({
      userId: req.user.id,
      action: "STOCK_ADJUSTED",
      entityType: "PRODUCT",
      entityId: productId,
      oldValue: { stock: product.stock },
      newValue: { stock: newStock },
      ipAddress: req.ip,
    });

    return successResponse(res, 200, "Stock adjusted", {
      productId,
      previousStock: product.stock,
      newStock,
      change: type === "INCREASE" ? `+${quantity}` : `-${quantity}`,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/inventory/low-stock
const getLowStockProducts = async (req, res, next) => {
  try {
    const threshold = parseInt(process.env.LOW_STOCK_THRESHOLD) || 10;

    const where = {
      stock: { lte: threshold },
      isDeleted: false,
      isActive: true,
    };

    // Seller sees only their own products
    if (req.user.role === "SELLER") {
      where.sellerId = req.user.id;
    }

    const products = await prisma.product.findMany({
      where,
      select: {
        id: true,
        name: true,
        stock: true,
        seller: {
          select: {
            name: true,
            email: true,
          },
        },
        category: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        stock: "asc",
      },
    });

    return successResponse(res, 200, "Low stock products", {
      threshold,
      count: products.length,
      products,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/inventory/:productId/movements
const getStockMovements = async (req, res, next) => {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const { productId } = req.params;

    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: {
        sellerId: true,
        isDeleted: true,
      },
    });

    if (!product || product.isDeleted) {
      return errorResponse(res, 404, "Product not found");
    }

    // Seller can only view movements of their own products
    if (
      req.user.role === "SELLER" &&
      product.sellerId !== req.user.id
    ) {
      return errorResponse(res, 403, "Not authorized");
    }

    const [movements, total] = await Promise.all([
      prisma.stockMovement.findMany({
        where: { productId },
        include: {
          user: {
            select: {
              name: true,
              role: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: limit,
      }),

      prisma.stockMovement.count({
        where: { productId },
      }),
    ]);

    return successResponse(res, 200, "Stock movements fetched", {
      total,
      page,
      totalPages: Math.ceil(total / limit),
      movements,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  adjustStock,
  getLowStockProducts,
  getStockMovements,
};