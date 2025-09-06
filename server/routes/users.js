import express from 'express';
import User from '../models/User.js';
import { responseUtils } from '../utils/helpers.js';
import { authenticateToken, requireAdmin } from '../middleware/auth.js';
import { CONSTANTS } from '../utils/constants.js';

const router = express.Router();

// @route   GET /api/users/wallet
// @desc    Get user wallet information
// @access  Private
router.get('/wallet', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('walletBalance totalDeposits totalWithdrawals totalProfits totalLosses');
    
    if (!user) {
      return responseUtils.notFound(res, 'User not found');
    }

    return responseUtils.success(res, 'Wallet information retrieved', {
      wallet: {
        balance: user.walletBalance,
        totalDeposits: user.totalDeposits,
        totalWithdrawals: user.totalWithdrawals,
        totalProfits: user.totalProfits,
        totalLosses: user.totalLosses,
        netProfitLoss: user.totalProfits - user.totalLosses
      }
    });

  } catch (error) {
    console.error('Get wallet error:', error);
    return responseUtils.error(res, 'Failed to retrieve wallet information');
  }
});

// @route   GET /api/users/trading-stats
// @desc    Get user trading statistics
// @access  Private
router.get('/trading-stats', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('totalOrders totalTrades winRate totalProfits totalLosses');
    
    if (!user) {
      return responseUtils.notFound(res, 'User not found');
    }

    return responseUtils.success(res, 'Trading statistics retrieved', {
      stats: {
        totalOrders: user.totalOrders,
        totalTrades: user.totalTrades,
        winRate: user.winRate,
        totalProfits: user.totalProfits,
        totalLosses: user.totalLosses,
        netProfitLoss: user.totalProfits - user.totalLosses,
        profitLossRatio: user.totalLosses > 0 ? (user.totalProfits / user.totalLosses).toFixed(2) : 'N/A'
      }
    });

  } catch (error) {
    console.error('Get trading stats error:', error);
    return responseUtils.error(res, 'Failed to retrieve trading statistics');
  }
});

// @route   GET /api/users/dashboard
// @desc    Get user dashboard data
// @access  Private
router.get('/dashboard', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password -resetPasswordToken -resetPasswordExpire');
    
    if (!user) {
      return responseUtils.notFound(res, 'User not found');
    }

    const dashboardData = {
      user: {
        fullName: user.fullName,
        email: user.email,
        profilePicture: user.profilePicture,
        memberSince: user.createdAt,
        lastLogin: user.lastLogin
      },
      wallet: {
        balance: user.walletBalance,
        totalProfits: user.totalProfits,
        totalLosses: user.totalLosses,
        netProfitLoss: user.totalProfits - user.totalLosses
      },
      tradingStats: {
        totalOrders: user.totalOrders,
        totalTrades: user.totalTrades,
        winRate: user.winRate
      }
    };

    return responseUtils.success(res, 'Dashboard data retrieved', dashboardData);

  } catch (error) {
    console.error('Get dashboard error:', error);
    return responseUtils.error(res, 'Failed to retrieve dashboard data');
  }
});

export default router;
