// 404 — no route matched
const notFound = (req, res, next) => {
  const error = new Error(`Route not found: ${req.originalUrl}`);
  res.status(404);
  next(error);
};

// Global error handler — catches everything passed to next(error)
const errorHandler = (err, req, res, next) => {
  let statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  let message = err.message;

  // Prisma: record not found
  if (err.code === "P2025") {
    statusCode = 404;
    message = "Record not found";
  }

  // Prisma: unique constraint violation (duplicate)
  if (err.code === "P2002") {
    statusCode = 400;
    const field = err.meta?.target?.[0] || "field";
    message = `${field} already exists`;
  }

  // Prisma: foreign key constraint
  if (err.code === "P2003") {
    statusCode = 400;
    message = "Related record not found";
  }

  // JWT errors
  if (err.name === "JsonWebTokenError") {
    statusCode = 401;
    message = "Invalid token";
  }

  if (err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Token expired";
  }

  res.status(statusCode).json({
    success: false,
    message,
    stack: process.env.NODE_ENV === "development" ? err.stack : undefined,
  });
};

module.exports = { notFound, errorHandler };
