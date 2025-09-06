import { jwtUtils, responseUtils } from '../utils/helpers.js';
import User from '../models/User.js';

// JWT Authentication Middleware
export const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = jwtUtils.extractTokenFromHeader(authHeader);

    if (!token) {
      return responseUtils.unauthorized(res, 'Access token is required');
    }

    // Verify token
    const decoded = jwtUtils.verifyToken(token);
    
    // Find user
    const user = await User.findById(decoded.userId).select('-password');
    
    if (!user) {
      return responseUtils.unauthorized(res, 'User not found');
    }

    if (!user.isActive) {
      return responseUtils.forbidden(res, 'Account is deactivated');
    }

    if (user.isLocked) {
      return responseUtils.forbidden(res, 'Account is temporarily locked');
    }

    // Add user to request object
    req.user = user;
    req.userId = user._id;
    
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return responseUtils.unauthorized(res, 'Invalid token');
    } else if (error.name === 'TokenExpiredError') {
      return responseUtils.unauthorized(res, 'Token expired');
    } else {
      console.error('Authentication error:', error);
      return responseUtils.error(res, 'Authentication failed');
    }
  }
};

// Optional Authentication Middleware (doesn't fail if no token)
export const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = jwtUtils.extractTokenFromHeader(authHeader);

    if (token) {
      const decoded = jwtUtils.verifyToken(token);
      const user = await User.findById(decoded.userId).select('-password');
      
      if (user && user.isActive && !user.isLocked) {
        req.user = user;
        req.userId = user._id;
      }
    }
    
    next();
  } catch (error) {
    // Silently ignore authentication errors for optional auth
    next();
  }
};

// Admin Authorization Middleware
export const requireAdmin = (req, res, next) => {
  if (!req.user) {
    return responseUtils.unauthorized(res, 'Authentication required');
  }
  
  if (req.user.role !== 'admin') {
    return responseUtils.forbidden(res, 'Admin access required');
  }
  
  next();
};

// Check user account status
export const checkAccountStatus = async (req, res, next) => {
  try {
    if (!req.user) {
      return next();
    }

    // Refresh user data to check current status
    const user = await User.findById(req.user._id);
    
    if (!user) {
      return responseUtils.unauthorized(res, 'User not found');
    }

    if (!user.isActive) {
      return responseUtils.forbidden(res, 'Account is deactivated');
    }

    if (user.isLocked) {
      const lockTimeRemaining = Math.ceil((user.lockUntil - Date.now()) / (1000 * 60));
      return responseUtils.forbidden(
        res, 
        `Account is locked for ${lockTimeRemaining} minutes due to too many failed login attempts`
      );
    }

    // Update req.user with fresh data
    req.user = user;
    next();
  } catch (error) {
    console.error('Account status check error:', error);
    return responseUtils.error(res, 'Failed to verify account status');
  }
};

// Rate limiting middleware for authentication endpoints
export const authRateLimit = (maxAttempts = 5, windowMs = 15 * 60 * 1000) => {
  const attempts = new Map();

  return (req, res, next) => {
    const identifier = req.ip + (req.body.email || '');
    const now = Date.now();
    
    if (!attempts.has(identifier)) {
      attempts.set(identifier, { count: 1, resetTime: now + windowMs });
      return next();
    }

    const attemptData = attempts.get(identifier);
    
    if (now > attemptData.resetTime) {
      attempts.set(identifier, { count: 1, resetTime: now + windowMs });
      return next();
    }

    if (attemptData.count >= maxAttempts) {
      const remainingTime = Math.ceil((attemptData.resetTime - now) / 1000 / 60);
      return responseUtils.error(
        res,
        `Too many authentication attempts. Try again in ${remainingTime} minutes`,
        429
      );
    }

    attemptData.count++;
    next();
  };
};

export default {
  authenticateToken,
  optionalAuth,
  requireAdmin,
  checkAccountStatus,
  authRateLimit
};
