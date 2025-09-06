import Joi from 'joi';
import { responseUtils } from '../utils/helpers.js';
import User from '../models/User.js';

// Validation schemas
const schemas = {
  // User registration validation
  register: Joi.object({
    firstName: Joi.string()
      .trim()
      .min(2)
      .max(50)
      .pattern(/^[a-zA-Z\s]+$/)
      .required()
      .messages({
        'string.pattern.base': 'First name should only contain letters and spaces',
        'string.min': 'First name must be at least 2 characters long',
        'string.max': 'First name must be less than 50 characters',
      }),
    
    lastName: Joi.string()
      .trim()
      .min(2)
      .max(50)
      .pattern(/^[a-zA-Z\s]+$/)
      .required()
      .messages({
        'string.pattern.base': 'Last name should only contain letters and spaces',
        'string.min': 'Last name must be at least 2 characters long',
        'string.max': 'Last name must be less than 50 characters',
      }),
    
    email: Joi.string()
      .trim()
      .email()
      .lowercase()
      .required()
      .messages({
        'string.email': 'Please provide a valid email address'
      }),
    
    password: Joi.string()
      .min(6)
      .max(128)
      .pattern(/^(?=.*[a-zA-Z])(?=.*\d)/)
      .required()
      .messages({
        'string.min': 'Password must be at least 6 characters long',
        'string.max': 'Password must be less than 128 characters',
        'string.pattern.base': 'Password must contain at least one letter and one number'
      }),
    
    confirmPassword: Joi.string()
      .valid(Joi.ref('password'))
      .required()
      .messages({
        'any.only': 'Passwords must match'
      })
  }),

  // Event creation validation
  createEvent: Joi.object({
    title: Joi.string()
      .trim()
      .min(5)
      .max(200)
      .required()
      .messages({
        'string.min': 'Event title must be at least 5 characters long',
        'string.max': 'Event title must be less than 200 characters'
      }),

    description: Joi.string()
      .trim()
      .min(10)
      .max(1000)
      .required()
      .messages({
        'string.min': 'Event description must be at least 10 characters long',
        'string.max': 'Event description must be less than 1000 characters'
      }),

    category: Joi.string()
      .valid('sports', 'politics', 'entertainment', 'business', 'technology', 'other')
      .required()
      .messages({
        'any.only': 'Category must be one of: sports, politics, entertainment, business, technology, other'
      }),

    startTime: Joi.date()
      .iso()
      .greater('now')
      .required()
      .messages({
        'date.greater': 'Event start time must be in the future'
      }),

    endTime: Joi.date()
      .iso()
      .greater(Joi.ref('startTime'))
      .required()
      .messages({
        'date.greater': 'Event end time must be after start time'
      }),

    tradingCutoff: Joi.date()
      .iso()
      .min(Joi.ref('startTime'))
      .max(Joi.ref('endTime'))
      .required()
      .messages({
        'date.min': 'Trading cutoff must be after or equal to start time',
        'date.max': 'Trading cutoff must be before or equal to end time'
      }),

    minimumOrderAmount: Joi.number()
      .min(0.5)
      .max(1000)
      .default(0.5),

    maximumOrderAmount: Joi.number()
      .min(0.5)
      .max(50000)
      .default(10000),

    tags: Joi.array()
      .items(Joi.string().trim().min(1).max(50))
      .max(10)
      .default([]),

    imageUrl: Joi.string()
      .uri()
      .allow(null, '')
      .default(null)
  }),

  // Event update validation
  updateEvent: Joi.object({
    title: Joi.string().trim().min(5).max(200),
    description: Joi.string().trim().min(10).max(1000),
    category: Joi.string().valid('sports', 'politics', 'entertainment', 'business', 'technology', 'other'),
    startTime: Joi.date().iso().greater('now'),
    endTime: Joi.date().iso(),
    tradingCutoff: Joi.date().iso(),
    minimumOrderAmount: Joi.number().min(0.5).max(1000),
    maximumOrderAmount: Joi.number().min(0.5).max(50000),
    tags: Joi.array().items(Joi.string().trim().min(1).max(50)).max(10),
    imageUrl: Joi.string().uri().allow(null, ''),
    isFeatured: Joi.boolean(),
    isVisible: Joi.boolean()
  }).min(1),

  // User login validation
  login: Joi.object({
    email: Joi.string()
      .trim()
      .email()
      .lowercase()
      .required()
      .messages({
        'string.email': 'Please provide a valid email address'
      }),
    
    password: Joi.string()
      .min(1)
      .required()
      .messages({
        'string.min': 'Password is required'
      })
  }),

  // Profile update validation
  updateProfile: Joi.object({
    firstName: Joi.string()
      .trim()
      .min(2)
      .max(50)
      .pattern(/^[a-zA-Z\s]+$/),
    
    lastName: Joi.string()
      .trim()
      .min(2)
      .max(50)
      .pattern(/^[a-zA-Z\s]+$/),
    
    bio: Joi.string()
      .trim()
      .max(500)
      .allow(''),
    
    avatar: Joi.string()
      .uri()
      .allow('', null),
    
    preferences: Joi.object({
      emailNotifications: Joi.boolean(),
      pushNotifications: Joi.boolean(),
      theme: Joi.string().valid('light', 'dark', 'auto'),
      language: Joi.string().valid('en', 'hi')
    })
  }).min(1),

  // Password change validation
  changePassword: Joi.object({
    currentPassword: Joi.string()
      .required()
      .messages({
        'string.empty': 'Current password is required'
      }),
    
    newPassword: Joi.string()
      .min(6)
      .max(128)
      .pattern(/^(?=.*[a-zA-Z])(?=.*\d)/)
      .required()
      .messages({
        'string.min': 'New password must be at least 6 characters long',
        'string.max': 'New password must be less than 128 characters',
        'string.pattern.base': 'New password must contain at least one letter and one number'
      }),
    
    confirmNewPassword: Joi.string()
      .valid(Joi.ref('newPassword'))
      .required()
      .messages({
        'any.only': 'Password confirmation must match new password'
      })
  })
};

// Validation middleware factory
const validation = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, { 
      abortEarly: false,
      stripUnknown: true 
    });
    
    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.context.key,
        message: detail.message
      }));
      return responseUtils.validationError(res, errors);
    }
    
    req.body = value;
    next();
  };
};

// Create validation middleware objects for specific schemas
const validationMiddleware = {
  register: validation(schemas.register),
  login: validation(schemas.login),
  updateProfile: validation(schemas.updateProfile),
  changePassword: validation(schemas.changePassword),
  createEvent: validation(schemas.createEvent),
  updateEvent: validation(schemas.updateEvent)
};

// Custom validation middleware
const customValidation = {
  // Validate user registration
  validateRegistration: validation(schemas.register),
  
  // Validate user login
  validateLogin: validation(schemas.login),
  
  // Validate profile update
  validateUpdateProfile: validation(schemas.updateProfile),
  
  // Validate password change
  validateChangePassword: validation(schemas.changePassword),
  
  // Check if email exists during registration
  checkEmailExists: async (req, res, next) => {
    try {
      const { email } = req.body;
      const existingUser = await User.findOne({ email });
      
      if (existingUser) {
        return responseUtils.error(res, 'Email is already registered', 400);
      }
      
      next();
    } catch (error) {
      return responseUtils.error(res, 'Validation failed');
    }
  },

  // Validate price step for trading
  validatePriceStep: (req, res, next) => {
    const { price } = req.body;
    
    if (price && price % 0.5 !== 0) {
      return responseUtils.error(res, 'Price must be in multiples of 0.5', 400);
    }
    
    next();
  },

  // Validate event creation
  validateEventCreation: async (req, res, next) => {
    try {
      const { error, value } = schemas.createEvent.validate(req.body, { 
        abortEarly: false,
        stripUnknown: true 
      });
      
      if (error) {
        const errorMessages = error.details.map(detail => detail.message);
        return responseUtils.error(res, errorMessages.join(', '), 400);
      }
      
      req.body = value;
      next();
    } catch (error) {
      return responseUtils.error(res, 'Event validation failed');
    }
  },

  // Validate event update
  validateEventUpdate: async (req, res, next) => {
    try {
      const { error, value } = schemas.updateEvent.validate(req.body, { 
        abortEarly: false,
        stripUnknown: true,
        allowUnknown: false
      });
      
      if (error) {
        const errorMessages = error.details.map(detail => detail.message);
        return responseUtils.error(res, errorMessages.join(', '), 400);
      }
      
      req.body = value;
      next();
    } catch (error) {
      return responseUtils.error(res, 'Event update validation failed');
    }
  },

  // Validate order amount
  validateOrderAmount: (req, res, next) => {
    const { quantity, price } = req.body;
    const totalAmount = quantity * price;
    
    const minAmount = parseFloat(process.env.MIN_TRADE_AMOUNT) || 0.5;
    const maxAmount = parseFloat(process.env.MAX_TRADE_AMOUNT) || 10000;
    
    if (totalAmount < minAmount) {
      return responseUtils.error(res, `Minimum order amount is ₹${minAmount}`, 400);
    }
    
    if (totalAmount > maxAmount) {
      return responseUtils.error(res, `Maximum order amount is ₹${maxAmount}`, 400);
    }
    
    next();
  }
};

export { validationMiddleware as validation, customValidation };

export default { validation: validationMiddleware, customValidation };

// Export individual validation functions for direct use
export const { 
  validateRegistration, 
  validateLogin, 
  validateUpdateProfile,
  validateEventCreation,
  validateEventUpdate 
} = customValidation;
