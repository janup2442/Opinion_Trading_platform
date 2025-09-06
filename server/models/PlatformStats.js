import mongoose from 'mongoose';

const platformStatsSchema = new mongoose.Schema({
  // Date for daily statistics
  date: {
    type: Date,
    required: true,
    unique: true,
    index: true
  },
  
  // Platform Revenue
  totalPlatformFees: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Trading Statistics
  totalTrades: {
    type: Number,
    default: 0,
    min: 0
  },
  
  totalVolume: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // User Statistics
  activeUsers: {
    type: Number,
    default: 0,
    min: 0
  },
  
  newUsers: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Event Statistics
  activeEvents: {
    type: Number,
    default: 0,
    min: 0
  },
  
  newEvents: {
    type: Number,
    default: 0,
    min: 0
  },
  
  settledEvents: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Order Statistics
  totalOrders: {
    type: Number,
    default: 0,
    min: 0
  },
  
  // Performance Metrics
  averageTradeValue: {
    type: Number,
    default: 0,
    min: 0
  },
  
  averageFeePerTrade: {
    type: Number,
    default: 0,
    min: 0
  },
  
  profitMargin: {
    type: Number,
    default: 0,
    min: 0,
    max: 100 // Percentage
  }
}, {
  timestamps: true
});

// Indexes for efficient queries
platformStatsSchema.index({ date: -1 });
platformStatsSchema.index({ createdAt: -1 });

// Static method to get or create today's stats
platformStatsSchema.statics.getTodayStats = async function() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  let stats = await this.findOne({ date: today });
  if (!stats) {
    stats = new this({ date: today });
    await stats.save();
  }
  
  return stats;
};

// Static method to update stats
platformStatsSchema.statics.updateStats = async function(updateData) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  return await this.findOneAndUpdate(
    { date: today },
    { $inc: updateData },
    { upsert: true, new: true }
  );
};

const PlatformStats = mongoose.model('PlatformStats', platformStatsSchema);

export default PlatformStats;
