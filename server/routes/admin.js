import express from 'express';
import Trade from '../models/Trade.js';
import Event from '../models/Event.js';
import User from '../models/User.js';
import Order from '../models/Order.js';
import PlatformStats from '../models/PlatformStats.js';
import { authenticateToken } from '../middleware/auth.js';
import { sendSuccess, sendError } from '../utils/response.js';

const router = express.Router();

// Middleware to check admin access
const requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return sendError(res, 'Admin access required', 403);
  }
  next();
};

// POST /api/admin/events/:eventId/recalculate - Recalculate event aggregate data
router.post('/events/:eventId/recalculate', authenticateToken, requireAdmin, async (req, res) => {
    try {
        const { eventId } = req.params;
        const event = await Event.findById(eventId);

        if (!event) {
            return sendError(res, 'Event not found', 404);
        }

        // 1. Recalculate totalAmountCollected
        const amountResult = await Order.aggregate([
            { $match: { eventId: event._id, status: { $in: ['filled', 'partially_filled'] } } },
            { $group: { _id: null, total: { $sum: '$totalAmount' } } }
        ]);
        const totalAmountCollected = amountResult[0]?.total || 0;

        // 2. Recalculate totalYesShares and totalNoShares from executed orders
        const quantityResult = await Order.aggregate([
            { $match: { eventId: event._id, status: { $in: ['filled', 'partially_filled'] } } },
            { $group: { _id: '$shareType', totalQuantity: { $sum: '$filledQuantity' } } }
        ]);

        let totalYesShares = 0;
        let totalNoShares = 0;
        quantityResult.forEach(group => {
            if (group._id === 'yes') totalYesShares = group.totalQuantity;
            if (group._id === 'no') totalNoShares = group.totalQuantity;
        });

        // 3. Recalculate total volume from trades
        const volumeResult = await Trade.aggregate([
            { $match: { eventId: event._id } },
            { $group: { _id: null, totalVolume: { $sum: '$tradeValue' } } }
        ]);
        const totalVolume = volumeResult[0]?.totalVolume || 0;
        const totalTrades = await Trade.countDocuments({ eventId: event._id });

        // Update the event document
        event.totalAmountCollected = totalAmountCollected;
        event.totalYesShares = totalYesShares;
        event.totalNoShares = totalNoShares;
        event.totalVolume = totalVolume;
        event.totalTrades = totalTrades;

        await event.save();

        sendSuccess(res, {
            message: 'Event aggregate data recalculated successfully.',
            updatedEvent: event
        });

    } catch (error) {
        console.error('Recalculate event error:', error);
        sendError(res, 'Failed to recalculate event data', 500);
    }
});

// GET /api/admin/platform-stats - Get platform profit and statistics (admin only)
router.get('/platform-stats', authenticateToken, requireAdmin, async (req, res) => {
  try {
    // Get total platform fees from all trades
    const platformFeesFromTrades = await Trade.aggregate([
      {
        $group: {
          _id: null,
          totalPlatformFees: { $sum: '$totalPlatformFee' },
          totalTrades: { $sum: 1 },
          totalVolume: { $sum: '$tradeValue' }
        }
      }
    ]);

    // Get platform fees accumulated in events
    const platformFeesFromEvents = await Event.aggregate([
      {
        $group: {
          _id: null,
          totalEventFees: { $sum: '$platformFees' },
          totalEvents: { $sum: 1 }
        }
      }
    ]);

    // Get user statistics
    const userStats = await User.aggregate([
      {
        $group: {
          _id: null,
          totalUsers: { $sum: 1 },
          totalWalletBalance: { $sum: '$walletBalance' },
          totalDeposits: { $sum: '$totalDeposits' },
          totalWithdrawals: { $sum: '$totalWithdrawals' },
          totalUserProfits: { $sum: '$totalProfits' },
          totalUserLosses: { $sum: '$totalLosses' }
        }
      }
    ]);

    // Get order statistics
    const orderStats = await Order.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalValue: { $sum: '$totalAmount' }
        }
      }
    ]);

    // Calculate total platform profit
    const tradesFees = platformFeesFromTrades[0]?.totalPlatformFees || 0;
    const eventsFees = platformFeesFromEvents[0]?.totalEventFees || 0;
    const totalPlatformProfit = tradesFees + eventsFees;

    // Get recent high-profit trades
    const topTrades = await Trade.find({})
      .sort({ totalPlatformFee: -1 })
      .limit(10)
      .populate('eventId', 'title')
      .populate('buyUserId', 'firstName lastName')
      .populate('sellUserId', 'firstName lastName')
      .select('tradeId eventId totalPlatformFee tradeValue executedAt buyUserId sellUserId');

    // Calculate daily platform profit (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const dailyProfits = await Trade.aggregate([
      {
        $match: {
          executedAt: { $gte: thirtyDaysAgo }
        }
      },
      {
        $group: {
          _id: {
            $dateToString: { format: '%Y-%m-%d', date: '$executedAt' }
          },
          dailyFees: { $sum: '$totalPlatformFee' },
          dailyVolume: { $sum: '$tradeValue' },
          dailyTrades: { $sum: 1 }
        }
      },
      { $sort: { _id: -1 } }
    ]);

    const platformStats = {
      // Platform Profit Summary
      platformProfit: {
        totalProfit: totalPlatformProfit,
        fromTrades: tradesFees,
        fromEvents: eventsFees,
        profitMargin: platformFeesFromTrades[0]?.totalVolume > 0 
          ? ((totalPlatformProfit / platformFeesFromTrades[0].totalVolume) * 100).toFixed(2) + '%'
          : '0%'
      },

      // Trading Statistics
      trading: {
        totalTrades: platformFeesFromTrades[0]?.totalTrades || 0,
        totalVolume: platformFeesFromTrades[0]?.totalVolume || 0,
        averageTradeValue: platformFeesFromTrades[0]?.totalTrades > 0 
          ? (platformFeesFromTrades[0].totalVolume / platformFeesFromTrades[0].totalTrades).toFixed(2)
          : 0,
        averagePlatformFeePerTrade: platformFeesFromTrades[0]?.totalTrades > 0
          ? (tradesFees / platformFeesFromTrades[0].totalTrades).toFixed(2)
          : 0
      },

      // User Statistics
      users: {
        totalUsers: userStats[0]?.totalUsers || 0,
        totalWalletBalance: userStats[0]?.totalWalletBalance || 0,
        totalDeposits: userStats[0]?.totalDeposits || 0,
        totalWithdrawals: userStats[0]?.totalWithdrawals || 0,
        totalUserProfits: userStats[0]?.totalUserProfits || 0,
        totalUserLosses: userStats[0]?.totalUserLosses || 0,
        averageWalletBalance: userStats[0]?.totalUsers > 0 
          ? (userStats[0].totalWalletBalance / userStats[0].totalUsers).toFixed(2)
          : 0
      },

      // Event Statistics
      events: {
        totalEvents: platformFeesFromEvents[0]?.totalEvents || 0
      },

      // Order Statistics
      orders: {
        byStatus: orderStats,
        totalOrders: orderStats.reduce((sum, stat) => sum + stat.count, 0),
        totalOrderValue: orderStats.reduce((sum, stat) => sum + stat.totalValue, 0)
      },

      // Performance Metrics
      performance: {
        dailyProfits: dailyProfits,
        topTrades: topTrades,
        revenueToday: dailyProfits[0]?.dailyFees || 0,
        volumeToday: dailyProfits[0]?.dailyVolume || 0,
        tradesToday: dailyProfits[0]?.dailyTrades || 0
      }
    };

    sendSuccess(res, {
      message: 'Platform statistics retrieved successfully',
      stats: platformStats
    });

  } catch (error) {
    console.error('Platform stats error:', error);
    sendError(res, 'Failed to retrieve platform statistics', 500);
  }
});

// GET /api/admin/profit-summary - Get simplified profit summary (admin only)
router.get('/profit-summary', authenticateToken, requireAdmin, async (req, res) => {
  try {
    // Get total platform fees from all trades
    const result = await Trade.aggregate([
      {
        $group: {
          _id: null,
          totalPlatformProfit: { $sum: '$totalPlatformFee' },
          totalTrades: { $sum: 1 },
          totalVolume: { $sum: '$tradeValue' },
          averageFeePerTrade: { $avg: '$totalPlatformFee' }
        }
      }
    ]);

    const summary = result[0] || {
      totalPlatformProfit: 0,
      totalTrades: 0,
      totalVolume: 0,
      averageFeePerTrade: 0
    };

    // Get today's profit
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const todayProfit = await Trade.aggregate([
      {
        $match: {
          executedAt: { $gte: today }
        }
      },
      {
        $group: {
          _id: null,
          todayProfit: { $sum: '$totalPlatformFee' },
          todayTrades: { $sum: 1 },
          todayVolume: { $sum: '$tradeValue' }
        }
      }
    ]);

    const todayStats = todayProfit[0] || {
      todayProfit: 0,
      todayTrades: 0,
      todayVolume: 0
    };

    sendSuccess(res, {
      message: 'Platform profit summary retrieved successfully',
      profit: {
        totalProfit: summary.totalPlatformProfit,
        todayProfit: todayStats.todayProfit,
        totalTrades: summary.totalTrades,
        totalVolume: summary.totalVolume,
        averageFeePerTrade: summary.averageFeePerTrade,
        todayTrades: todayStats.todayTrades,
        todayVolume: todayStats.todayVolume,
        profitMargin: summary.totalVolume > 0 
          ? ((summary.totalPlatformProfit / summary.totalVolume) * 100).toFixed(2) + '%'
          : '0%'
      }
    });

  } catch (error) {
    console.error('Profit summary error:', error);
    sendError(res, 'Failed to retrieve profit summary', 500);
  }
});

export default router;
