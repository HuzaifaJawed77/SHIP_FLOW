const redis = require("../config/redis");

const acquireLock = async (key, ttlSeconds = 10) => {
  const lockKey = `lock:${key}`;
  const result = await redis.set(lockKey, "locked", "NX", "EX", ttlSeconds);

  return result === "OK";
};

const releaseLock = async (key) => {
  const lockKey = `lock:${key}`;
  await redis.del(lockKey);
};

module.exports = { acquireLock, releaseLock };
