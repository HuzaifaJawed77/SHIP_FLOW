const {body , validationResult} = require("express-validator");

const validate = (req , res , next) =>{
    const errors = validationResult(req);
    if(!errors.isEmpty()){
        return res.status(400).json({
            success:false,
            message:"Validation failed",
            errors: errors.array().map((e) => ({field : e.path , message :e.msg})),
        });
    }
    next();
};

const registerValidation = [
  body("name").trim().notEmpty().withMessage("Name is required"),
  body("email").trim().isEmail().withMessage("Valid email required"),
  body("password").isLength({ min: 6 }).withMessage("Password must be at least 6 characters"),
  body("role")
    .optional()
    .isIn(["CUSTOMER", "SELLER", "WAREHOUSE_MANAGER"])
    .withMessage("Invalid role"),
  validate,
];

const loginValidation = [
  body("email").trim().isEmail().withMessage("Valid email required"),
  body("password").notEmpty().withMessage("Password is required"),
  validate,
];

const productValidation = [
  body("name").trim().notEmpty().withMessage("Product name is required"),
  body("price").isFloat({ min: 0 }).withMessage("Valid price is required"),
  body("stock").isInt({ min: 0 }).withMessage("Valid stock quantity is required"),
  body("categoryId").notEmpty().withMessage("Category is required"),
  validate,
];

const orderValidation = [
  body("shippingAddress").trim().notEmpty().withMessage("Shipping address is required"),
  validate,
];


module.exports = {
  registerValidation,
  loginValidation,
  productValidation,
  orderValidation,
}