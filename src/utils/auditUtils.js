const prisma = require("../config/db");


const createAuditLog = async ({
    userId , action , entityType , entityId , oldValue = null , newValue = null , ipAddress = null,
}) =>{
    try{
        await prisma.auditLog.create({
            data:{
                 userId ,
                  action ,
                   entityType , 
                   entityId , 
                   oldValue ,
                    newValue  , 
                    ipAddress, 

            },
        });
    }
    catch(error){
console.log("Audit Log Error" , error.message);
    }
};

module.exports = { createAuditLog };