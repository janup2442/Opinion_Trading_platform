import Redis from 'ioredis';

// Redis connection configuration
const redisConfig = {
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  retryDelayOnFailover: 100,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 3,
  lazyConnect: true,
  connectTimeout: 10000,
  commandTimeout: 5000,
  retryDelayOnClusterDown: 300,
  retryDelayOnTimeout: 100,
  maxRetriesPerRequest: null,
  keepAlive: 30000,
};

// Create Redis clients
const redisClient = new Redis(redisConfig);
const redisPub = new Redis(redisConfig);  // For publishing
const redisSub = new Redis(redisConfig);  // For subscribing

// Redis client for general operations
redisClient.on('connect', () => {
  console.log('✅ Redis Client Connected');
});

redisClient.on('error', (err) => {
  console.error('❌ Redis Client Error:', err.message);
  // Don't exit process in development
  if (process.env.NODE_ENV === 'production') {
    setTimeout(() => process.exit(1), 5000);
  }
});

redisClient.on('close', () => {
  console.log('⚠️  Redis Client Connection Closed');
});

// Redis publisher
redisPub.on('connect', () => {
  console.log('✅ Redis Publisher Connected');
});

redisPub.on('error', (err) => {
  console.error('❌ Redis Publisher Error:', err.message);
});

redisPub.on('close', () => {
  console.log('⚠️  Redis Publisher Connection Closed');
});

// Redis subscriber
redisSub.on('connect', () => {
  console.log('✅ Redis Subscriber Connected');
});

redisSub.on('error', (err) => {
  console.error('❌ Redis Subscriber Error:', err.message);
});

redisSub.on('close', () => {
  console.log('⚠️  Redis Subscriber Connection Closed');
});

// Connect to Redis
const connectRedis = async () => {
  try {
    console.log(`🔄 Attempting Redis connection to ${redisConfig.host}:${redisConfig.port}`);
    
    await Promise.all([
      redisClient.connect(),
      redisPub.connect(),
      redisSub.connect()
    ]);
    
    // Test connection
    await redisClient.ping();
    console.log('🚀 All Redis connections established');
    
  } catch (error) {
    console.error('❌ Redis connection failed:', error.message);
    console.log('⚠️  Continuing without Redis (some features may be limited)');
    
    // In development, continue without Redis
    if (process.env.NODE_ENV === 'development') {
      console.log('💡 To fix: Make sure Redis server is running on port', redisConfig.port);
      return false;
    } else {
      process.exit(1);
    }
  }
};

// Graceful shutdown
const closeRedis = async () => {
  await Promise.all([
    redisClient.quit(),
    redisPub.quit(),
    redisSub.quit()
  ]);
  console.log('🔒 Redis connections closed');
};

process.on('SIGINT', closeRedis);
process.on('SIGTERM', closeRedis);

export { redisClient, redisPub, redisSub, connectRedis, closeRedis };
