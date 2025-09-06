import mongoose from 'mongoose';
import { CONSTANTS } from '../utils/constants.js';

const orderSchema = new mongoose.Schema({
  // Order identification
  orderId: {
    type: String,
    unique: true,
    required: true,
    index: true
  },

  // User and event references
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },

  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true,
    index: true
  },

  // Order details
  orderType: {
    type: String,
    enum: Object.values(CONSTANTS.ORDER_TYPE),
    required: true,
    index: true
  },

  shareType: {
    type: String,
    enum: Object.values(CONSTANTS.SHARE_TYPE),
    required: true,
    index: true
  },

  // Pricing and quantity
  price: {
    type: Number,
    required: true,
    min: CONSTANTS.MIN_PRICE,
    max: CONSTANTS.MAX_PRICE,
    validate: {
      validator: function(price) {
        return price % CONSTANTS.PRICE_STEP === 0;
      },
      message: 'Price must be a multiple of 0.5'
    }
  },

  quantity: {
    type: Number,
    required: true,
    min: 1,
    max: 10000,
    validate: {
      validator: Number.isInteger,
      message: 'Quantity must be a whole number'
    }
  },

  // Calculated amounts
  totalAmount: {
    type: Number,
    required: true,
    min: 0.5
  },

  filledQuantity: {
    type: Number,
    default: 0,
    min: 0,
    validate: {
      validator: function(filledQty) {
        return filledQty <= this.quantity;
      },
      message: 'Filled quantity cannot exceed order quantity'
    }
  },

  remainingQuantity: {
    type: Number,
    required: true,
    min: 0
  },

  averageFillPrice: {
    type: Number,
    default: 0,
    min: 0
  },

  // Order status and lifecycle
  status: {
    type: String,
    enum: Object.values(CONSTANTS.ORDER_STATUS),
    default: CONSTANTS.ORDER_STATUS.PENDING,
    index: true
  },

  // Timing information
  placedAt: {
    type: Date,
    default: Date.now,
    index: true
  },

  expiresAt: {
    type: Date,
    required: true,
    index: true
  },

  filledAt: {
    type: Date,
    default: null
  },

  cancelledAt: {
    type: Date,
    default: null
  },

  // Financial tracking
  lockedAmount: {
    type: Number,
    required: true,
    min: 0
  },

  platformFee: {
    type: Number,
    default: 0,
    min: 0
  },

  netAmount: {
    type: Number,
    required: true
  },

  // Order metadata
  isPartialFillAllowed: {
    type: Boolean,
    default: true
  },

  priority: {
    type: Number,
    default: 0,
    index: true
  },

  source: {
    type: String,
    enum: ['web', 'mobile', 'api'],
    default: 'web'
  },

  // Cancellation details
  cancelReason: {
    type: String,
    enum: ['user_cancelled', 'expired', 'system_cancelled', 'insufficient_balance', 'event_ended'],
    default: null
  },

  cancelledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },

  // Market maker information
  isMarketMaker: {
    type: Boolean,
    default: false
  },

  // Trade executions (for audit trail)
  executions: [{
    tradeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trade'
    },
    executedQuantity: Number,
    executedPrice: Number,
    executedAt: Date,
    counterPartyOrderId: String
  }],

  // Additional metadata
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    default: new Map()
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
orderSchema.index({ userId: 1, status: 1 });
orderSchema.index({ eventId: 1, shareType: 1, orderType: 1 });
orderSchema.index({ eventId: 1, status: 1, price: 1 });
orderSchema.index({ status: 1, expiresAt: 1 });
orderSchema.index({ placedAt: -1 });
orderSchema.index({ eventId: 1, shareType: 1, price: 1, placedAt: 1 }); // Order book query

// Compound index for matching engine
orderSchema.index({
  eventId: 1,
  shareType: 1,
  orderType: 1,
  status: 1,
  price: -1, // DESC for buy orders, ASC for sell orders
  placedAt: 1
});

// Virtual fields
orderSchema.virtual('isActive').get(function() {
  return this.status === CONSTANTS.ORDER_STATUS.PENDING && 
         this.expiresAt > new Date() &&
         this.remainingQuantity > 0;
});

orderSchema.virtual('isFilled').get(function() {
  return this.status === CONSTANTS.ORDER_STATUS.FILLED || 
         this.filledQuantity === this.quantity;
});

orderSchema.virtual('isPartiallyFilled').get(function() {
  return this.status === CONSTANTS.ORDER_STATUS.PARTIALLY_FILLED || 
         (this.filledQuantity > 0 && this.filledQuantity < this.quantity);
});

orderSchema.virtual('fillPercentage').get(function() {
  return this.quantity > 0 ? (this.filledQuantity / this.quantity) * 100 : 0;
});

orderSchema.virtual('timeToExpiry').get(function() {
  return Math.max(0, this.expiresAt - Date.now());
});

// Pre-save middleware
orderSchema.pre('save', function(next) {
  // Calculate remaining quantity
  this.remainingQuantity = this.quantity - this.filledQuantity;
  
  // Calculate total amount
  this.totalAmount = this.price * this.quantity;
  
  // Calculate net amount (total - platform fee)
  this.netAmount = this.totalAmount - this.platformFee;
  
  // Update status based on filled quantity
  if (this.filledQuantity === 0) {
    this.status = CONSTANTS.ORDER_STATUS.PENDING;
  } else if (this.filledQuantity < this.quantity) {
    this.status = CONSTANTS.ORDER_STATUS.PARTIALLY_FILLED;
  } else if (this.filledQuantity >= this.quantity) {
    this.status = CONSTANTS.ORDER_STATUS.FILLED;
    this.filledAt = this.filledAt || new Date();
  }
  
  // Set locked amount for buy orders
  if (this.orderType === CONSTANTS.ORDER_TYPE.BUY) {
    this.lockedAmount = this.remainingQuantity * this.price;
  } else {
    this.lockedAmount = this.remainingQuantity; // For sell orders, lock the shares
  }
  
  next();
});

// Instance methods
orderSchema.methods.canBeCancelled = function() {
  return this.status === CONSTANTS.ORDER_STATUS.PENDING || 
         this.status === CONSTANTS.ORDER_STATUS.PARTIALLY_FILLED;
};

orderSchema.methods.cancel = function(reason = 'user_cancelled', cancelledBy = null) {
  if (!this.canBeCancelled()) {
    throw new Error('Order cannot be cancelled');
  }
  
  this.status = CONSTANTS.ORDER_STATUS.CANCELLED;
  this.cancelReason = reason;
  this.cancelledBy = cancelledBy;
  this.cancelledAt = new Date();
  
  return this.save();
};

orderSchema.methods.addExecution = function(execution) {
  this.executions.push(execution);
  this.filledQuantity += execution.executedQuantity;
  
  // Update average fill price
  const totalExecutedValue = this.executions.reduce((sum, exec) => {
    return sum + (exec.executedQuantity * exec.executedPrice);
  }, 0);
  
  this.averageFillPrice = totalExecutedValue / this.filledQuantity;
  
  return this.save();
};

orderSchema.methods.expire = function() {
  if (this.status === CONSTANTS.ORDER_STATUS.PENDING || 
      this.status === CONSTANTS.ORDER_STATUS.PARTIALLY_FILLED) {
    this.status = CONSTANTS.ORDER_STATUS.EXPIRED;
    this.cancelReason = 'expired';
    this.cancelledAt = new Date();
    return this.save();
  }
  return Promise.resolve(this);
};

// Static methods
orderSchema.statics.generateOrderId = function() {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `ORD_${timestamp}_${random}`.toUpperCase();
};

orderSchema.statics.getActiveOrders = function(eventId, shareType = null) {
  const query = {
    eventId,
    status: CONSTANTS.ORDER_STATUS.PENDING,
    expiresAt: { $gt: new Date() },
    remainingQuantity: { $gt: 0 }
  };
  
  if (shareType) {
    query.shareType = shareType;
  }
  
  return this.find(query).sort({ price: -1, placedAt: 1 });
};

orderSchema.statics.getUserOrders = function(userId, options = {}) {
  const {
    eventId = null,
    status = null,
    limit = 50,
    page = 1
  } = options;
  
  const query = { userId };
  
  if (eventId) query.eventId = eventId;
  if (status) query.status = status;
  
  const skip = (page - 1) * limit;
  
  return this.find(query)
    .populate('eventId', 'title category status')
    .sort({ placedAt: -1 })
    .skip(skip)
    .limit(limit);
};

orderSchema.statics.getOrderBook = function(eventId) {
  const pipeline = [
    {
      $match: {
        eventId: new mongoose.Types.ObjectId(eventId),
        status: CONSTANTS.ORDER_STATUS.PENDING,
        expiresAt: { $gt: new Date() },
        remainingQuantity: { $gt: 0 }
      }
    },
    {
      $group: {
        _id: {
          shareType: '$shareType',
          orderType: '$orderType',
          price: '$price'
        },
        totalQuantity: { $sum: '$remainingQuantity' },
        orderCount: { $sum: 1 },
        orders: {
          $push: {
            orderId: '$orderId',
            userId: '$userId',
            quantity: '$remainingQuantity',
            placedAt: '$placedAt'
          }
        }
      }
    },
    {
      $sort: {
        '_id.shareType': 1,
        '_id.orderType': 1,
        '_id.price': -1
      }
    }
  ];
  
  return this.aggregate(pipeline);
};

orderSchema.statics.findExpiredOrders = function() {
  return this.find({
    status: { $in: [CONSTANTS.ORDER_STATUS.PENDING, CONSTANTS.ORDER_STATUS.PARTIALLY_FILLED] },
    expiresAt: { $lt: new Date() }
  });
};

orderSchema.statics.getMatchingOrders = function(eventId, shareType, orderType, price, excludeUserId = null) {
  const oppositeOrderType = orderType === CONSTANTS.ORDER_TYPE.BUY ? 
    CONSTANTS.ORDER_TYPE.SELL : CONSTANTS.ORDER_TYPE.BUY;
  
  const query = {
    eventId,
    shareType,
    orderType: oppositeOrderType,
    status: CONSTANTS.ORDER_STATUS.PENDING,
    expiresAt: { $gt: new Date() },
    remainingQuantity: { $gt: 0 }
  };
  
  // Price matching logic
  if (orderType === CONSTANTS.ORDER_TYPE.BUY) {
    // For buy orders, match with sell orders at or below the buy price
    query.price = { $lte: price };
  } else {
    // For sell orders, match with buy orders at or above the sell price
    query.price = { $gte: price };
  }
  
  if (excludeUserId) {
    query.userId = { $ne: excludeUserId };
  }
  
  // Sort by price (best price first) then by time (FIFO)
  const sortOrder = orderType === CONSTANTS.ORDER_TYPE.BUY ? 
    { price: 1, placedAt: 1 } : // For buy orders, prefer lowest sell prices first
    { price: -1, placedAt: 1 }; // For sell orders, prefer highest buy prices first
  
  return this.find(query).sort(sortOrder);
};

const Order = mongoose.model('Order', orderSchema);
export default Order;
