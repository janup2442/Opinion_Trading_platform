import jwt from 'jsonwebtoken';

// Get JWT secret with fallback
const JWT_SECRET = process.env.JWT_SECRET || 'jwtSecret123@AnupJaiswal';

// JWT utility functions
export const jwtUtils = {
  // Generate JWT token
  generateToken: (userId, email) => {
    return jwt.sign(
      { 
        userId, 
        email,
        iat: Date.now() / 1000 
      },
      JWT_SECRET,
      { 
        expiresIn: process.env.JWT_EXPIRE || '7d',
        issuer: 'opinion-trading-platform'
      }
    );
  },

  // Verify JWT token
  verifyToken: (token) => {
    try {
      return jwt.verify(token, JWT_SECRET);
    } catch (error) {
      throw new Error('Invalid or expired token');
    }
  },

  // Generate refresh token (longer expiry)
  generateRefreshToken: (userId) => {
    return jwt.sign(
      { userId, type: 'refresh' },
      JWT_SECRET,
      { 
        expiresIn: '30d',
        issuer: 'opinion-trading-platform'
      }
    );
  },

  // Extract token from request header
  extractTokenFromHeader: (authHeader) => {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    return authHeader.substring(7); // Remove 'Bearer ' prefix
  },

  // Generate password reset token
  generateResetToken: () => {
    return jwt.sign(
      { 
        type: 'password-reset',
        timestamp: Date.now()
      },
      JWT_SECRET,
      { expiresIn: '1h' }
    );
  }
};

// Response helper functions
export const responseUtils = {
  // Success response
  success: (res, message = 'Success', data = null, statusCode = 200) => {
    return res.status(statusCode).json({
      success: true,
      message,
      data,
      timestamp: new Date().toISOString()
    });
  },

  // Error response
  error: (res, message = 'Internal Server Error', statusCode = 500, errors = null) => {
    return res.status(statusCode).json({
      success: false,
      message,
      errors,
      timestamp: new Date().toISOString()
    });
  },

  // Validation error response
  validationError: (res, errors) => {
    return res.status(400).json({
      success: false,
      message: 'Validation Error',
      errors,
      timestamp: new Date().toISOString()
    });
  },

  // Unauthorized response
  unauthorized: (res, message = 'Unauthorized access') => {
    return res.status(401).json({
      success: false,
      message,
      timestamp: new Date().toISOString()
    });
  },

  // Forbidden response
  forbidden: (res, message = 'Access forbidden') => {
    return res.status(403).json({
      success: false,
      message,
      timestamp: new Date().toISOString()
    });
  },

  // Not found response
  notFound: (res, message = 'Resource not found') => {
    return res.status(404).json({
      success: false,
      message,
      timestamp: new Date().toISOString()
    });
  }
};

// Validation helper functions
export const validationUtils = {
  // Validate email format
  isValidEmail: (email) => {
    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
    return emailRegex.test(email);
  },

  // Validate password strength
  isValidPassword: (password) => {
    // At least 6 characters, at least one letter and one number
    const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d@$!%*#?&]{6,}$/;
    return passwordRegex.test(password);
  },

  // Validate name (only letters and spaces)
  isValidName: (name) => {
    const nameRegex = /^[a-zA-Z\s]{2,50}$/;
    return nameRegex.test(name);
  },

  // Sanitize input
  sanitizeString: (str) => {
    if (typeof str !== 'string') return str;
    return str.trim().replace(/[<>]/g, '');
  }
};

export default { jwtUtils, responseUtils, validationUtils };
