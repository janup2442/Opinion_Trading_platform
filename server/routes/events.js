import express from 'express';
import Event from '../models/Event.js';
import { authenticateToken } from '../middleware/auth.js';
import { validateEventCreation, validateEventUpdate } from '../middleware/validation.js';
import { CONSTANTS, HELPERS } from '../utils/constants.js';
import { sendSuccess, sendError } from '../utils/response.js';
import rateLimit from 'express-rate-limit';

const router = express.Router();

// Rate limiting for event routes
const eventRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // 50 requests per window
  message: { error: 'Too many requests from this IP' }
});

router.use(eventRateLimit);

// GET /api/events - Get all events with filtering and pagination
router.get('/', async (req, res) => {
  try {
    console.log('=== EVENTS API DEBUG ===');
    console.log('Query params:', req.query);
    
    const {
      status = 'all',
      category = 'all',
      featured = false,
      page = 1,
      limit = 20,
      search = '',
      sort = 'createdAt',
      order = 'desc'
    } = req.query;

    // Build filter query
    let filter = { isVisible: true };
    console.log('Filter:', filter);

    // Status filter
    if (status !== 'all') {
      filter.status = status;
    }

    // Category filter
    if (category !== 'all') {
      filter.category = category;
    }

    // Featured filter
    if (featured === 'true') {
      filter.isFeatured = true;
    }

    // Search filter
    if (search) {
      filter.$text = { $search: search };
    }

    console.log('Final filter:', filter);

    // Pagination
    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(50, Math.max(1, parseInt(limit)));
    const skip = (pageNum - 1) * limitNum;

    // Sort options
    const sortOrder = order === 'desc' ? -1 : 1;
    const sortObj = {};
    sortObj[sort] = sortOrder;

    console.log('About to execute query...');

    // Execute query
    const [events, totalCount] = await Promise.all([
      Event.find(filter)
        .populate('createdBy', 'firstName lastName email')
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Event.countDocuments(filter)
    ]);

    console.log('Query executed:');
    console.log('Events found:', events.length);
    console.log('Total count:', totalCount);
    
    if (events.length > 0) {
      console.log('First event title:', events[0].title);
    }

    // Calculate pagination info
    const totalPages = Math.ceil(totalCount / limitNum);
    const hasNextPage = pageNum < totalPages;
    const hasPrevPage = pageNum > 1;

    sendSuccess(res, {
      events,
      pagination: {
        currentPage: pageNum,
        totalPages,
        totalEvents: totalCount,
        hasNextPage,
        hasPrevPage,
        eventsPerPage: limitNum
      }
    });

  } catch (error) {
    console.error('Get events error:', error);
    sendError(res, CONSTANTS.MESSAGES.ERROR.SERVER_ERROR, 500);
  }
});

// GET /api/events/active - Get active trading events
router.get('/active', async (req, res) => {
  try {
    const events = await Event.findActiveEvents()
      .populate('createdBy', 'name email')
      .limit(20)
      .lean();

    sendSuccess(res, { events });
  } catch (error) {
    console.error('Get active events error:', error);
    sendError(res, CONSTANTS.MESSAGES.ERROR.SERVER_ERROR, 500);
  }
});

// GET /api/events/upcoming - Get upcoming events
router.get('/upcoming', async (req, res) => {
  try {
    const events = await Event.findUpcomingEvents()
      .populate('createdBy', 'name email')
      .limit(20)
      .lean();

    sendSuccess(res, { events });
  } catch (error) {
    console.error('Get upcoming events error:', error);
    sendError(res, CONSTANTS.MESSAGES.ERROR.SERVER_ERROR, 500);
  }
});

// GET /api/events/featured - Get featured events
router.get('/featured', async (req, res) => {
  try {
    const events = await Event.findFeaturedEvents()
      .populate('createdBy', 'name email')
      .limit(10)
      .lean();

    sendSuccess(res, { events });
  } catch (error) {
    console.error('Get featured events error:', error);
    sendError(res, CONSTANTS.MESSAGES.ERROR.SERVER_ERROR, 500);
  }
});

// GET /api/events/categories - Get events by category
router.get('/categories/:category', async (req, res) => {
  try {
    const { category } = req.params;
    
    // Validate category
    if (!Object.values(CONSTANTS.EVENT_CATEGORIES).includes(category)) {
      return sendError(res, 'Invalid category', 400);
    }

    const events = await Event.findByCategory(category)
      .populate('createdBy', 'name email')
      .limit(20)
      .lean();

    sendSuccess(res, { events, category });
  } catch (error) {
    console.error('Get events by category error:', error);
    sendError(res, CONSTANTS.MESSAGES.ERROR.SERVER_ERROR, 500);
  }
});

// GET /api/events/:id - Get single event details
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const event = await Event.findById(id)
      .populate('createdBy', 'name email')
      .populate('moderatedBy', 'name email')
      .populate('settledBy', 'name email');

    if (!event || !event.isVisible) {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.EVENT_NOT_FOUND, 404);
    }

    // Add calculated fields
    const eventData = event.toObject();
    eventData.canTrade = event.canTrade();
    eventData.timeRemaining = event.timeRemaining;
    eventData.tradingTimeRemaining = event.tradingTimeRemaining;
    eventData.yesProbability = event.yesProbability;
    eventData.noProbability = event.noProbability;
    eventData.activityLevel = event.activityLevel;

    sendSuccess(res, { event: eventData });

  } catch (error) {
    console.error('Get event details error:', error);
    if (error.kind === 'ObjectId') {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.EVENT_NOT_FOUND, 404);
    }
    sendError(res, CONSTANTS.MESSAGES.ERROR.SERVER_ERROR, 500);
  }
});

// POST /api/events - Create new event (ADMIN ONLY)
router.post('/', authenticateToken, (req, res, next) => {
  if (req.user.role !== 'admin') {
    return sendError(res, 'Only administrators can create events', 403);
  }
  next();
}, validateEventCreation, async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      startTime,
      endTime,
      tradingCutoff,
      minimumOrderAmount,
      maximumOrderAmount,
      tags,
      imageUrl
    } = req.body;

    // Validate timing
    const now = new Date();
    const start = new Date(startTime);
    const end = new Date(endTime);
    const cutoff = new Date(tradingCutoff);

    if (start <= now) {
      return sendError(res, 'Event start time must be in the future', 400);
    }

    if (end <= start) {
      return sendError(res, 'Event end time must be after start time', 400);
    }

    if (cutoff > end || cutoff < start) {
      return sendError(res, 'Trading cutoff must be between start and end time', 400);
    }

    // Create new event
    const eventData = {
      title: title.trim(),
      description: description.trim(),
      category,
      startTime: start,
      endTime: end,
      tradingCutoff: cutoff,
      createdBy: req.user.userId,
      minimumOrderAmount: minimumOrderAmount || CONSTANTS.PLATFORM.MIN_ORDER_AMOUNT,
      maximumOrderAmount: maximumOrderAmount || CONSTANTS.PLATFORM.MAX_ORDER_AMOUNT,
      tags: tags || [],
      imageUrl: imageUrl || null
    };

    const newEvent = new Event(eventData);
    await newEvent.save();

    // Populate creator info
    await newEvent.populate('createdBy', 'name email');

    sendSuccess(res, {
      message: CONSTANTS.MESSAGES.SUCCESS.EVENT_CREATED,
      event: newEvent
    }, 201);

  } catch (error) {
    console.error('Create event error:', error);
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return sendError(res, errors.join(', '), 400);
    }
    sendError(res, CONSTANTS.MESSAGES.ERROR.SERVER_ERROR, 500);
  }
});

// PUT /api/events/:id - Update event (authentication required)
router.put('/:id', authenticateToken, validateEventUpdate, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const event = await Event.findById(id);
    if (!event) {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.EVENT_NOT_FOUND, 404);
    }

    // Check if user can edit this event (creator or admin)
    if (event.createdBy.toString() !== req.user.userId && req.user.role !== 'admin') {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.UNAUTHORIZED, 403);
    }

    // Don't allow updates to active/ended events
    if (event.status !== CONSTANTS.EVENT_STATUS.UPCOMING) {
      return sendError(res, 'Cannot update events that are not upcoming', 400);
    }

    // Update allowed fields
    const allowedUpdates = [
      'title', 'description', 'category', 'startTime', 'endTime', 
      'tradingCutoff', 'minimumOrderAmount', 'maximumOrderAmount', 
      'tags', 'imageUrl', 'isFeatured', 'isVisible'
    ];

    allowedUpdates.forEach(field => {
      if (updates[field] !== undefined) {
        event[field] = updates[field];
      }
    });

    await event.save();
    await event.populate('createdBy', 'name email');

    sendSuccess(res, {
      message: 'Event updated successfully',
      event
    });

  } catch (error) {
    console.error('Update event error:', error);
    if (error.kind === 'ObjectId') {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.EVENT_NOT_FOUND, 404);
    }
    if (error.name === 'ValidationError') {
      const errors = Object.values(error.errors).map(err => err.message);
      return sendError(res, errors.join(', '), 400);
    }
    sendError(res, CONSTANTS.MESSAGES.ERROR.SERVER_ERROR, 500);
  }
});

// PATCH /api/events/:id/prices - Update event prices (admin only)
router.patch('/:id/prices', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { yesPrice } = req.body;

    // Validate admin access
    if (req.user.role !== 'admin') {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.UNAUTHORIZED, 403);
    }

    // Validate price
    if (!HELPERS.isValidPrice(yesPrice)) {
      return sendError(res, 'Invalid price format', 400);
    }

    const event = await Event.findById(id);
    if (!event) {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.EVENT_NOT_FOUND, 404);
    }

    // Update prices
    await event.updatePrices(yesPrice);

    sendSuccess(res, {
      message: CONSTANTS.MESSAGES.SUCCESS.PRICE_UPDATED,
      event: {
        id: event._id,
        yesPrice: event.yesPrice,
        noPrice: event.noPrice,
        yesProbability: event.yesProbability,
        noProbability: event.noProbability
      }
    });

  } catch (error) {
    console.error('Update prices error:', error);
    if (error.kind === 'ObjectId') {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.EVENT_NOT_FOUND, 404);
    }
    sendError(res, CONSTANTS.MESSAGES.ERROR.SERVER_ERROR, 500);
  }
});

// PATCH /api/events/:id/status - Update event status (admin only)
router.patch('/:id/status', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    // Validate admin access
    if (req.user.role !== 'admin') {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.UNAUTHORIZED, 403);
    }

    // Validate status
    if (!Object.values(CONSTANTS.EVENT_STATUS).includes(status)) {
      return sendError(res, 'Invalid status', 400);
    }

    const event = await Event.findById(id);
    if (!event) {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.EVENT_NOT_FOUND, 404);
    }

    event.status = status;
    await event.save();

    sendSuccess(res, {
      message: 'Event status updated successfully',
      event: {
        id: event._id,
        status: event.status
      }
    });

  } catch (error) {
    console.error('Update status error:', error);
    if (error.kind === 'ObjectId') {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.EVENT_NOT_FOUND, 404);
    }
    sendError(res, CONSTANTS.MESSAGES.ERROR.SERVER_ERROR, 500);
  }
});

// DELETE /api/events/:id - Delete event (admin only)
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Validate admin access
    if (req.user.role !== 'admin') {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.UNAUTHORIZED, 403);
    }

    const event = await Event.findById(id);
    if (!event) {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.EVENT_NOT_FOUND, 404);
    }

    // Soft delete - just hide the event
    event.isVisible = false;
    await event.save();

    sendSuccess(res, {
      message: 'Event deleted successfully'
    });

  } catch (error) {
    console.error('Delete event error:', error);
    if (error.kind === 'ObjectId') {
      return sendError(res, CONSTANTS.MESSAGES.ERROR.EVENT_NOT_FOUND, 404);
    }
    sendError(res, CONSTANTS.MESSAGES.ERROR.SERVER_ERROR, 500);
  }
});

export default router;
