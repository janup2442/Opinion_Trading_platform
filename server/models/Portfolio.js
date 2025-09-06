import mongoose from 'mongoose';
import { CONSTANTS } from '../utils/constants.js';

const portfolioSchema = new mongoose.Schema({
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

  // Share holdings
  yesShares: {
    type: Number,
    default: 0,
    min: 0
  },

  noShares: {
    type: Number,
    default: 0,
    min: 0
  },

  // Average purchase prices
  yesAveragePrice: {
    type: Number,
    default: 0,
    min: 0
  },

  noAveragePrice: {
    type: Number,
    default: 0,
    min: 0
  },

  // Investment tracking
  totalInvested: {
    type: Number,
    default: 0,
    min: 0
  },

  totalYesInvestment: {
    type: Number,
    default: 0,
    min: 0
  },

  totalNoInvestment: {
    type: Number,
    default: 0,
    min: 0
  },

  // Profit/Loss tracking
  realizedPnL: {
    type: Number,
    default: 0
  },

  unrealizedPnL: {
    type: Number,
    default: 0
  },

  // Transaction counts
  totalTrades: {
    type: Number,
    default: 0,
    min: 0
  },

  winningTrades: {
    type: Number,
    default: 0,
    min: 0
  },

  losingTrades: {
    type: Number,
    default: 0,
    min: 0
  },

  // Settlement information
  isSettled: {
    type: Boolean,
    default: false,
    index: true
  },

  settledAt: {
    type: Date,
    default: null
  },

  finalPayout: {
    type: Number,
    default: 0,
    min: 0
  },

  // Performance metrics
  roi: {
    type: Number,
    default: 0
  },

  // Portfolio status
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },

  // Last update timestamp
  lastUpdated: {
    type: Date,
    default: Date.now,
    index: true
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Compound indexes
portfolioSchema.index({ userId: 1, eventId: 1 }, { unique: true });
portfolioSchema.index({ userId: 1, isActive: 1 });
portfolioSchema.index({ eventId: 1, isActive: 1 });
portfolioSchema.index({ userId: 1, isSettled: 1 });

// Virtual fields
portfolioSchema.virtual('totalShares').get(function() {
  return this.yesShares + this.noShares;
});

portfolioSchema.virtual('totalCurrentValue').get(function() {
  // This would be calculated with current market prices
  // For now, return the invested amount
  return this.totalInvested;
});

portfolioSchema.virtual('netPnL').get(function() {
  return this.realizedPnL + this.unrealizedPnL;
});

portfolioSchema.virtual('successRate').get(function() {
  if (this.totalTrades === 0) return 0;
  return (this.winningTrades / this.totalTrades) * 100;
});

portfolioSchema.virtual('averageTradeSize').get(function() {
  if (this.totalTrades === 0) return 0;
  return this.totalInvested / this.totalTrades;
});

portfolioSchema.virtual('hasShares').get(function() {
  return this.totalShares > 0;
});

// Pre-save middleware
portfolioSchema.pre('save', function(next) {
  this.lastUpdated = new Date();
  
  // Calculate total investment
  this.totalInvested = this.totalYesInvestment + this.totalNoInvestment;
  
  // Calculate ROI if settled
  if (this.isSettled && this.totalInvested > 0) {
    this.roi = ((this.finalPayout - this.totalInvested) / this.totalInvested) * 100;
  }
  
  next();
});

// Instance methods
portfolioSchema.methods.addTrade = function(shareType, quantity, price, isSellingTrade = false) {
  if (isSellingTrade) {
    // Selling shares
    if (shareType === CONSTANTS.SHARE_TYPE.YES) {
      if (this.yesShares < quantity) {
        throw new Error('Insufficient YES shares to sell');
      }
      this.yesShares -= quantity;
      this.realizedPnL += (price - this.yesAveragePrice) * quantity;
    } else {
      if (this.noShares < quantity) {
        throw new Error('Insufficient NO shares to sell');
      }
      this.noShares -= quantity;
      this.realizedPnL += (price - this.noAveragePrice) * quantity;
    }
  } else {
    // Buying shares
    const tradeValue = price * quantity;
    
    if (shareType === CONSTANTS.SHARE_TYPE.YES) {
      // Update average price using weighted average
      const totalValue = (this.yesShares * this.yesAveragePrice) + tradeValue;
      const totalShares = this.yesShares + quantity;
      
      this.yesAveragePrice = totalShares > 0 ? totalValue / totalShares : 0;
      this.yesShares = totalShares;
      this.totalYesInvestment += tradeValue;
    } else {
      // Update average price using weighted average
      const totalValue = (this.noShares * this.noAveragePrice) + tradeValue;
      const totalShares = this.noShares + quantity;
      
      this.noAveragePrice = totalShares > 0 ? totalValue / totalShares : 0;
      this.noShares = totalShares;
      this.totalNoInvestment += tradeValue;
    }
  }
  
  this.totalTrades += 1;
  return this.save();
};

portfolioSchema.methods.updateUnrealizedPnL = function(currentYesPrice, currentNoPrice) {
  let unrealizedPnL = 0;
  
  if (this.yesShares > 0) {
    unrealizedPnL += (currentYesPrice - this.yesAveragePrice) * this.yesShares;
  }
  
  if (this.noShares > 0) {
    unrealizedPnL += (currentNoPrice - this.noAveragePrice) * this.noShares;
  }
  
  this.unrealizedPnL = unrealizedPnL;
  return this.save();
};

portfolioSchema.methods.settle = function(eventResult) {
  if (this.isSettled) {
    throw new Error('Portfolio already settled');
  }
  
  let payout = 0;
  
  if (eventResult === CONSTANTS.EVENT_RESULT.YES) {
    // YES wins, each YES share pays ₹10
    payout = this.yesShares * 10;
    if (payout > this.totalYesInvestment) {
      this.winningTrades += 1;
    } else if (payout < this.totalYesInvestment) {
      this.losingTrades += 1;
    }
  } else if (eventResult === CONSTANTS.EVENT_RESULT.NO) {
    // NO wins, each NO share pays ₹10
    payout = this.noShares * 10;
    if (payout > this.totalNoInvestment) {
      this.winningTrades += 1;
    } else if (payout < this.totalNoInvestment) {
      this.losingTrades += 1;
    }
  } else {
    // Event cancelled or draw - refund original investment
    payout = this.totalInvested;
  }
  
  // Apply platform fee (10% on profit)
  const profit = Math.max(0, payout - this.totalInvested);
  const platformFee = profit * CONSTANTS.PLATFORM_FEE;
  
  this.finalPayout = payout - platformFee;
  this.realizedPnL = this.finalPayout - this.totalInvested;
  this.unrealizedPnL = 0; // All PnL is now realized
  this.isSettled = true;
  this.settledAt = new Date();
  this.isActive = false;
  
  return this.save();
};

portfolioSchema.methods.canSell = function(shareType, quantity) {
  if (shareType === CONSTANTS.SHARE_TYPE.YES) {
    return this.yesShares >= quantity;
  } else {
    return this.noShares >= quantity;
  }
};

// Static methods
portfolioSchema.statics.findOrCreatePortfolio = async function(userId, eventId) {
  let portfolio = await this.findOne({ userId, eventId });
  
  if (!portfolio) {
    portfolio = new this({
      userId,
      eventId,
      yesShares: 0,
      noShares: 0,
      yesAveragePrice: 0,
      noAveragePrice: 0
    });
    await portfolio.save();
  }
  
  return portfolio;
};

portfolioSchema.statics.getUserPortfolios = function(userId, options = {}) {
  const {
    isActive = null,
    isSettled = null,
    limit = 50,
    page = 1
  } = options;
  
  const query = { userId };
  
  if (isActive !== null) query.isActive = isActive;
  if (isSettled !== null) query.isSettled = isSettled;
  
  const skip = (page - 1) * limit;
  
  return this.find(query)
    .populate('eventId', 'title category status yesPrice noPrice')
    .sort({ lastUpdated: -1 })
    .skip(skip)
    .limit(limit);
};

portfolioSchema.statics.getEventPortfolios = function(eventId, options = {}) {
  const {
    hasShares = true,
    limit = 100,
    page = 1
  } = options;
  
  const query = { eventId, isActive: true };
  
  if (hasShares) {
    query.$or = [
      { yesShares: { $gt: 0 } },
      { noShares: { $gt: 0 } }
    ];
  }
  
  const skip = (page - 1) * limit;
  
  return this.find(query)
    .populate('userId', 'firstName lastName')
    .sort({ totalInvested: -1 })
    .skip(skip)
    .limit(limit);
};

portfolioSchema.statics.getPortfolioSummary = function(userId) {
  const pipeline = [
    { $match: { userId: new mongoose.Types.ObjectId(userId) } },
    {
      $group: {
        _id: null,
        totalPortfolios: { $sum: 1 },
        activePortfolios: {
          $sum: { $cond: ['$isActive', 1, 0] }
        },
        settledPortfolios: {
          $sum: { $cond: ['$isSettled', 1, 0] }
        },
        totalInvested: { $sum: '$totalInvested' },
        totalRealizedPnL: { $sum: '$realizedPnL' },
        totalUnrealizedPnL: { $sum: '$unrealizedPnL' },
        totalFinalPayout: { $sum: '$finalPayout' },
        totalTrades: { $sum: '$totalTrades' },
        totalWinningTrades: { $sum: '$winningTrades' },
        totalLosingTrades: { $sum: '$losingTrades' }
      }
    },
    {
      $addFields: {
        netPnL: { $add: ['$totalRealizedPnL', '$totalUnrealizedPnL'] },
        winRate: {
          $cond: [
            { $gt: ['$totalTrades', 0] },
            { $multiply: [{ $divide: ['$totalWinningTrades', '$totalTrades'] }, 100] },
            0
          ]
        },
        avgInvestmentPerPortfolio: {
          $cond: [
            { $gt: ['$totalPortfolios', 0] },
            { $divide: ['$totalInvested', '$totalPortfolios'] },
            0
          ]
        }
      }
    }
  ];
  
  return this.aggregate(pipeline);
};

portfolioSchema.statics.getLeaderboard = function(eventId = null, options = {}) {
  const {
    sortBy = 'netPnL',
    limit = 20,
    page = 1
  } = options;
  
  const match = {};
  if (eventId) {
    match.eventId = new mongoose.Types.ObjectId(eventId);
  }
  
  const skip = (page - 1) * limit;
  
  const pipeline = [
    { $match: match },
    {
      $lookup: {
        from: 'users',
        localField: 'userId',
        foreignField: '_id',
        as: 'user'
      }
    },
    { $unwind: '$user' },
    {
      $addFields: {
        netPnL: { $add: ['$realizedPnL', '$unrealizedPnL'] }
      }
    },
    { $sort: { [sortBy]: -1 } },
    { $skip: skip },
    { $limit: limit },
    {
      $project: {
        userId: 1,
        eventId: 1,
        totalInvested: 1,
        realizedPnL: 1,
        unrealizedPnL: 1,
        netPnL: 1,
        roi: 1,
        totalTrades: 1,
        winningTrades: 1,
        'user.firstName': 1,
        'user.lastName': 1
      }
    }
  ];
  
  return this.aggregate(pipeline);
};

const Portfolio = mongoose.model('Portfolio', portfolioSchema);
export default Portfolio;
