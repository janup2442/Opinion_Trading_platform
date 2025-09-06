import Order from '../models/Order.js';
import Trade from '../models/Trade.js';
import Portfolio from '../models/Portfolio.js';
import Event from '../models/Event.js';
import User from '../models/User.js';
import { CONSTANTS } from '../utils/constants.js';
import mongoose from 'mongoose';

class MatchingEngine {
  constructor(io = null) {
    this.isProcessing = new Map(); // Track events being processed to prevent race conditions
    this.io = io; // Socket.io instance for real-time updates
  }

  /**
   * Process a new order and attempt to match it
   * @param {Order} order - The order to process
   * @returns {Promise<Object>} - Match results
   */
  async processOrder(order) {
    const lockKey = `${order.eventId}_${order.shareType}`;
    
    // Prevent concurrent processing of the same event/share type
    if (this.isProcessing.get(lockKey)) {
      console.log(`Matching already in progress for ${lockKey}, queuing order ${order.orderId}`);
      return { matched: false, reason: 'matching_in_progress' };
    }

    this.isProcessing.set(lockKey, true);

    try {
      const result = await this._executeMatching(order);
      return result;
    } catch (error) {
      console.error('Matching engine error:', error);
      throw error;
    } finally {
      this.isProcessing.set(lockKey, false);
    }
  }

  /**
   * Execute the actual matching logic
   * @private
   */
  async _executeMatching(order) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Find matching orders
      const matchingOrders = await Order.getMatchingOrders(
        order.eventId,
        order.shareType,
        order.orderType,
        order.price,
        order.userId
      ).session(session);

      let totalMatched = 0;
      const trades = [];
      let remainingQuantity = order.remainingQuantity;

      // Process each matching order
      for (const matchOrder of matchingOrders) {
        if (remainingQuantity <= 0) break;

        const matchQuantity = Math.min(remainingQuantity, matchOrder.remainingQuantity);
        
        if (matchQuantity <= 0) continue;

        // Determine execution price (usually the maker's price)
        const executionPrice = matchOrder.price;

        // Create trade
        const trade = await this._createTrade(
          order,
          matchOrder,
          matchQuantity,
          executionPrice,
          session
        );

        trades.push(trade);

        // Update both orders
        await this._updateOrder(order, matchQuantity, executionPrice, trade, session);
        await this._updateOrder(matchOrder, matchQuantity, executionPrice, trade, session);

        // Update user portfolios
        await this._updatePortfolios(order, matchOrder, matchQuantity, executionPrice, session);

        // Update user wallets
        await this._updateWallets(order, matchOrder, matchQuantity, executionPrice, session);

        remainingQuantity -= matchQuantity;
        totalMatched += matchQuantity;
      }

      // Update event statistics
      if (totalMatched > 0) {
        await this._updateEventStats(order.eventId, totalMatched, session);
        
        // Emit real-time updates if socket.io is available
        if (this.io) {
          // Get updated event data for real-time broadcast
          const updatedEvent = await Event.findById(order.eventId).session(session);
          
          // Emit to all users in this event's room
          this.io.to(`event_${order.eventId}`).emit('price_update', {
            eventId: order.eventId,
            yesPrice: updatedEvent.yesPrice,
            noPrice: updatedEvent.noPrice,
            timestamp: new Date()
          });
          
          // Emit order matched event
          this.io.to(`event_${order.eventId}`).emit('order_matched', {
            eventId: order.eventId,
            matchedQuantity: totalMatched,
            trades: trades.map(t => ({
              tradeId: t.tradeId,
              price: t.price,
              quantity: t.quantity,
              shareType: order.shareType
            })),
            timestamp: new Date()
          });
        }
      }

      await session.commitTransaction();

      return {
        matched: totalMatched > 0,
        matchedQuantity: totalMatched,
        remainingQuantity,
        trades: trades.map(t => t.tradeId),
        totalTrades: trades.length
      };

    } catch (error) {
      await session.abortTransaction();
      throw error;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Create a new trade record
   * @private
   */
  async _createTrade(buyOrder, sellOrder, quantity, price, session) {
    // Determine which order is buy and which is sell
    const isBuyOrder = buyOrder.orderType === CONSTANTS.ORDER_TYPE.BUY;
    
    const actualBuyOrder = isBuyOrder ? buyOrder : sellOrder;
    const actualSellOrder = isBuyOrder ? sellOrder : buyOrder;

    const tradeData = {
      tradeId: Trade.generateTradeId(),
      eventId: buyOrder.eventId,
      buyOrderId: actualBuyOrder._id,
      sellOrderId: actualSellOrder._id,
      buyUserId: actualBuyOrder.userId,
      sellUserId: actualSellOrder.userId,
      shareType: buyOrder.shareType,
      executedPrice: price,
      executedQuantity: quantity,
      tradeValue: price * quantity,
      sequenceNumber: await Trade.getNextSequenceNumber(),
      marketPriceAtExecution: {
        yesPrice: 0, // Will be updated from event
        noPrice: 0
      },
      source: 'limit_order'
    };

    const trade = new Trade(tradeData);
    await trade.save({ session });

    return trade;
  }

  /**
   * Update order after trade execution
   * @private
   */
  async _updateOrder(order, executedQuantity, executedPrice, trade, session) {
    const execution = {
      tradeId: trade._id,
      executedQuantity,
      executedPrice,
      executedAt: new Date(),
      counterPartyOrderId: order.orderType === CONSTANTS.ORDER_TYPE.BUY ? 
        trade.sellOrderId : trade.buyOrderId
    };

    order.executions.push(execution);
    order.filledQuantity += executedQuantity;
    order.remainingQuantity = order.quantity - order.filledQuantity;

    // Update average fill price
    const totalExecutedValue = order.executions.reduce((sum, exec) => {
      return sum + (exec.executedQuantity * exec.executedPrice);
    }, 0);
    order.averageFillPrice = totalExecutedValue / order.filledQuantity;

    // Update status
    if (order.remainingQuantity === 0) {
      order.status = CONSTANTS.ORDER_STATUS.FILLED;
      order.filledAt = new Date();
    } else {
      order.status = CONSTANTS.ORDER_STATUS.PARTIALLY_FILLED;
    }

    await order.save({ session });
  }

  /**
   * Update user portfolios after trade
   * @private
   */
  async _updatePortfolios(buyOrder, sellOrder, quantity, price, session) {
    // Update buyer's portfolio
    const buyerPortfolio = await Portfolio.findOrCreatePortfolio(
      buyOrder.userId,
      buyOrder.eventId
    );
    await buyerPortfolio.addTrade(buyOrder.shareType, quantity, price, false);

    // Update seller's portfolio
    const sellerPortfolio = await Portfolio.findOrCreatePortfolio(
      sellOrder.userId,
      sellOrder.eventId
    );
    await sellerPortfolio.addTrade(sellOrder.shareType, quantity, price, true);
  }

  /**
   * Update user wallets after trade
   * @private
   */
  async _updateWallets(buyOrder, sellOrder, quantity, price, session) {
    const tradeValue = quantity * price;

    // Update buyer's wallet (already locked, just move to locked)
    const buyer = await User.findById(buyOrder.userId).session(session);
    if (buyOrder.orderType === CONSTANTS.ORDER_TYPE.BUY) {
      // Funds were already locked when order was placed
      buyer.wallet.lockedBalance -= tradeValue;
      // Funds are now used to buy shares (no change in total balance)
    }

    // Add transaction for buyer
    buyer.wallet.transactions.push({
      type: CONSTANTS.TRANSACTION_TYPE.BUY_SHARES,
      amount: tradeValue,
      description: `Bought ${quantity} ${buyOrder.shareType.toUpperCase()} shares at ₹${price} each`,
      relatedTradeId: null // Will be set after trade is created
    });

    await buyer.save({ session });

    // Update seller's wallet
    const seller = await User.findById(sellOrder.userId).session(session);
    if (sellOrder.orderType === CONSTANTS.ORDER_TYPE.SELL) {
      // Seller receives the trade value
      seller.wallet.balance += tradeValue;
    }

    // Add transaction for seller
    seller.wallet.transactions.push({
      type: CONSTANTS.TRANSACTION_TYPE.SELL_SHARES,
      amount: tradeValue,
      description: `Sold ${quantity} ${sellOrder.shareType.toUpperCase()} shares at ₹${price} each`,
      relatedTradeId: null // Will be set after trade is created
    });

    await seller.save({ session });
  }

  /**
   * Update event statistics after trades
   * @private
   */
  async _updateEventStats(eventId, matchedQuantity, session) {
    const event = await Event.findById(eventId).session(session);
    
    event.totalTrades += 1;
    event.totalVolume += matchedQuantity;
    
    await event.save({ session });
  }

  /**
   * Process expired orders
   */
  async processExpiredOrders() {
    try {
      const expiredOrders = await Order.findExpiredOrders();
      
      for (const order of expiredOrders) {
        await this._expireOrder(order);
      }

      return {
        processed: expiredOrders.length,
        timestamp: new Date()
      };
    } catch (error) {
      console.error('Process expired orders error:', error);
      throw error;
    }
  }

  /**
   * Expire a single order
   * @private
   */
  async _expireOrder(order) {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Expire the order
      await order.expire();

      // Release locked funds for buy orders
      if (order.orderType === CONSTANTS.ORDER_TYPE.BUY && order.remainingQuantity > 0) {
        const lockedAmount = order.remainingQuantity * order.price;
        
        const user = await User.findById(order.userId).session(session);
        user.wallet.balance += lockedAmount;
        user.wallet.lockedBalance -= lockedAmount;
        
        // Add transaction record
        user.wallet.transactions.push({
          type: CONSTANTS.TRANSACTION_TYPE.REFUND,
          amount: lockedAmount,
          description: `Order expired - refund for ${order.shareType.toUpperCase()} shares`,
          relatedOrderId: order._id
        });
        
        await user.save({ session });
      }

      await session.commitTransaction();
    } catch (error) {
      await session.abortTransaction();
      throw error;
    } finally {
      await session.endSession();
    }
  }

  /**
   * Get matching statistics for an event
   */
  async getMatchingStats(eventId) {
    try {
      const [activeOrders, recentTrades] = await Promise.all([
        Order.countDocuments({
          eventId,
          status: CONSTANTS.ORDER_STATUS.PENDING,
          expiresAt: { $gt: new Date() }
        }),
        Trade.countDocuments({
          eventId,
          executedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } // Last 24 hours
        })
      ]);

      return {
        eventId,
        activeOrders,
        recentTrades,
        timestamp: new Date()
      };
    } catch (error) {
      console.error('Get matching stats error:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const matchingEngine = new MatchingEngine();
export default matchingEngine;
