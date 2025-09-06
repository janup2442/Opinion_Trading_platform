import express from 'express';
import passport from '../config/passport.js';
import User from '../models/User.js';
import { jwtUtils, responseUtils } from '../utils/helpers.js';
import { validation, customValidation } from '../middleware/validation.js';
import { authenticateToken, authRateLimit } from '../middleware/auth.js';

const router = express.Router();

// Apply rate limiting to authentication routes
const authLimiter = authRateLimit(5, 15 * 60 * 1000); // 5 attempts per 15 minutes

// @route   POST /api/auth/register
// @desc    Register new user with email/password
// @access  Public
router.post('/register', 
  authLimiter,
  validation.register,
  customValidation.checkEmailExists,
  async (req, res) => {
    try {
      const { firstName, lastName, email, password } = req.body;

      // Create new user
      const newUser = new User({
        firstName,
        lastName,
        email,
        password,
        walletBalance: process.env.SIGNUP_BONUS || 1001 // ₹1001 signup bonus
      });

      await newUser.save();

      // Generate JWT token
      const token = jwtUtils.generateToken(newUser._id, newUser.email);
      const refreshToken = jwtUtils.generateRefreshToken(newUser._id);

      // Remove password from response
      const userResponse = newUser.toObject();
      delete userResponse.password;

      console.log(`✅ New user registered: ${email}`);

      return responseUtils.success(res, 'Registration successful', {
        user: userResponse,
        token,
        refreshToken
      }, 201);

    } catch (error) {
      console.error('Registration error:', error);
      
      if (error.code === 11000) {
        return responseUtils.error(res, 'Email is already registered', 400);
      }
      
      return responseUtils.error(res, 'Registration failed. Please try again.');
    }
  }
);

// @route   POST /api/auth/login
// @desc    Login user with email/password
// @access  Public
router.post('/login', 
  authLimiter,
  validation.login,
  async (req, res) => {
    try {
      const { email, password } = req.body;

      // Find user by email
      const user = await User.findByEmail(email);
      
      if (!user) {
        return responseUtils.error(res, 'Invalid email or password', 401);
      }

      // Check if account is locked
      if (user.isLocked) {
        return responseUtils.forbidden(res, 'Account is temporarily locked due to too many failed login attempts');
      }

      if (!user.isActive) {
        return responseUtils.forbidden(res, 'Account is deactivated');
      }

      // Check password
      const isPasswordCorrect = await user.comparePassword(password);
      
      if (!isPasswordCorrect) {
        // Increment failed login attempts
        await user.incLoginAttempts();
        return responseUtils.error(res, 'Invalid email or password', 401);
      }

      // Reset login attempts on successful login
      if (user.loginAttempts > 0) {
        await user.resetLoginAttempts();
      }

      // Update last login
      user.lastLogin = new Date();
      await user.save();

      // Generate JWT tokens
      const token = jwtUtils.generateToken(user._id, user.email);
      const refreshToken = jwtUtils.generateRefreshToken(user._id);

      // Remove password from response
      const userResponse = user.toObject();
      delete userResponse.password;

      console.log(`✅ User logged in: ${email}`);

      return responseUtils.success(res, 'Login successful', {
        user: userResponse,
        token,
        refreshToken
      });

    } catch (error) {
      console.error('Login error:', error);
      return responseUtils.error(res, 'Login failed. Please try again.');
    }
  }
);

// @route   GET /api/auth/google
// @desc    Google OAuth login
// @access  Public
router.get('/google',
  passport.authenticate('google', {
    scope: ['profile', 'email']
  })
);

// @route   GET /api/auth/google/callback
// @desc    Google OAuth callback
// @access  Public
router.get('/google/callback',
  passport.authenticate('google', { session: false }),
  async (req, res) => {
    try {
      const user = req.user;

      // Generate JWT tokens
      const token = jwtUtils.generateToken(user._id, user.email);
      const refreshToken = jwtUtils.generateRefreshToken(user._id);

      // In production, redirect to frontend with tokens
      if (process.env.NODE_ENV === 'production') {
        const frontendURL = process.env.FRONTEND_URL || 'http://localhost:3000';
        return res.redirect(`${frontendURL}/auth/success?token=${token}&refresh=${refreshToken}`);
      }

      // In development, return JSON response
      const userResponse = user.toObject();
      delete userResponse.password;

      return responseUtils.success(res, 'Google login successful', {
        user: userResponse,
        token,
        refreshToken
      });

    } catch (error) {
      console.error('Google callback error:', error);
      return responseUtils.error(res, 'Google authentication failed');
    }
  }
);

// @route   GET /api/auth/profile
// @desc    Get current user profile
// @access  Private
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    // User is already attached to req by authenticateToken middleware
    const userResponse = req.user.toObject();
    delete userResponse.password;

    return responseUtils.success(res, 'Profile retrieved successfully', {
      user: userResponse
    });

  } catch (error) {
    console.error('Get profile error:', error);
    return responseUtils.error(res, 'Failed to retrieve profile');
  }
});

// @route   PUT /api/auth/profile
// @desc    Update user profile
// @access  Private
router.put('/profile', 
  authenticateToken,
  validation.updateProfile,
  async (req, res) => {
    try {
      const userId = req.user._id;
      const updates = req.body;

      const updatedUser = await User.findByIdAndUpdate(
        userId, 
        updates, 
        { new: true, runValidators: true }
      ).select('-password');

      if (!updatedUser) {
        return responseUtils.notFound(res, 'User not found');
      }

      console.log(`✅ Profile updated for user: ${updatedUser.email}`);

      return responseUtils.success(res, 'Profile updated successfully', {
        user: updatedUser
      });

    } catch (error) {
      console.error('Update profile error:', error);
      return responseUtils.error(res, 'Failed to update profile');
    }
  }
);

// @route   POST /api/auth/change-password
// @desc    Change user password
// @access  Private
router.post('/change-password',
  authenticateToken,
  validation.changePassword,
  async (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body;
      const user = await User.findById(req.user._id);

      if (!user) {
        return responseUtils.notFound(res, 'User not found');
      }

      // Verify current password
      const isCurrentPasswordCorrect = await user.comparePassword(currentPassword);
      
      if (!isCurrentPasswordCorrect) {
        return responseUtils.error(res, 'Current password is incorrect', 400);
      }

      // Update password
      user.password = newPassword;
      await user.save();

      console.log(`✅ Password changed for user: ${user.email}`);

      return responseUtils.success(res, 'Password changed successfully');

    } catch (error) {
      console.error('Change password error:', error);
      return responseUtils.error(res, 'Failed to change password');
    }
  }
);

// @route   POST /api/auth/refresh-token
// @desc    Refresh access token
// @access  Public
router.post('/refresh-token', async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return responseUtils.error(res, 'Refresh token is required', 400);
    }

    // Verify refresh token
    const decoded = jwtUtils.verifyToken(refreshToken);
    
    if (decoded.type !== 'refresh') {
      return responseUtils.error(res, 'Invalid refresh token', 401);
    }

    // Find user
    const user = await User.findById(decoded.userId).select('-password');
    
    if (!user || !user.isActive || user.isLocked) {
      return responseUtils.error(res, 'User not found or inactive', 401);
    }

    // Generate new tokens
    const newToken = jwtUtils.generateToken(user._id, user.email);
    const newRefreshToken = jwtUtils.generateRefreshToken(user._id);

    return responseUtils.success(res, 'Token refreshed successfully', {
      token: newToken,
      refreshToken: newRefreshToken
    });

  } catch (error) {
    console.error('Refresh token error:', error);
    return responseUtils.error(res, 'Invalid or expired refresh token', 401);
  }
});

// @route   POST /api/auth/logout
// @desc    Logout user (invalidate token)
// @access  Private
router.post('/logout', authenticateToken, async (req, res) => {
  try {
    // In a production app, you might want to blacklist the token
    // For now, we'll just return success (client should discard the token)
    
    console.log(`✅ User logged out: ${req.user.email}`);
    
    return responseUtils.success(res, 'Logged out successfully');

  } catch (error) {
    console.error('Logout error:', error);
    return responseUtils.error(res, 'Logout failed');
  }
});

// @route   GET /api/auth/verify-token
// @desc    Verify if token is valid
// @access  Private
router.get('/verify-token', authenticateToken, (req, res) => {
  return responseUtils.success(res, 'Token is valid', {
    user: {
      id: req.user._id,
      email: req.user.email,
      fullName: req.user.fullName
    }
  });
});

export default router;
