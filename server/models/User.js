import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { CONSTANTS } from '../utils/constants.js';

const userSchema = new mongoose.Schema({
  // Basic user information
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },
  
  password: {
    type: String,
    required: function() {
      return !this.googleId; // Password required only if not using Google OAuth
    },
    minlength: 6
  },
  
  // Google OAuth
  googleId: {
    type: String,
    sparse: true // Allows multiple null values but enforces uniqueness for non-null values
  },
  
  // Profile information
  firstName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 50
  },
  
  lastName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 50
  },
  
  profilePicture: {
    type: String,
    default: null
  },
  
  // User role and status
  role: {
    type: String,
    enum: Object.values(CONSTANTS.USER_ROLES),
    default: CONSTANTS.USER_ROLES.USER
  },
  
  isActive: {
    type: Boolean,
    default: true
  },
  
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  
  // Virtual wallet system
  walletBalance: {
    type: Number,
    default: CONSTANTS.SIGNUP_BONUS, // ₹1001 bonus for new users
    min: 0
  },
  
  totalDeposits: {
    type: Number,
    default: 0,
    min: 0
  },
  
  totalWithdrawals: {
    type: Number,
    default: 0,
    min: 0
  },
  
  totalProfits: {
    type: Number,
    default: 0
  },
  
  totalLosses: {
    type: Number,
    default: 0
  },
  
  // Trading statistics
  totalOrders: {
    type: Number,
    default: 0
  },
  
  totalTrades: {
    type: Number,
    default: 0
  },
  
  winRate: {
    type: Number,
    default: 0,
    min: 0,
    max: 1
  },
  
  // Authentication and security
  lastLogin: {
    type: Date,
    default: null
  },
  
  loginAttempts: {
    type: Number,
    default: 0
  },
  
  lockUntil: {
    type: Date
  },
  
  resetPasswordToken: String,
  resetPasswordExpire: Date,
  
  // Preferences
  preferences: {
    notifications: {
      email: { type: Boolean, default: true },
      push: { type: Boolean, default: true },
      trades: { type: Boolean, default: true },
      events: { type: Boolean, default: true }
    },
    theme: {
      type: String,
      enum: ['light', 'dark'],
      default: 'light'
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes for performance
userSchema.index({ email: 1 });
userSchema.index({ googleId: 1 });
userSchema.index({ createdAt: -1 });
userSchema.index({ isActive: 1 });

// Virtual for full name
userSchema.virtual('fullName').get(function() {
  return `${this.firstName} ${this.lastName}`;
});

// Virtual for account lock status
userSchema.virtual('isLocked').get(function() {
  return !!(this.lockUntil && this.lockUntil > Date.now());
});

// Pre-save middleware to hash password
userSchema.pre('save', async function(next) {
  // Only hash password if it was modified (or is new)
  if (!this.isModified('password')) return next();
  
  // Hash password with cost of 12
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Method to check password
userSchema.methods.comparePassword = async function(candidatePassword) {
  if (!this.password) return false;
  return await bcrypt.compare(candidatePassword, this.password);
};

// Method to update wallet balance
userSchema.methods.updateWalletBalance = function(amount, transactionType) {
  this.walletBalance += amount;
  
  // Update statistics based on transaction type
  if (amount > 0 && transactionType === CONSTANTS.TRANSACTION_TYPE.TRADE_WIN) {
    this.totalProfits += amount;
  } else if (amount < 0 && transactionType === CONSTANTS.TRANSACTION_TYPE.TRADE_LOSS) {
    this.totalLosses += Math.abs(amount);
  }
  
  return this.save();
};

// Method to check if user can place order
userSchema.methods.canPlaceOrder = function(orderValue) {
  return this.walletBalance >= orderValue && this.isActive && !this.isLocked;
};

// Method to increment login attempts
userSchema.methods.incLoginAttempts = function() {
  // If previous lock has expired, restart at 1
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({
      $unset: { lockUntil: 1 },
      $set: { loginAttempts: 1 }
    });
  }
  
  const updates = { $inc: { loginAttempts: 1 } };
  
  // Lock account after 5 failed attempts for 2 hours
  if (this.loginAttempts + 1 >= 5 && !this.isLocked) {
    updates.$set = { lockUntil: Date.now() + 2 * 60 * 60 * 1000 }; // 2 hours
  }
  
  return this.updateOne(updates);
};

// Method to reset login attempts
userSchema.methods.resetLoginAttempts = function() {
  return this.updateOne({
    $unset: { loginAttempts: 1, lockUntil: 1 }
  });
};

// Static method to find by email
userSchema.statics.findByEmail = function(email) {
  return this.findOne({ email: email.toLowerCase() });
};

// Static method to find by Google ID
userSchema.statics.findByGoogleId = function(googleId) {
  return this.findOne({ googleId });
};

// Export the model
const User = mongoose.model('User', userSchema);
export default User;
