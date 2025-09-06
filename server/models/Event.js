import mongoose from 'mongoose';
import { CONSTANTS } from '../utils/constants.js';

const eventSchema = new mongoose.Schema({
  // Basic event information
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200,
    index: true
  },
  
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1000
  },
  
  category: {
    type: String,
    required: true,
    enum: ['sports', 'politics', 'entertainment', 'business', 'technology', 'other'],
    index: true
  },
  
  // Event status and lifecycle
  status: {
    type: String,
    enum: Object.values(CONSTANTS.EVENT_STATUS),
    default: CONSTANTS.EVENT_STATUS.UPCOMING,
    index: true
  },
  
  // Event timing
  startTime: {
    type: Date,
    required: true,
    index: true
  },
  
  endTime: {
    type: Date,
    required: true,
    validate: {
      validator: function(endTime) {
        return endTime > this.startTime;
      },
      message: 'End time must be after start time'
    }
  },
  
  // Trading cutoff time (when trading stops)
  tradingCutoff: {
    type: Date,
    required: true,
    validate: {
      validator: function(cutoff) {
        return cutoff <= this.endTime && cutoff >= this.startTime;
      },
      message: 'Trading cutoff must be between start and end time'
    }
  },
  
  // Result and resolution
  result: {
    type: String,
    enum: [...Object.values(CONSTANTS.EVENT_RESULT), null],
    default: null
  },
  
  resultDescription: {
    type: String,
    maxlength: 500
  },
  
  // Current market prices (YES + NO = 10)
  yesPrice: {
    type: Number,
    default: 5.0,
    min: 0.5,
    max: 9.5,
    validate: {
      validator: function(price) {
        return price % 0.5 === 0; // Must be multiple of 0.5
      },
      message: 'Price must be a multiple of 0.5'
    }
  },
  
  noPrice: {
    type: Number,
    default: 5.0,
    min: 0.5,
    max: 9.5,
    validate: {
      validator: function(price) {
        return price % 0.5 === 0 && (this.yesPrice + price === 10.0);
      },
      message: 'NO price must be a multiple of 0.5 and YES + NO must equal 10'
    }
  },
  
  // Analytics and risk management fields
  totalAmountCollected: {
    type: Number,
    default: 0,
    min: 0
  },

  totalYesShares: {
    type: Number,
    default: 0,
    min: 0
  },

  totalNoShares: {
    type: Number,
    default: 0,
    min: 0
  },

  // Volume and liquidity
  totalVolume: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Last traded price and time
  lastTradedPrice: {
    type: Number,
    default: null
  },
  
  lastTradedAt: {
    type: Date,
    default: null
  },
  
  // Trading volume and statistics
  totalTrades: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Market depth
  pendingYesOrders: {
    type: Number,
    default: 0,
    min: 0
  },
  
  pendingNoOrders: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Platform statistics
  totalParticipants: {
    type: Number,
    default: 0,
    min: 0
  },
  
  platformFees: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Event creator and moderation
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  moderatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  
  // Event settings
  minimumOrderAmount: {
    type: Number,
    default: 0.5,
    min: 0.5
  },
  
  maximumOrderAmount: {
    type: Number,
    default: 10000,
    min: 1
  },
  
  // Featured and visibility
  isFeatured: {
    type: Boolean,
    default: false,
    index: true
  },
  
  isVisible: {
    type: Boolean,
    default: true,
    index: true
  },
  
  // External data sources
  externalDataSource: {
    type: String,
    default: null
  },
  
  // Tags for better searchability
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  
  // Event image/banner
  imageUrl: {
    type: String,
    default: null
  },
  
  // Settlement information
  settledAt: {
    type: Date,
    default: null
  },
  
  settledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
eventSchema.index({ createdAt: -1 });
eventSchema.index({ startTime: 1 });
eventSchema.index({ endTime: 1 });
eventSchema.index({ status: 1, startTime: 1 });
eventSchema.index({ category: 1, status: 1 });
eventSchema.index({ isFeatured: -1, createdAt: -1 });
eventSchema.index({ tags: 1 });

// Compound index for active trading events
eventSchema.index({ 
  status: 1, 
  tradingCutoff: 1, 
  isVisible: 1 
});

// Text search index
eventSchema.index({
  title: 'text',
  description: 'text',
  tags: 'text'
});

// Virtual for time remaining
eventSchema.virtual('timeRemaining').get(function() {
  if (this.status === CONSTANTS.EVENT_STATUS.ENDED) return 0;
  return Math.max(0, this.endTime - Date.now());
});

// Virtual for trading time remaining
eventSchema.virtual('tradingTimeRemaining').get(function() {
  if (this.status === CONSTANTS.EVENT_STATUS.ENDED) return 0;
  return Math.max(0, this.tradingCutoff - Date.now());
});

// Virtual for current market probability (YES price as percentage)
eventSchema.virtual('yesProbability').get(function() {
  return (this.yesPrice / 10) * 100;
});

// Virtual for NO probability
eventSchema.virtual('noProbability').get(function() {
  return (this.noPrice / 10) * 100;
});

// Virtual for market activity level
eventSchema.virtual('activityLevel').get(function() {
  const totalOrders = this.pendingYesOrders + this.pendingNoOrders;
  if (totalOrders < 10) return 'low';
  if (totalOrders < 50) return 'medium';
  return 'high';
});

// Pre-save middleware to ensure price consistency
eventSchema.pre('save', function(next) {
  // Ensure YES + NO = 10
  if (Math.abs((this.yesPrice + this.noPrice) - 10.0) > 0.01) {
    this.noPrice = 10.0 - this.yesPrice;
  }
  
  // Round to nearest 0.5
  this.yesPrice = Math.round(this.yesPrice * 2) / 2;
  this.noPrice = Math.round(this.noPrice * 2) / 2;
  
  next();
});

// Instance methods
eventSchema.methods.updatePrices = function(newYesPrice) {
  this.yesPrice = Math.max(0.5, Math.min(9.5, newYesPrice));
  this.noPrice = 10.0 - this.yesPrice;
  this.lastTradedPrice = this.yesPrice;
  this.lastTradedAt = new Date();
  return this.save();
};

eventSchema.methods.canTrade = function() {
  return this.status === CONSTANTS.EVENT_STATUS.ACTIVE && 
         this.isVisible
};

eventSchema.methods.incrementVolume = function(amount) {
  this.totalVolume += amount;
  this.totalTrades += 1;
  return this.save();
};

eventSchema.methods.addParticipant = function() {
  this.totalParticipants += 1;
  return this.save();
};

eventSchema.methods.settleEvent = function(result, settledBy, resultDescription = '') {
  this.result = result;
  this.resultDescription = resultDescription;
  this.status = CONSTANTS.EVENT_STATUS.ENDED;
  this.settledAt = new Date();
  this.settledBy = settledBy;
  return this.save();
};

// Static methods
eventSchema.statics.findActiveEvents = function() {
  return this.find({
    status: CONSTANTS.EVENT_STATUS.ACTIVE,
    isVisible: true,
    tradingCutoff: { $gt: new Date() }
  }).sort({ createdAt: -1 });
};

eventSchema.statics.findUpcomingEvents = function() {
  return this.find({
    status: CONSTANTS.EVENT_STATUS.UPCOMING,
    isVisible: true,
    startTime: { $gt: new Date() }
  }).sort({ startTime: 1 });
};

eventSchema.statics.findFeaturedEvents = function() {
  return this.find({
    isFeatured: true,
    isVisible: true,
    status: { $in: [CONSTANTS.EVENT_STATUS.ACTIVE, CONSTANTS.EVENT_STATUS.UPCOMING] }
  }).sort({ createdAt: -1 });
};

eventSchema.statics.findByCategory = function(category) {
  return this.find({
    category,
    isVisible: true,
    status: { $in: [CONSTANTS.EVENT_STATUS.ACTIVE, CONSTANTS.EVENT_STATUS.UPCOMING] }
  }).sort({ createdAt: -1 });
};

const Event = mongoose.model('Event', eventSchema);
export default Event;
