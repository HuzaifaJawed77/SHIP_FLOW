const prisma = require("../config/db");
const {
  successResponse,
  errorResponse,
  getPagination,
} = require("../utils/apiUtils");

const {
  setCache,
  getCache,
  deleteCache,
  deleteCachePattern,
} = require("../utils/cacheUtils");

const { createAuditLog } = require("../utils/auditUtils");

// POST /api/v1/products
const createProduct = async (req, res, next) => {
  try {
    const { name, description, price, stock, categoryId } = req.body;

    const product = await prisma.product.create({
      data: {
        name,
        description,
        price,
        stock,
        categoryId,
        sellerId: req.user.id,
      },
      include: {
        category: { select: { name: true } },
        seller: { select: { name: true } },
      },
    });

    await deleteCachePattern("products:*");

    await createAuditLog({
      userId: req.user.id,
      action: "PRODUCT_CREATED",
      entityType: "PRODUCT",
      entityId: product.id,
      newValue: {
        name: product.name,
        price: product.price,
        stock: product.stock,
      },
      ipAddress: req.ip,
    });

    return successResponse(res, 201, "Product created", product);
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/products?page=1&limit=10&search=iphone&categoryId=xxx&minPrice=0&maxPrice=1000

const getAllProducts = async (req, res, next) => {
  try {
    const { skip, page, limit } = getPagination(req.query);
    const { search, categoryId, minPrice, maxPrice, isActive } = req.query;

    const cacheKey = `products:${page}:${limit}:${search || ""}:${
      categoryId || ""
    }:${minPrice || ""}:${maxPrice || ""}:${isActive || ""}`;

    const cached = await getCache(cacheKey);
    if (cached) {
      return successResponse(res, 200, "Products fetched (cached)", cached);
    }

    const where = { isDeleted: false, isActive: true };

    if (search) {
      where.name = {
        contains: search,
        mode: "insensitive",
      };
    }

    if (categoryId) {
      where.categoryId = categoryId;
    }

    if (isActive !== undefined) {
      where.isActive = isActive === "true";
    }

    if (minPrice || maxPrice) {
      where.price = {};
      if (minPrice) where.price.gte = parseFloat(minPrice);
      if (maxPrice) where.price.lte = parseFloat(maxPrice);
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        select: {
          id: true,
          name: true,
          description: true,
          price: true,
          stock: true,
          isActive: true,
          createdAt: true,
          category: { select: { name: true } },
          seller: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),

      prisma.product.count({ where }),
    ]);

    const result = {
      total,
      page,
      totalPages: Math.ceil(total / limit),
      products,
    };

    await setCache(cacheKey, result, 3600);

    return successResponse(res, 200, "Products fetched", result);
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/products/:id

const getProductById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const cacheKey = `product:${id}`;

    const cached = await getCache(cacheKey);
    if (cached) {
      return successResponse(res, 200, "Product fetched (cached)", cached);
    }

    const product = await prisma.product.findFirst({
      where: {
        id,
        isDeleted: false,
      },
      include: {
        category: { select: { name: true } },
        seller: { select: { name: true, email: true } },
      },
    });

    if (!product) {
      return errorResponse(res, 404, "Product not found");
    }

    await setCache(cacheKey, product, 3600);

    return successResponse(res, 200, "Product fetched", product);
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/products/:id

const updateProduct = async (req, res, next) => {
  try {
    const { id } = req.params;

    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product || product.isDeleted) {
      return errorResponse(res, 404, "Product not found");
    }

    if (product.sellerId !== req.user.id && req.user.role !== "ADMIN") {
      return errorResponse(res, 403, "Not authorized");
    }

    const { name, description, price, stock, categoryId, isActive } = req.body;

    if (categoryId) {
      const category = await prisma.category.findUnique({
        where: { id: categoryId },
      });

      if (!category) {
        return errorResponse(res, 404, "Category not found");
      }
    }

    const updated = await prisma.product.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(description !== undefined && { description }),
        ...(price !== undefined && { price }),
        ...(stock !== undefined && { stock }),
        ...(categoryId !== undefined && { categoryId }),
        ...(isActive !== undefined && { isActive }),
        version: { increment: 1 },
      },
      include: {
        category: { select: { name: true } },
        seller: { select: { name: true } },
      },
    });

    await deleteCache(`product:${id}`);
    await deleteCachePattern("products:*");

    await createAuditLog({
      userId: req.user.id,
      action: "PRODUCT_UPDATED",
      entityType: "PRODUCT",
      entityId: product.id,
      oldValue: {
        name: product.name,
        price: product.price,
        stock: product.stock,
      },
      newValue: {
        name: updated.name,
        price: updated.price,
        stock: updated.stock,
      },
      ipAddress: req.ip,
    });

    return successResponse(res, 200, "Product updated", updated);
  } catch (error) {
    next(error);
  }
};

// DELETE /api/v1/products/:id (soft delete)
const deleteProduct = async (req, res, next) => {
  try {
    const { id } = req.params;

    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product || product.isDeleted) {
      return errorResponse(res, 404, "Product not found");
    }

    if (product.sellerId !== req.user.id && req.user.role !== "ADMIN") {
      return errorResponse(res, 403, "Not authorized");
    }

    await prisma.product.update({
      where: { id },
      data: {
        isDeleted: true,
        isActive: false,
      },
    });

    await deleteCache(`product:${id}`);
    await deleteCachePattern("products:*");

    await createAuditLog({
      userId: req.user.id,
      action: "PRODUCT_DELETED",
      entityType: "PRODUCT",
      entityId: product.id,
      ipAddress: req.ip,
    });

    return successResponse(res, 200, "Product deleted");
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createProduct,
  getAllProducts,
  getProductById,
  updateProduct,
  deleteProduct,
};
