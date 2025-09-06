// Application Constants
export const CONSTANTS = {
  // Trading Constants
  PRICE_STEP: 0.5,
  MIN_PRICE: 0.5,
  MAX_PRICE: 9.5,
  TOTAL_PRICE: 10.0,
  PLATFORM_FEE: 0.10, // 10%
  SIGNUP_BONUS: 1001,

  // Order Status
  ORDER_STATUS: {
    PENDING: 'pending',
    PARTIALLY_FILLED: 'partially_filled',
    FILLED: 'filled',
    CANCELLED: 'cancelled',
    EXPIRED: 'expired'
  },

  // Order Types - Users can only BUY shares in prediction markets
  ORDER_TYPE: {
    BUY: 'buy'
    // No SELL - users only buy YES/NO shares, settlement handles the rest
  },

  // Share Types
  SHARE_TYPE: {
    YES: 'yes',
    NO: 'no'
  },

  // Event Status
  EVENT_STATUS: {
    UPCOMING: 'upcoming',
    ACTIVE: 'active',
    ENDED: 'ended',
    CANCELLED: 'cancelled',
    SUSPENDED: 'suspended'
  },

  // Event Results
  EVENT_RESULT: {
    YES: 'yes',
    NO: 'no',
    CANCELLED: 'cancelled',
    DRAW: 'draw'
  },

  // Event Categories
  EVENT_CATEGORIES: {
    SPORTS: 'sports',
    POLITICS: 'politics',
    ENTERTAINMENT: 'entertainment',
    BUSINESS: 'business',
    TECHNOLOGY: 'technology',
    OTHER: 'other'
  },

  // User Roles
  USER_ROLES: {
    USER: 'user',
    ADMIN: 'admin',
    MODERATOR: 'moderator'
  },

  // Transaction Types
  TRANSACTION_TYPE: {
    SIGNUP_BONUS: 'signup_bonus',
    ORDER_PLACED: 'order_placed',
    ORDER_CANCELLED: 'order_cancelled',
    TRADE_WIN: 'trade_win',
    TRADE_LOSS: 'trade_loss',
    PLATFORM_FEE: 'platform_fee'
  },

  // Redis Keys
  REDIS_KEYS: {
    EVENT_DATA: (eventId) => `event:${eventId}`,
    EVENT_ORDERS: (eventId, type) => `event:${eventId}:orders:${type}`,
    EVENT_TRADES: (eventId) => `event:${eventId}:trades`,
    USER_BALANCE: (userId) => `user:${userId}:balance`,
    ACTIVE_EVENTS: 'events:active',
    PRICE_HISTORY: (eventId) => `event:${eventId}:price_history`
  },

  // WebSocket Events
  WEBSOCKET_EVENTS: {
    PRICE_UPDATE: 'price_update',
    ORDER_MATCHED: 'order_matched',
    ORDER_CANCELLED: 'order_cancelled',
    WALLET_UPDATE: 'wallet_update',
    NEW_TRADE: 'new_trade',
    EVENT_ENDED: 'event_ended'
  },

  // Redis Pub/Sub Channels
  REDIS_CHANNELS: {
    PRICE_UPDATES: 'price_updates',
    ORDER_UPDATES: 'order_updates',
    TRADE_UPDATES: 'trade_updates',
    WALLET_UPDATES: 'wallet_updates',
    EVENT_UPDATES: 'event_updates'
  },

  // API Response Messages
  MESSAGES: {
    SUCCESS: {
      USER_REGISTERED: 'User registered successfully with ₹1001 bonus',
      USER_LOGGED_IN: 'User logged in successfully',
      ORDER_PLACED: 'Order placed successfully',
      ORDER_CANCELLED: 'Order cancelled successfully',
      EVENT_CREATED: 'Event created successfully',
      PRICE_UPDATED: 'Price updated successfully',
      PROFILE_UPDATED: 'Profile updated successfully'
    },
    ERROR: {
      INVALID_CREDENTIALS: 'Invalid email or password',
      USER_NOT_FOUND: 'User not found',
      EVENT_NOT_FOUND: 'Event not found',
      INSUFFICIENT_BALANCE: 'Insufficient wallet balance',
      INVALID_ORDER: 'Invalid order parameters',
      TRADING_CLOSED: 'Trading is closed for this event',
      ORDER_NOT_FOUND: 'Order not found',
      UNAUTHORIZED: 'Unauthorized access',
      SERVER_ERROR: 'Internal server error',
      VALIDATION_ERROR: 'Validation error'
    }
  },

  // Platform Settings
  PLATFORM: {
    DEFAULT_SIGNUP_BONUS: 1001,
    MIN_PRICE: 0.5,
    MAX_PRICE: 9.5,
    PRICE_INCREMENT: 0.5,
    PLATFORM_FEE_PERCENTAGE: 10, // 10% of profit
    MIN_ORDER_AMOUNT: 0.5,
    MAX_ORDER_AMOUNT: 10000,
    ORDER_EXPIRY_HOURS: 24,
    MAX_SHARES_PER_USER_PER_EVENT: 1000,
    MAX_DAILY_TRADES_PER_USER: 100
  }
};

// Helper functions
export const HELPERS = {
  // Calculate platform fee from profit
  calculatePlatformFee: (profit) => {
    return (profit * CONSTANTS.PLATFORM.PLATFORM_FEE_PERCENTAGE) / 100;
  },

  // Format price to valid increment
  formatPrice: (price) => {
    return Math.round(price * 2) / 2; // Round to nearest 0.5
  },

  // Validate price range
  isValidPrice: (price) => {
    return price >= CONSTANTS.PLATFORM.MIN_PRICE && 
           price <= CONSTANTS.PLATFORM.MAX_PRICE &&
           price % CONSTANTS.PLATFORM.PRICE_INCREMENT === 0;
  },

  // Calculate opposite price (YES + NO = 10)
  getOppositePrice: (price) => {
    return 10 - price;
  },

  // Format currency (Indian Rupees)
  formatCurrency: (amount) => {
    return `₹${amount.toFixed(2)}`;
  },

  // Calculate percentage
  calculatePercentage: (price) => {
    return ((price / 10) * 100).toFixed(1);
  }
};

export default CONSTANTS;
