import express from 'express';
import Trade from '../models/Trade.js';
import Portfolio from '../models/Portfolio.js';
import Event from '../models/Event.js';
import { authenticateToken } from '../middleware/auth.js';
import { CONSTANTS } from '../utils/constants.js';
import { sendSuccess, sendError } from '../utils/response.js';
import mongoose from 'mongoose';

const router = express.Router();

// GET /api/trades - Get user's trades
router.get('/', authenticateToken, async (req, res) => {
  try {
    const {
      eventId,
      shareType,
      page = 1,
      limit = 20,
      sortBy = 'executedAt',
      sortOrder = 'desc'
    } = req.query;

    const options = {
      eventId: eventId || null,
      shareType: shareType || null,
      limit: Math.min(100, Math.max(1, parseInt(limit))),
      page: Math.max(1, parseInt(page))
    };

    const trades = await Trade.getUserTrades(req.user.userId, options);

    sendSuccess(res, {
      trades,
      pagination: {
        currentPage: options.page,
        limit: options.limit
      }
    });

  } catch (error) {
    console.error('Get trades error:', error);
    sendError(res, 'Failed to fetch trades', 500);
  }
});

// GET /api/trades/event/:eventId - Get trade history for an event
router.get('/event/:eventId', async (req, res) => {
  try {
    const { eventId } = req.params;
    const {
      shareType,
      page = 1,
      limit = 50,
      sortBy = 'executedAt',
      sortOrder = 'desc'
    } = req.query;

    // Validate event exists
    const event = await Event.findById(eventId);
    if (!event || !event.isVisible) {
      return sendError(res, 'Event not found', 404);
    }

    const options = {
      shareType: shareType || null,
      limit: Math.min(100, Math.max(1, parseInt(limit))),
      page: Math.max(1, parseInt(page)),
      sortBy,
      sortOrder: sortOrder === 'desc' ? -1 : 1
    };

    const trades = await Trade.getTradeHistory(eventId, options);
    const totalTrades = await Trade.countDocuments({
      eventId,
      ...(shareType && { shareType })
    });

    const totalPages = Math.ceil(totalTrades / options.limit);

    sendSuccess(res, {
      eventId,
      trades,
      pagination: {
        currentPage: options.page,
        totalPages,
        totalTrades,
        hasNextPage: options.page < totalPages,
        hasPrevPage: options.page > 1
      }
    });

  } catch (error) {
    console.error('Get event trades error:', error);
    if (error.kind === 'ObjectId') {
      return sendError(res, 'Event not found', 404);
    }
    sendError(res, 'Failed to fetch event trades', 500);
  }
});

// GET /api/trades/stats/:eventId - Get trading statistics for an event
router.get('/stats/:eventId', async (req, res) => {
  try {
    const { eventId } = req.params;
    const { shareType } = req.query;

    // Validate event exists
    const event = await Event.findById(eventId);
    if (!event) {
      return sendError(res, 'Event not found', 404);
    }

    const stats = await Trade.getMarketStats(eventId, shareType || null);

    sendSuccess(res, {
      eventId,
      marketStats: stats,
      timestamp: new Date()
    });

  } catch (error) {
    console.error('Get trade stats error:', error);
    if (error.kind === 'ObjectId') {
      return sendError(res, 'Event not found', 404);
    }
    sendError(res, 'Failed to fetch trading statistics', 500);
  }
});

// GET /api/trades/price-history/:eventId - Get price history for an event
router.get('/price-history/:eventId', async (req, res) => {
  try {
    const { eventId } = req.params;
    const { 
      shareType = 'yes',
      timeframe = '1h'
    } = req.query;

    // Validate event exists
    const event = await Event.findById(eventId);
    if (!event) {
      return sendError(res, 'Event not found', 404);
    }

    // Validate share type
    if (!Object.values(CONSTANTS.SHARE_TYPE).includes(shareType)) {
      return sendError(res, 'Invalid share type', 400);
    }

    // Validate timeframe
    const validTimeframes = ['1m', '5m', '15m', '1h', '4h', '1d'];
    if (!validTimeframes.includes(timeframe)) {
      return sendError(res, 'Invalid timeframe', 400);
    }

    const priceHistory = await Trade.getPriceHistory(eventId, shareType, timeframe);

    sendSuccess(res, {
      eventId,
      shareType,
      timeframe,
      priceHistory,
      timestamp: new Date()
    });

  } catch (error) {
    console.error('Get price history error:', error);
    if (error.kind === 'ObjectId') {
      return sendError(res, 'Event not found', 404);
    }
    sendError(res, 'Failed to fetch price history', 500);
  }
});

// GET /api/trades/portfolio - Get user's portfolio summary
router.get('/portfolio', authenticateToken, async (req, res) => {
  try {
    const {
      isActive,
      isSettled,
      page = 1,
      limit = 20
    } = req.query;

    const options = {
      isActive: isActive !== undefined ? isActive === 'true' : null,
      isSettled: isSettled !== undefined ? isSettled === 'true' : null,
      limit: Math.min(100, Math.max(1, parseInt(limit))),
      page: Math.max(1, parseInt(page))
    };

    const [portfolios, summary] = await Promise.all([
      Portfolio.getUserPortfolios(req.user.userId, options),
      Portfolio.getPortfolioSummary(req.user.userId)
    ]);

    sendSuccess(res, {
      portfolios,
      summary: summary[0] || {
        totalPortfolios: 0,
        activePortfolios: 0,
        settledPortfolios: 0,
        totalInvested: 0,
        totalRealizedPnL: 0,
        totalUnrealizedPnL: 0,
        netPnL: 0,
        winRate: 0
      },
      pagination: {
        currentPage: options.page,
        limit: options.limit
      }
    });

  } catch (error) {
    console.error('Get portfolio error:', error);
    sendError(res, 'Failed to fetch portfolio', 500);
  }
});

// GET /api/trades/portfolio/:eventId - Get user's portfolio for specific event
router.get('/portfolio/:eventId', authenticateToken, async (req, res) => {
  try {
    const { eventId } = req.params;

    // Validate event exists
    const event = await Event.findById(eventId);
    if (!event) {
      return sendError(res, 'Event not found', 404);
    }

    const portfolio = await Portfolio.findOne({
      userId: req.user.userId,
      eventId
    }).populate('eventId', 'title category status yesPrice noPrice');

    if (!portfolio) {
      return sendSuccess(res, {
        portfolio: null,
        message: 'No portfolio found for this event'
      });
    }

    // Calculate current value if event is active
    if (event.status === CONSTANTS.EVENT_STATUS.ACTIVE) {
      await portfolio.updateUnrealizedPnL(event.yesPrice, event.noPrice);
    }

    sendSuccess(res, { portfolio });

  } catch (error) {
    console.error('Get event portfolio error:', error);
    if (error.kind === 'ObjectId') {
      return sendError(res, 'Event not found', 404);
    }
    sendError(res, 'Failed to fetch event portfolio', 500);
  }
});

// GET /api/trades/leaderboard - Get trading leaderboard
router.get('/leaderboard', async (req, res) => {
  try {
    const {
      eventId,
      sortBy = 'netPnL',
      page = 1,
      limit = 20
    } = req.query;

    const options = {
      sortBy,
      limit: Math.min(50, Math.max(1, parseInt(limit))),
      page: Math.max(1, parseInt(page))
    };

    const leaderboard = await Portfolio.getLeaderboard(eventId || null, options);

    sendSuccess(res, {
      leaderboard,
      pagination: {
        currentPage: options.page,
        limit: options.limit
      },
      timestamp: new Date()
    });

  } catch (error) {
    console.error('Get leaderboard error:', error);
    sendError(res, 'Failed to fetch leaderboard', 500);
  }
});

// GET /api/trades/:tradeId - Get specific trade details
router.get('/:tradeId', authenticateToken, async (req, res) => {
  try {
    const { tradeId } = req.params;

    const trade = await Trade.findOne({
      tradeId,
      $or: [
        { buyUserId: req.user.userId },
        { sellUserId: req.user.userId }
      ]
    }).populate([
      {
        path: 'eventId',
        select: 'title description category status'
      },
      {
        path: 'buyUserId',
        select: 'firstName lastName'
      },
      {
        path: 'sellUserId',
        select: 'firstName lastName'
      }
    ]);

    if (!trade) {
      return sendError(res, 'Trade not found', 404);
    }

    sendSuccess(res, { trade });

  } catch (error) {
    console.error('Get trade details error:', error);
    sendError(res, 'Failed to fetch trade details', 500);
  }
});

// GET /api/trades/event/:eventId/participants - Get event participants
router.get('/event/:eventId/participants', async (req, res) => {
  try {
    const { eventId } = req.params;
    const {
      page = 1,
      limit = 20
    } = req.query;

    // Validate event exists
    const event = await Event.findById(eventId);
    if (!event || !event.isVisible) {
      return sendError(res, 'Event not found', 404);
    }

    const options = {
      limit: Math.min(50, Math.max(1, parseInt(limit))),
      page: Math.max(1, parseInt(page))
    };

    const participants = await Portfolio.getEventPortfolios(eventId, options);
    const totalParticipants = await Portfolio.countDocuments({
      eventId,
      isActive: true,
      $or: [
        { yesShares: { $gt: 0 } },
        { noShares: { $gt: 0 } }
      ]
    });

    const totalPages = Math.ceil(totalParticipants / options.limit);

    sendSuccess(res, {
      eventId,
      participants,
      pagination: {
        currentPage: options.page,
        totalPages,
        totalParticipants,
        hasNextPage: options.page < totalPages,
        hasPrevPage: options.page > 1
      }
    });

  } catch (error) {
    console.error('Get event participants error:', error);
    if (error.kind === 'ObjectId') {
      return sendError(res, 'Event not found', 404);
    }
    sendError(res, 'Failed to fetch event participants', 500);
  }
});

export default router;
