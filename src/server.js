require("dotenv").config();
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const morgan = require("morgan");
const redis = require("../src/config/redis");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const { globalLimiter } = require("./middleware/rateLimitMiddleware");

const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const userRoutes = require("./routes/userRoutes");
const productRoutes = require("./routes/productRoutes");
const cartRoutes = require("./routes/cartRoutes");
const orderRoutes = require("./routes/orderRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const inventoryRoutes    = require("./routes/inventoryRoutes");
const notificationRoutes    = require("./routes/notificationRoutes");



const lowStockJob           = require("./jobs/lowStockJob")
const cancelStaleOrdersJob  = require("./jobs/cancelStaleOrdersJob");
const cleanNotificationsJob = require("./jobs/cleanNotificationsJob");


const app = express();

app.use(cors({origin: process.env.CLIENT_URL || "*", credentials: true,}));
app.use(globalLimiter);                                       // Rate limiting
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(morgan("dev"));

app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/products", productRoutes);
app.use("/api/v1/cart", cartRoutes);
app.use("/api/v1/orders", orderRoutes);
app.use("/api/v1/payments", paymentRoutes);
app.use("/api/v1/inventory", inventoryRoutes);
app.use("/api/v1/notifications", notificationRoutes);


app.use(notFound);
app.use(errorHandler);

lowStockJob();
cancelStaleOrdersJob();
cleanNotificationsJob();

redis.ping();

const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
