// Response utility functions for consistent API responses

/**
 * Send a successful response
 * @param {Object} res - Express response object
 * @param {*} data - Data to send in response
 * @param {number} statusCode - HTTP status code (default: 200)
 */
export const sendSuccess = (res, data = {}, statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    status: statusCode,
    timestamp: new Date().toISOString(),
    ...data
  });
};

/**
 * Send an error response
 * @param {Object} res - Express response object
 * @param {string} message - Error message
 * @param {number} statusCode - HTTP status code (default: 400)
 * @param {*} details - Additional error details (optional)
 */
export const sendError = (res, message = 'An error occurred', statusCode = 400, details = null) => {
  const errorResponse = {
    success: false,
    status: statusCode,
    timestamp: new Date().toISOString(),
    error: {
      message
    }
  };

  // Add details if provided
  if (details) {
    errorResponse.error.details = details;
  }

  return res.status(statusCode).json(errorResponse);
};

/**
 * Send validation error response
 * @param {Object} res - Express response object
 * @param {Array|Object} validationErrors - Validation error details
 */
export const sendValidationError = (res, validationErrors) => {
  return sendError(res, 'Validation failed', 422, validationErrors);
};

/**
 * Send paginated response
 * @param {Object} res - Express response object
 * @param {Array} data - Array of data items
 * @param {Object} pagination - Pagination information
 * @param {number} statusCode - HTTP status code (default: 200)
 */
export const sendPaginatedResponse = (res, data, pagination, statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    status: statusCode,
    timestamp: new Date().toISOString(),
    data,
    pagination: {
      currentPage: pagination.currentPage,
      totalPages: pagination.totalPages,
      totalItems: pagination.totalItems,
      itemsPerPage: pagination.itemsPerPage,
      hasNextPage: pagination.hasNextPage,
      hasPrevPage: pagination.hasPrevPage
    }
  });
};

/**
 * Send authentication error response
 * @param {Object} res - Express response object
 * @param {string} message - Custom error message (optional)
 */
export const sendAuthError = (res, message = 'Authentication required') => {
  return sendError(res, message, 401);
};

/**
 * Send authorization error response
 * @param {Object} res - Express response object
 * @param {string} message - Custom error message (optional)
 */
export const sendForbiddenError = (res, message = 'Access forbidden') => {
  return sendError(res, message, 403);
};

/**
 * Send not found error response
 * @param {Object} res - Express response object
 * @param {string} resource - Resource type that was not found (optional)
 */
export const sendNotFoundError = (res, resource = 'Resource') => {
  return sendError(res, `${resource} not found`, 404);
};

/**
 * Send server error response
 * @param {Object} res - Express response object
 * @param {string} message - Custom error message (optional)
 * @param {*} details - Error details for development (optional)
 */
export const sendServerError = (res, message = 'Internal server error', details = null) => {
  // In development, include error details
  const errorDetails = process.env.NODE_ENV === 'development' ? details : null;
  return sendError(res, message, 500, errorDetails);
};

/**
 * Send rate limit error response
 * @param {Object} res - Express response object
 */
export const sendRateLimitError = (res) => {
  return sendError(res, 'Too many requests, please try again later', 429);
};

/**
 * Send maintenance mode response
 * @param {Object} res - Express response object
 */
export const sendMaintenanceResponse = (res) => {
  return sendError(res, 'Service temporarily unavailable for maintenance', 503);
};

// Export all functions as default object for backward compatibility
export default {
  sendSuccess,
  sendError,
  sendValidationError,
  sendPaginatedResponse,
  sendAuthError,
  sendForbiddenError,
  sendNotFoundError,
  sendServerError,
  sendRateLimitError,
  sendMaintenanceResponse
};
