import mongoose from 'mongoose';
import { CONSTANTS } from '../utils/constants.js';

const tradeSchema = new mongoose.Schema({
  // Trade identification
  tradeId: {
    type: String,
    unique: true,
    required: true,
    index: true
  },

  // Event reference
  eventId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true,
    index: true
  },

  // Order references
  buyOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: true,
    index: true
  },

  sellOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: true,
    index: true
  },

  // User references
  buyUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },

  sellUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },

  // Trade details
  shareType: {
    type: String,
    enum: Object.values(CONSTANTS.SHARE_TYPE),
    required: true,
    index: true
  },

  // Execution details
  executedPrice: {
    type: Number,
    required: true,
    min: CONSTANTS.MIN_PRICE,
    max: CONSTANTS.MAX_PRICE
  },

  executedQuantity: {
    type: Number,
    required: true,
    min: 1,
    validate: {
      validator: Number.isInteger,
      message: 'Executed quantity must be a whole number'
    }
  },

  // Financial calculations
  tradeValue: {
    type: Number,
    required: true,
    min: 0
  },

  // Platform fees (10% of profit for winner)
  buyerFee: {
    type: Number,
    default: 0,
    min: 0
  },

  sellerFee: {
    type: Number,
    default: 0,
    min: 0
  },

  totalPlatformFee: {
    type: Number,
    default: 0,
    min: 0
  },

  // Net amounts after fees
  buyerNetAmount: {
    type: Number,
    required: true
  },

  sellerNetAmount: {
    type: Number,
    required: true
  },

  // Trade execution details
  executedAt: {
    type: Date,
    default: Date.now,
    index: true
  },

  // Market data at trade time
  marketPriceAtExecution: {
    yesPrice: Number,
    noPrice: Number
  },

  // Trade sequence for ordering
  sequenceNumber: {
    type: Number,
    required: true,
    index: true
  },

  // Trade source and metadata
  source: {
    type: String,
    enum: ['market_order', 'limit_order', 'system_trade'],
    default: 'limit_order'
  },

  // Settlement status
  settlementStatus: {
    type: String,
    enum: ['pending', 'settled', 'failed'],
    default: 'pending',
    index: true
  },

  settledAt: {
    type: Date,
    default: null
  },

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
tradeSchema.index({ eventId: 1, executedAt: -1 });
tradeSchema.index({ buyUserId: 1, executedAt: -1 });
tradeSchema.index({ sellUserId: 1, executedAt: -1 });
tradeSchema.index({ eventId: 1, shareType: 1, executedAt: -1 });
tradeSchema.index({ executedAt: -1 });
tradeSchema.index({ sequenceNumber: -1 });

// Compound indexes for analytics
tradeSchema.index({
  eventId: 1,
  shareType: 1,
  executedPrice: 1,
  executedAt: 1
});

// Virtual fields
tradeSchema.virtual('buyerProfit').get(function() {
  // Profit calculation will be done when event settles
  // This is just the trade value for now
  return this.tradeValue;
});

tradeSchema.virtual('sellerProfit').get(function() {
  // Profit calculation will be done when event settles
  return this.tradeValue;
});

tradeSchema.virtual('isSettled').get(function() {
  return this.settlementStatus === 'settled';
});

tradeSchema.virtual('age').get(function() {
  return Date.now() - this.executedAt;
});

// Pre-save middleware
tradeSchema.pre('save', function(next) {
  // Calculate trade value
  this.tradeValue = this.executedPrice * this.executedQuantity;
  
  // Calculate net amounts (fees applied later during settlement)
  this.buyerNetAmount = this.tradeValue;
  this.sellerNetAmount = this.tradeValue;
  
  // Set total platform fee
  this.totalPlatformFee = this.buyerFee + this.sellerFee;
  
  next();
});

// Instance methods
tradeSchema.methods.settle = async function() {
  if (this.settlementStatus === 'settled') {
    return this;
  }
  
  try {
    // Settlement logic would go here
    // For now, just mark as settled
    this.settlementStatus = 'settled';
    this.settledAt = new Date();
    
    return await this.save();
  } catch (error) {
    this.settlementStatus = 'failed';
    throw error;
  }
};

tradeSchema.methods.calculateFees = function(eventResult) {
  // Platform fee is 10% of profit, calculated when event settles
  if (eventResult) {
    const winningShareType = eventResult === CONSTANTS.EVENT_RESULT.YES ? 
      CONSTANTS.SHARE_TYPE.YES : CONSTANTS.SHARE_TYPE.NO;
    
    if (this.shareType === winningShareType) {
      // Winner pays 10% fee on profit
      const profit = (10 - this.executedPrice) * this.executedQuantity;
      const platformFee = profit * CONSTANTS.PLATFORM_FEE;
      
      this.buyerFee = platformFee;
      this.sellerFee = 0;
    } else {
      // Loser pays nothing additional
      this.buyerFee = 0;
      this.sellerFee = 0;
    }
    
    this.totalPlatformFee = this.buyerFee + this.sellerFee;
  }
  
  return this;
};

// Static methods
tradeSchema.statics.generateTradeId = function() {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `TRD_${timestamp}_${random}`.toUpperCase();
};

tradeSchema.statics.getNextSequenceNumber = async function() {
  const lastTrade = await this.findOne().sort({ sequenceNumber: -1 });
  return lastTrade ? lastTrade.sequenceNumber + 1 : 1;
};

tradeSchema.statics.getTradeHistory = function(eventId, options = {}) {
  const {
    shareType = null,
    limit = 100,
    page = 1,
    sortBy = 'executedAt',
    sortOrder = -1
  } = options;
  
  const query = { eventId };
  if (shareType) query.shareType = shareType;
  
  const skip = (page - 1) * limit;
  const sort = {};
  sort[sortBy] = sortOrder;
  
  return this.find(query)
    .populate('buyUserId', 'firstName lastName')
    .populate('sellUserId', 'firstName lastName')
    .sort(sort)
    .skip(skip)
    .limit(limit);
};

tradeSchema.statics.getUserTrades = function(userId, options = {}) {
  const {
    eventId = null,
    shareType = null,
    limit = 50,
    page = 1
  } = options;
  
  const query = {
    $or: [
      { buyUserId: userId },
      { sellUserId: userId }
    ]
  };
  
  if (eventId) query.eventId = eventId;
  if (shareType) query.shareType = shareType;
  
  const skip = (page - 1) * limit;
  
  return this.find(query)
    .populate('eventId', 'title category status')
    .sort({ executedAt: -1 })
    .skip(skip)
    .limit(limit);
};

tradeSchema.statics.getPriceHistory = function(eventId, shareType, timeframe = '1h') {
  const timeframeMinutes = {
    '1m': 1,
    '5m': 5,
    '15m': 15,
    '1h': 60,
    '4h': 240,
    '1d': 1440
  };
  
  const minutes = timeframeMinutes[timeframe] || 60;
  const groupInterval = minutes * 60 * 1000; // Convert to milliseconds
  
  const pipeline = [
    {
      $match: {
        eventId: new mongoose.Types.ObjectId(eventId),
        shareType: shareType,
        settlementStatus: 'settled'
      }
    },
    {
      $addFields: {
        timeInterval: {
          $subtract: [
            '$executedAt',
            { $mod: [{ $toLong: '$executedAt' }, groupInterval] }
          ]
        }
      }
    },
    {
      $group: {
        _id: '$timeInterval',
        open: { $first: '$executedPrice' },
        high: { $max: '$executedPrice' },
        low: { $min: '$executedPrice' },
        close: { $last: '$executedPrice' },
        volume: { $sum: '$executedQuantity' },
        trades: { $sum: 1 },
        avgPrice: { $avg: '$executedPrice' }
      }
    },
    {
      $sort: { '_id': 1 }
    }
  ];
  
  return this.aggregate(pipeline);
};

tradeSchema.statics.getMarketStats = function(eventId, shareType = null) {
  const match = { eventId: new mongoose.Types.ObjectId(eventId) };
  if (shareType) match.shareType = shareType;
  
  const pipeline = [
    { $match: match },
    {
      $group: {
        _id: shareType ? null : '$shareType',
        totalVolume: { $sum: '$tradeValue' },
        totalTrades: { $sum: 1 },
        totalQuantity: { $sum: '$executedQuantity' },
        avgPrice: { $avg: '$executedPrice' },
        minPrice: { $min: '$executedPrice' },
        maxPrice: { $max: '$executedPrice' },
        lastPrice: { $last: '$executedPrice' },
        lastTradeTime: { $last: '$executedAt' }
      }
    }
  ];
  
  return this.aggregate(pipeline);
};

tradeSchema.statics.findTradesForSettlement = function(eventId) {
  return this.find({
    eventId,
    settlementStatus: 'pending'
  }).populate('buyUserId sellUserId');
};

const Trade = mongoose.model('Trade', tradeSchema);
export default Trade;
