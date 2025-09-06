import Order from '../models/Order.js';
import Trade from '../models/Trade.js';
import Event from '../models/Event.js';
import User from '../models/User.js';
import { CONSTANTS } from '../utils/constants.js';
import mongoose from 'mongoose';

class SimpleMatchingEngine {
  constructor(io = null) {
    this.isProcessing = new Map();
    this.io = io; // Socket.io instance for real-time updates
  }

  /**
   * Process a BUY order and attempt to match it with opposite BUY orders
   * In prediction markets: YES buyers match with NO buyers at complementary prices
   * @param {Order} order - The BUY order to process
   */
  async processOrder(order) {
    const lockKey = `${order.eventId}`;
    
    if (this.isProcessing.get(lockKey)) {
      console.log(`Matching already in progress for event ${order.eventId}`);
      return { matched: false, reason: 'matching_in_progress' };
    }

    this.isProcessing.set(lockKey, true);

    try {
      const result = await this._executeMatching(order);
      return result;
    } catch (error) {
      console.error('Simple matching engine error:', error);
      throw error;
    } finally {
      this.isProcessing.set(lockKey, false);
    }
  }

  /**
   * Execute the matching logic for BUY-only orders
   * Logic: YES at price X matches with NO at price (10-X)
   */
  async _executeMatching(order) {
    try {
      console.log(`🔍 Processing order ${order.orderId} (${order.shareType} @ ₹${order.price})`);
      
      // Calculate complementary price
      const complementaryPrice = 10 - order.price;
      const oppositeShareType = order.shareType === CONSTANTS.SHARE_TYPE.YES 
        ? CONSTANTS.SHARE_TYPE.NO 
        : CONSTANTS.SHARE_TYPE.YES;

      // Find matching orders (opposite share type at complementary price)
      // Include both pending and partially_filled orders that still have remaining quantity
      const matchingOrders = await Order.find({
        eventId: order.eventId,
        shareType: oppositeShareType,
        price: complementaryPrice,
        status: { $in: [CONSTANTS.ORDER_STATUS.PENDING, CONSTANTS.ORDER_STATUS.PARTIALLY_FILLED] },
        remainingQuantity: { $gt: 0 }, // Only match orders with remaining quantity
        _id: { $ne: order._id } // Don't match with self order, but allow same user
      }).sort({ createdAt: 1 }); // FIFO matching

      console.log(`🔍 Looking for matching orders:`);
      console.log(`   - Event: ${order.eventId}`);
      console.log(`   - Opposite share type: ${oppositeShareType}`);
      console.log(`   - Complementary price: ₹${complementaryPrice}`);
      console.log(`   - Status: pending OR partially_filled`);
      console.log(`   - Remaining quantity > 0`);
      console.log(`   - Found: ${matchingOrders.length} orders`);
      console.log(`   - ✅ ALLOWING SAME USER MATCHING FOR PLATFORM PROFIT`);

      if (matchingOrders.length > 0) {
        console.log(`✅ Found ${matchingOrders.length} matching orders:`);
        matchingOrders.forEach((mo, idx) => {
          const sameUser = mo.userId.toString() === order.userId.toString();
          console.log(`   ${idx + 1}. Order ${mo.orderId}: ${mo.shareType} @ ₹${mo.price}, qty: ${mo.remainingQuantity}, status: ${mo.status} ${sameUser ? '(SAME USER)' : '(DIFFERENT USER)'}`);
        });
      } else {
        console.log(`❌ No matching orders found. Checking all orders for this event:`);
        const allOrders = await Order.find({ eventId: order.eventId }).sort({ createdAt: 1 });
        console.log(`   Total orders for event: ${allOrders.length}`);
        allOrders.forEach((ao, idx) => {
          const sameUser = ao.userId.toString() === order.userId.toString();
          console.log(`   ${idx + 1}. Order ${ao.orderId}: ${ao.shareType} @ ₹${ao.price}, qty: ${ao.remainingQuantity}, status: ${ao.status} ${sameUser ? '(SAME USER)' : '(DIFFERENT USER)'}`);
        });
      }

      if (matchingOrders.length === 0) {
        // No direct match found, apply new risk management logic
        console.log('❌ No matching orders found. Applying risk management logic.');

        // The event document is now attached to the order, pre-populated with the latest stats
        const event = order.eventId; 

        // 1. Get totalAmountCollected, totalYesShares, and totalNoShares from the event document
        const totalAmountCollected = event.totalAmountCollected;
        const totalYesQuantity = event.totalYesShares;
        const totalNoQuantity = event.totalNoShares;

        // 2. Calculate MaximumLiability
        const maxLiability = Math.max(totalYesQuantity, totalNoQuantity) * 10;

        console.log(`Risk Check: Total Collected: ₹${totalAmountCollected}, Max Liability: ₹${maxLiability}`);

        // 3. Apply the formula: execute if the house can cover the worst-case payout
        if ((totalAmountCollected - maxLiability) > 0) {
            console.log('✅ Risk check passed. Executing order against the house.');
            
            // This is fine for development, but for production, a replica set should be used.
            try {
                // Execute the order by filling it completely
                order.filledQuantity = order.quantity;
                // The pre-save hook on the Order model will automatically update status and remainingQuantity
                await order.save();

                // Since this order is now "matched" by the house, its values should be reflected
                // in the event's totals for future calculations.
                // NOTE: This part is not atomic without transactions.
                const update = {
                    $inc: {
                        totalAmountCollected: order.totalAmount,
                        ...(order.shareType === CONSTANTS.SHARE_TYPE.YES ? { totalYesShares: order.quantity } : { totalNoShares: order.quantity })
                    }
                };
                await Event.findByIdAndUpdate(order.eventId._id, update);

                console.log('✅ House-executed order saved and event stats updated (non-transactional).');

                // Emit a WebSocket update to inform the user their order was executed
                if (this.io) {
                    const updatedOrderInfo = {
                        orderId: order.orderId,
                        userId: order.userId.toString(),
                        status: order.status,
                        remainingQuantity: order.remainingQuantity,
                        filledQuantity: order.filledQuantity
                    };
                    // FIX: Use ._id.toString() for populated documents to ensure the correct room ID.
                    const eventRoom = `event_${order.eventId._id.toString()}`;
                    this.io.to(eventRoom).emit('order_status_update', {
                        eventId: order.eventId._id.toString(),
                        orders: [updatedOrderInfo],
                        timestamp: new Date()
                    });
                    console.log(`📢 Emitted order_status_update to room ${eventRoom} for house-executed order ${order.orderId}`);
                }

                // Return a result indicating the order was matched/executed by the house
                return { 
                    matched: true,
                    reason: 'executed_by_house',
                    matchedQuantity: order.quantity,
                    totalTrades: 0, // No user-to-user trade occurred
                    remainingQuantity: 0,
                    orderId: order.orderId
                };

            } catch (error) {
                console.error('❌ CRITICAL: Failed to save house-executed order and/or update stats. Data may be inconsistent.', error);
                // If the house execution fails, treat it as a standard non-match.
                return { 
                    matched: false, 
                    reason: 'house_execution_failed',
                    orderId: order.orderId
                };
            }


        } else {
            console.log('❌ Risk check failed. Order remains pending.');
            // No match found, and risk check failed. Order stays in PENDING state.
            return { 
                matched: false, 
                reason: 'no_matching_orders_and_risk_too_high',
                orderId: order.orderId
            };
        }
      }

      let matchedQuantity = 0;
      let totalTrades = 0;
      let remainingQuantity = order.remainingQuantity;

      // Execute matches
      for (const matchingOrder of matchingOrders) {
        if (remainingQuantity <= 0) break;

        const tradeQuantity = Math.min(remainingQuantity, matchingOrder.remainingQuantity);
        const tradePrice = order.price; // Use buyer's price for the trade
        
        // Create trade record
        const trade = await this._createTrade(order, matchingOrder, tradeQuantity, tradePrice);
        
        // Update order quantities
        await this._updateOrderQuantities(order, matchingOrder, tradeQuantity);
        
        // Update user portfolios
        await this._updateUserPortfolios(order, matchingOrder, trade);
        
        matchedQuantity += tradeQuantity;
        remainingQuantity -= tradeQuantity;
        totalTrades++;

        console.log(`✅ Trade executed: ${tradeQuantity} shares @ ₹${tradePrice} (${order.shareType} vs ${matchingOrder.shareType})`);
      }

      // Update event prices based on last trade
      if (totalTrades > 0) {
        await this._updateEventPrices(order.eventId, order.shareType, order.price);
        
        console.log('🔥 TRADE COMPLETED - EMITTING WEBSOCKET EVENTS');
        console.log('🔥 Socket.io available:', !!this.io);
        
        // Emit real-time updates if socket.io is available
        if (this.io) {
          // Get updated event data for real-time broadcast
          const updatedEvent = await Event.findById(order.eventId);
          const eventId = typeof order.eventId === 'string' ? order.eventId : order.eventId._id?.toString() || order.eventId.toString(); // Safely extract string ID
          
          console.log('🔥 EMITTING WEBSOCKET EVENTS for event:', eventId);
          
          console.log('🔥 Updated event prices:', {
            eventId: eventId,
            yesPrice: updatedEvent.yesPrice,
            noPrice: updatedEvent.noPrice
          });
          
          // Test if anyone is in the room
          const roomSize = this.io.sockets.adapter.rooms.get(`event_${eventId}`)?.size || 0;
          console.log(`🔥 Room event_${eventId} has ${roomSize} users`);
          
          if (roomSize === 0) {
            console.log('❌ NO USERS IN ROOM - WEBSOCKET EVENTS WILL NOT BE RECEIVED');
          }
          
          // Emit to all users in this event's room
          this.io.to(`event_${eventId}`).emit('price_update', {
            eventId: eventId,
            yesPrice: updatedEvent.yesPrice,
            noPrice: updatedEvent.noPrice,
            timestamp: new Date()
          });
          
          console.log('📈 Emitted price_update to room event_' + eventId);
          
          // Emit order matched event
          this.io.to(`event_${eventId}`).emit('order_matched', {
            eventId: eventId,
            matchedQuantity,
            totalTrades,
            shareType: order.shareType,
            timestamp: new Date()
          });
          
          console.log('🎯 Emitted order_matched to room event_' + eventId);
          
          // Emit new trade event with more details
          this.io.to(`event_${eventId}`).emit('new_trade', {
            eventId: eventId,
            shareType: order.shareType,
            price: order.price,
            quantity: matchedQuantity,
            timestamp: new Date()
          });
          
          console.log('💰 Emitted new_trade to room event_' + eventId);
        } else {
          console.log('❌ No socket.io instance available for WebSocket events');
        }
      } else {
        console.log('🔥 NO TRADES EXECUTED - NO WEBSOCKET EVENTS TO EMIT');
      }

      return {
        matched: totalTrades > 0,
        matchedQuantity,
        totalTrades,
        remainingQuantity,
        orderId: order.orderId
      };

    } catch (error) {
      console.error('Execute matching error:', error);
      throw error;
    }
  }

  /**
   * Create a trade record
   * Note: Same user can trade against themselves for platform profit maximization
   */
  async _createTrade(buyOrder1, buyOrder2, quantity, price) {
    const tradeValue = price * quantity;
    
    // Determine which user gets which share type
    const yesUserId = buyOrder1.shareType === CONSTANTS.SHARE_TYPE.YES ? buyOrder1.userId : buyOrder2.userId;
    const noUserId = buyOrder1.shareType === CONSTANTS.SHARE_TYPE.NO ? buyOrder1.userId : buyOrder2.userId;
    
    // Log same-user trades for business intelligence
    if (yesUserId.toString() === noUserId.toString()) {
      console.log(`💰 SAME-USER TRADE: User invested ${tradeValue * 2} total, platform gets 10% fee from winner`);
    }
    
    const trade = new Trade({
      tradeId: `TRD_${Date.now()}_${Math.random().toString(36).substr(2, 8).toUpperCase()}`,
      buyOrderId: buyOrder1._id,
      sellOrderId: buyOrder2._id, // In our case, this is also a buy order
      buyUserId: yesUserId,
      sellUserId: noUserId,
      eventId: buyOrder1.eventId,
      shareType: buyOrder1.shareType,
      executedQuantity: quantity,
      executedPrice: price,
      tradeValue,
      buyerFee: 0, // No immediate fee - calculated at settlement
      sellerFee: 0, // No immediate fee - calculated at settlement  
      totalPlatformFee: 0, // Will be calculated when event settles
      buyerNetAmount: tradeValue,
      sellerNetAmount: tradeValue,
      executedAt: new Date(),
      sequenceNumber: await this._getNextSequenceNumber(),
      settlementStatus: 'pending'
    });

    await trade.save();
    return trade;
  }

  /**
   * Update order quantities after matching
   */
  async _updateOrderQuantities(order1, order2, tradeQuantity) {
    try {
      // Store original status for comparison
      const originalStatus1 = order1.status;
      const originalStatus2 = order2.status;
      
      // Update first order - update filledQuantity and let pre-save middleware handle remainingQuantity and status
      order1.filledQuantity += tradeQuantity;
      await order1.save();

      // Update second order
      order2.filledQuantity += tradeQuantity;
      await order2.save();
      
      // Emit WebSocket events for order status changes if socket.io is available
      if (this.io) {
        const updatedOrders = [];
        
        // Always add both orders to the update (even if status didn't change, quantities did)
        updatedOrders.push({
          orderId: order1.orderId,
          userId: order1.userId.toString(),
          status: order1.status,
          remainingQuantity: order1.remainingQuantity,
          filledQuantity: order1.filledQuantity
        });
        
        updatedOrders.push({
          orderId: order2.orderId,
          userId: order2.userId.toString(),
          status: order2.status,
          remainingQuantity: order2.remainingQuantity,
          filledQuantity: order2.filledQuantity
        });
        
        console.log(`📊 Order1 final status: ${order1.orderId} - ${order1.status} (${order1.filledQuantity}/${order1.quantity})`);
        console.log(`📊 Order2 final status: ${order2.orderId} - ${order2.status} (${order2.filledQuantity}/${order2.quantity})`);
        
        // Emit order status updates
        this.io.to(`event_${order1.eventId.toString()}`).emit('order_status_update', {
          eventId: order1.eventId.toString(),
          orders: updatedOrders,
          timestamp: new Date()
        });
        console.log(`📢 Emitted order_status_update for event ${order1.eventId} with ${updatedOrders.length} orders`);
        console.log(`📢 Updated orders:`, updatedOrders);
      } else {
        console.log('❌ No socket.io instance available for order status updates');
      }
    } catch (error) {
      console.error('Error updating order quantities:', error);
      throw error;
    }
  }

  /**
   * Update user portfolios (simplified for now)
   */
  async _updateUserPortfolios(order1, order2, trade) {
    // This would update user positions
    // For now, we'll keep it simple since the main logic is in settlement
    console.log(`Portfolio update: Users ${order1.userId} and ${order2.userId} traded ${trade.executedQuantity} shares`);
  }

  /**
   * Update event prices based on the latest trade
   */
  async _updateEventPrices(eventId, shareType, price) {
    const newYesPrice = shareType === CONSTANTS.SHARE_TYPE.YES ? price : 10 - price;
    const newNoPrice = 10 - newYesPrice;

    await Event.findByIdAndUpdate(eventId, {
      yesPrice: Math.max(0.5, Math.min(9.5, newYesPrice)),
      noPrice: Math.max(0.5, Math.min(9.5, newNoPrice)),
      $inc: { totalTrades: 1 }
    });
  }

  /**
   * Get next sequence number for trades
   */
  async _getNextSequenceNumber() {
    const lastTrade = await Trade.findOne().sort({ sequenceNumber: -1 });
    return lastTrade ? lastTrade.sequenceNumber + 1 : 1;
  }

  /**
   * Settlement function - called when event ends
   * Users get back money for untraded orders, winners get payouts
   */
  async settleEvent(eventId, result) {
    try {
      console.log(`🏁 Starting settlement for event ${eventId} with result: ${result}`);
      
      // Get all orders for this event
      const orders = await Order.find({ eventId });
      const trades = await Trade.find({ eventId });
      
      // Return money for untraded orders
      for (const order of orders) {
        if (order.remainingQuantity > 0) {
          const refundAmount = order.price * order.remainingQuantity;
          
          await User.findByIdAndUpdate(order.userId, {
            $inc: { walletBalance: refundAmount }
          });
          
          console.log(`💰 Refunded ₹${refundAmount} to user ${order.userId} for untraded shares`);
        }
      }
      
      // Settle traded shares
      for (const trade of trades) {
        const winnerUserId = result === CONSTANTS.EVENT_RESULT.YES ? trade.buyUserId : trade.sellUserId;
        const loserUserId = result === CONSTANTS.EVENT_RESULT.YES ? trade.sellUserId : trade.buyUserId;
        
        // Winner gets ₹10 per share, platform takes 10% fee on profit
        const grossPayout = trade.executedQuantity * 10;
        const profit = trade.executedQuantity * (10 - trade.executedPrice);
        const platformFee = profit * CONSTANTS.PLATFORM_FEE;
        const netPayout = grossPayout - platformFee;
        
        await User.findByIdAndUpdate(winnerUserId, {
          $inc: { walletBalance: netPayout }
        });
        
        console.log(`🏆 Winner ${winnerUserId} gets ₹${netPayout} (₹${platformFee} platform fee)`);
      }
      
      // Update event status
      await Event.findByIdAndUpdate(eventId, {
        status: CONSTANTS.EVENT_STATUS.ENDED,
        result: result
      });
      
      console.log(`✅ Event ${eventId} settled successfully`);
      
    } catch (error) {
      console.error('Settlement error:', error);
      throw error;
    }
  }
}

export const simpleMatchingEngine = new SimpleMatchingEngine();
