const successResponse = (res , statusCode , message ,data = null) =>{
    const response = {success :true , message };
    if(data!== null ) 
        response.data = data ;
    return res.status(statusCode).json(response);
};

const errorResponse = (res , statusCode , message) =>{
    return res.status(statusCode).json({success : false , message});
};

const getPagination = (query) =>{
    const page = Math.max(1 , parseInt(query.page) || 1);
    const limit = Math.min(50 , parseInt(query.limit) || 10);
    const skip = (page -1) * limit;
    return {page, limit, skip};
};

module.exports = {successResponse , errorResponse,getPagination};