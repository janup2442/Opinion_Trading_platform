import express from 'express';
import Order from '../models/Order.js';
import Event from '../models/Event.js';
import User from '../models/User.js';
import { authenticateToken } from '../middleware/auth.js';
import { CONSTANTS, HELPERS } from '../utils/constants.js';
import { sendSuccess, sendError } from '../utils/response.js';
import rateLimit from 'express-rate-limit';
import { simpleMatchingEngine } from '../services/simpleMatchingEngine.js';
import mongoose from 'mongoose';

const router = express.Router();

// Rate limiting for order routes (relaxed for testing)
const orderRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 1000, // 100 orders per minute (increased for testing)
  message: { error: 'Too many order requests from this IP' }
});

router.use(orderRateLimit);

// Validation middleware for order placement
const validateOrderPlacement = async (req, res, next) => {
  try {
    console.log('🔍 Order validation started');
    console.log('Request body:', req.body);

    const { eventId, shareType, price, quantity } = req.body;

    // Force orderType to 'buy' since users can only buy shares
    req.body.orderType = CONSTANTS.ORDER_TYPE.BUY;

    // Validate required fields
    if (!eventId || !shareType || !price || !quantity) {
      console.log('❌ Missing required fields:', { eventId: !!eventId, shareType: !!shareType, price: !!price, quantity: !!quantity });
      return sendError(res, 'Event ID, share type, price, and quantity are required', 400);
    }

    // Validate share type (YES or NO)
    if (!Object.values(CONSTANTS.SHARE_TYPE).includes(shareType)) {
      console.log('❌ Invalid share type:', shareType, 'Expected:', Object.values(CONSTANTS.SHARE_TYPE));
      return sendError(res, 'Invalid share type - must be "yes" or "no"', 400);
    }

    // Validate price
    console.log('Validating price:', price, 'HELPERS.isValidPrice exists:', !!HELPERS.isValidPrice);
    if (!HELPERS.isValidPrice || !HELPERS.isValidPrice(price)) {
      console.log('❌ Invalid price:', price);
      return sendError(res, 'Invalid price - must be between ₹0.5 and ₹9.5 in multiples of 0.5', 400);
    }

    // Validate quantity
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10000) {
      console.log('❌ Invalid quantity:', quantity);
      return sendError(res, 'Quantity must be a whole number between 1 and 10000', 400);
    }

    console.log('✅ Basic validation passed');

    // Check if event exists and is tradeable
    const event = await Event.findById(eventId);
    if (!event) {
      console.log('❌ Event not found:', eventId);
      return sendError(res, 'Event not found', 404);
    }

    console.log('Event found:', event.title);

    if (!event.canTrade()) {
      console.log('❌ Event cannot trade:', event.status);
      return sendError(res, 'Trading is not active for this event', 400);
    }

    // Validate order amount
    const totalAmount = price * quantity;
    if (totalAmount < CONSTANTS.PLATFORM.MIN_ORDER_AMOUNT) {
      console.log('❌ Order amount too low:', totalAmount, 'Min:', CONSTANTS.PLATFORM.MIN_ORDER_AMOUNT);
      return sendError(res, `Minimum order amount is ₹${CONSTANTS.PLATFORM.MIN_ORDER_AMOUNT}`, 400);
    }

    if (totalAmount > CONSTANTS.PLATFORM.MAX_ORDER_AMOUNT) {
      console.log('❌ Order amount too high:', totalAmount, 'Max:', CONSTANTS.PLATFORM.MAX_ORDER_AMOUNT);
      return sendError(res, `Maximum order amount is ₹${CONSTANTS.PLATFORM.MAX_ORDER_AMOUNT}`, 400);
    }

    console.log('✅ All validations passed');

    // Add event to request for later use
    req.event = event;
    next();
  } catch (error) {
    console.error('❌ Order validation error:', error);
    sendError(res, 'Order validation failed', 500);
  }
};

// GET /api/orders - Get user's orders
router.get('/', authenticateToken, async (req, res) => {
  try {
    const {
      eventId,
      status,
      shareType,
      orderType,
      page = 1,
      limit = 20,
      sortBy = 'placedAt',
      sortOrder = 'desc'
    } = req.query;

    const options = {
      eventId: eventId || null,
      status: status || null,
      limit: Math.min(100, Math.max(1, parseInt(limit))),
      page: Math.max(1, parseInt(page))
    };

    // Build query
    const query = { userId: req.user._id };

    if (eventId) query.eventId = eventId;
    if (status) query.status = status;
    if (shareType) query.shareType = shareType;
    if (orderType) query.orderType = orderType;

    // Sort options
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Execute query
    const skip = (options.page - 1) * options.limit;
    const [orders, totalCount] = await Promise.all([
      Order.find(query)
        .populate('eventId', 'title category status yesPrice noPrice')
        .sort(sort)
        .skip(skip)
        .limit(options.limit)
        .lean(),
      Order.countDocuments(query)
    ]);

    // Calculate pagination
    const totalPages = Math.ceil(totalCount / options.limit);

    sendSuccess(res, {
      orders,
      pagination: {
        currentPage: options.page,
        totalPages,
        totalOrders: totalCount,
        hasNextPage: options.page < totalPages,
        hasPrevPage: options.page > 1
      }
    });

  } catch (error) {
    console.error('Get orders error:', error);
    sendError(res, 'Failed to fetch orders', 500);
  }
});



// GET /api/orders/active - Get user's active orders
router.get('/active', authenticateToken, async (req, res) => {
  try {
    const { eventId } = req.query;

    const query = {
      userId: req.user._id,
      status: CONSTANTS.ORDER_STATUS.PENDING,
      expiresAt: { $gt: new Date() },
      remainingQuantity: { $gt: 0 }
    };

    if (eventId) query.eventId = eventId;

    const orders = await Order.find(query)
      .populate('eventId', 'title category status yesPrice noPrice')
      .sort({ placedAt: -1 })
      .lean();

    sendSuccess(res, { orders });

  } catch (error) {
    console.error('Get active orders error:', error);
    sendError(res, 'Failed to fetch active orders', 500);
  }
});

// GET /api/orders/:orderId - Get specific order details
router.get('/:orderId', authenticateToken, async (req, res) => {
  try {
    const { orderId } = req.params;

    const order = await Order.findOne({
      orderId,
      userId: req.user._id
    }).populate('eventId', 'title description category status yesPrice noPrice');

    if (!order) {
      return sendError(res, 'Order not found', 404);
    }

    sendSuccess(res, { order });

  } catch (error) {
    console.error('Get order details error:', error);
    sendError(res, 'Failed to fetch order details', 500);
  }
});

// POST /api/orders - Place a new BUY order (users can only buy YES/NO shares)
router.post('/', authenticateToken, validateOrderPlacement, async (req, res) => {
  console.log('🚀 ORDER ROUTE REACHED - Request received');
  console.log('🔐 Authentication passed');
  console.log('✅ Validation passed');

  try {
    console.log('🔍 Order placement debugging:');
    console.log('req.user:', req.user ? 'exists' : 'missing');
    console.log('req.user._id:', req.user?._id);
    console.log('req.userId:', req.userId);

    const { eventId, shareType, price, quantity } = req.body;
    const orderType = CONSTANTS.ORDER_TYPE.BUY; // Always BUY - users can only buy shares
    const userId = req.user._id; // Use req.user._id instead of req.user.userId
    const event = req.event;

    console.log('Extracted userId:', userId);

    // Check user's wallet balance (always required since users only buy)
    const user = await User.findById(userId);
    console.log('User found:', user ? `${user.firstName} ${user.lastName}` : 'NOT FOUND');

    if (!user) {
      return sendError(res, 'User not found', 404);
    }

    const totalAmount = price * quantity;

    if (user.walletBalance < totalAmount) {
      return sendError(res, 'Insufficient wallet balance', 400);
    }

    // Generate unique order ID
    const orderId = Order.generateOrderId();

    // Set expiry time (24 hours from now)
    const expiresAt = new Date(Date.now() + CONSTANTS.PLATFORM.ORDER_EXPIRY_HOURS * 60 * 60 * 1000);

    // Create order
    const orderData = {
      orderId,
      userId,
      eventId,
      orderType,
      shareType,
      price,
      quantity,
      totalAmount,
      remainingQuantity: quantity,
      lockedAmount: orderType === CONSTANTS.ORDER_TYPE.BUY ? totalAmount : quantity,
      netAmount: totalAmount,
      expiresAt,
      source: 'web'
    };

    const newOrder = new Order(orderData);
    await newOrder.save();

    // --- Start of Non-Transactional Update Section (for development) ---
    // NOTE: Transactions were removed because they require a MongoDB replica set.
    // This is fine for development, but for production, a replica set should be used.
    try {
        // Lock user funds for buy orders
        await User.findByIdAndUpdate(userId, 
            { $inc: { walletBalance: -totalAmount } }
        );

        // Update the new aggregate fields on the Event model
        const update = {
            $inc: {
                totalAmountCollected: totalAmount,
                ...(shareType === CONSTANTS.SHARE_TYPE.YES ? { totalYesShares: quantity } : { totalNoShares: quantity })
            }
        };
        await Event.findByIdAndUpdate(eventId, update);

        console.log('✅ User wallet debited and Event stats updated (non-transactional).');

    } catch (error) {
        // If this fails, we have a data inconsistency.
        // In production with transactions, this would be rolled back.
        console.error('❌ CRITICAL: Failed to update wallet and/or event stats. Data may be inconsistent.', error);
        // We'll re-throw the error to stop the process.
        throw new Error('Failed to update wallet and event statistics.');
    }
    // --- End of Non-Transactional Update Section ---

    // Populate the order for response
    await newOrder.populate({
        path: 'eventId',
        select: 'title category status yesPrice noPrice totalAmountCollected totalYesShares totalNoShares'
    });

    // Try to match the order immediately
    try {
      console.log('🔥 CALLING MATCHING ENGINE for order:', newOrder.orderId);
      const matchResult = await simpleMatchingEngine.processOrder(newOrder);
      console.log('🔥 MATCHING RESULT:', matchResult);
    } catch (matchError) {
      console.error('❌ Simple matching engine error:', matchError);
      // Order is still placed, matching will be retried later
    }

    sendSuccess(res, {
      message: CONSTANTS.MESSAGES.SUCCESS.ORDER_PLACED,
      order: newOrder
    }, 201);

  } catch (error) {
    console.error('Place order error:', error);
    sendError(res, 'Failed to place order', 500);
  }
});

// PATCH /api/orders/:orderId/cancel - Cancel an order
router.patch('/:orderId/cancel', authenticateToken, async (req, res) => {
  try {
    const { orderId } = req.params;
    const { reason = 'user_cancelled' } = req.body;

    const order = await Order.findOne({
      orderId,
      userId: req.user._id
    }).populate('eventId', 'title');

    if (!order) {
      return sendError(res, 'Order not found', 404);
    }

    if (!order.canBeCancelled()) {
      return sendError(res, 'Order cannot be cancelled', 400);
    }

    // Cancel the order
    await order.cancel(reason, req.user._id);

    // Release locked funds for buy orders
    if (order.orderType === CONSTANTS.ORDER_TYPE.BUY && order.remainingQuantity > 0) {
      const lockedAmount = order.remainingQuantity * order.price;

      const user = await User.findById(order.userId);
      user.wallet.balance += lockedAmount;
      user.wallet.lockedBalance -= lockedAmount;

      // Add transaction record
      user.wallet.transactions.push({
        type: CONSTANTS.TRANSACTION_TYPE.REFUND,
        amount: lockedAmount,
        description: `Order cancelled for ${order.shareType.toUpperCase()} shares in "${order.eventId.title}"`,
        relatedOrderId: order._id
      });

      await user.save();
    }

    sendSuccess(res, {
      message: CONSTANTS.MESSAGES.SUCCESS.ORDER_CANCELLED,
      order
    });

  } catch (error) {
    console.error('Cancel order error:', error);
    sendError(res, 'Failed to cancel order', 500);
  }
});

// GET /api/orders/book/:eventId - Get order book for an event
router.get('/book/:eventId', async (req, res) => {
  try {
    const { eventId } = req.params;

    // Validate event exists
    const event = await Event.findById(eventId);
    if (!event) {
      return sendError(res, 'Event not found', 404);
    }

    // Get order book data
    const orderBook = await Order.getOrderBook(eventId);

    // Format order book for easier consumption
    const formattedBook = {
      yes: {
        buy: [],
        sell: []
      },
      no: {
        buy: [],
        sell: []
      }
    };

    orderBook.forEach(group => {
      const { shareType, orderType } = group._id;
      formattedBook[shareType][orderType].push({
        price: group._id.price,
        quantity: group.totalQuantity,
        orderCount: group.orderCount
      });
    });

    sendSuccess(res, {
      eventId,
      orderBook: formattedBook,
      timestamp: new Date()
    });

  } catch (error) {
    console.error('Get order book error:', error);
    sendError(res, 'Failed to fetch order book', 500);
  }
});

// GET /api/orders/stats/:eventId - Get order statistics for an event
router.get('/stats/:eventId', async (req, res) => {
  try {
    const { eventId } = req.params;

    // Validate event exists
    const event = await Event.findById(eventId);
    if (!event) {
      return sendError(res, 'Event not found', 404);
    }

    // Get order statistics
    const pipeline = [
      { $match: { eventId: new mongoose.Types.ObjectId(eventId) } },
      {
        $group: {
          _id: {
            shareType: '$shareType',
            status: '$status'
          },
          count: { $sum: 1 },
          totalQuantity: { $sum: '$quantity' },
          totalValue: { $sum: '$totalAmount' },
          avgPrice: { $avg: '$price' }
        }
      },
      {
        $group: {
          _id: '$_id.shareType',
          statusStats: {
            $push: {
              status: '$_id.status',
              count: '$count',
              totalQuantity: '$totalQuantity',
              totalValue: '$totalValue',
              avgPrice: '$avgPrice'
            }
          }
        }
      }
    ];

    const stats = await Order.aggregate(pipeline);

    sendSuccess(res, {
      eventId,
      orderStats: stats,
      timestamp: new Date()
    });

  } catch (error) {
    console.error('Get order stats error:', error);
    sendError(res, 'Failed to fetch order statistics', 500);
  }
});


router.get('/allorders/:eventId', async (req, res) => {
  try {
    const { eventId } = req.params;

    // Validate event exists
    const event = await Event.findById(eventId);
    if (!event) {
      return sendError(res, 'Event not found', 404);
    }

    const allOrders = await Order.find({ eventId: event._id }).populate('userId','firstName lastName').select('filledAt , shareType ,orderType , price');

    sendSuccess(res, {
      orders: allOrders,
      timestamp: new Date()
    });
  } catch (error) {
    console.error('Get order stats error:', error);
    sendError(res, 'Failed to fetch order statistics', 500);
  }

});

export default router;
