const jwt = require("jsonwebtoken");
const { user } = require("../config/db");

const generateAccessToken = (userId) =>{
    return jwt.sign(
        {id :userId},
        process.env.JWT_ACCESS_SECRET,
        {expiresIn :process.env.JWT_ACCESS_EXPIRE || "15m"}
    );
};


const generateRefreshToken = (userId) =>{
    return jwt.sign(
        {id : userId},
        process.env.JWT_REFRESH_SECRET,
        {expiresIn : process.env.JWT_REFRESH_EXPIRE || "7d"}
    );
};

const verifyAccessToken = (token) =>{
    return jwt.verify(token , process.env.JWT_ACCESS_SECRET);
};

const verifyRefreshToken = (token) =>{
    return jwt.verify(token , process.env.JWT_REFRESH_SECRET);
}

const setRefreshCookie = (res, token) =>{
    res.cookie("refreshToken" , token ,{
        httpOnly :true,
        secure: process.env.NODE_ENV === "production",
        sameSite :"strict",
        maxAge :  7 * 24 * 60 * 60 * 1000, // 7 days in ms
    });
}

module.exports = {
    generateAccessToken,
    generateRefreshToken,
    verifyAccessToken,
    verifyRefreshToken,
    setRefreshCookie,
}