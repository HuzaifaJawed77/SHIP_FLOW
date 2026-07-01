const express = require("express");
const userRouter = express.Router();
const {
  getMyProfile,
  updateMyProfile,
  deleteMyAccount,
} = require("../controllers/userController");

const { protect } = require("../middleware/authMiddleware");

userRouter.use(protect);
userRouter.get("/me", getMyProfile);
userRouter.put("/me", updateMyProfile);
userRouter.delete("/me", deleteMyAccount);

module.exports = userRouter;
