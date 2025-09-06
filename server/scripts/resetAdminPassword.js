// File: d:\dev\project\server\scripts\resetAdminPassword.js

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import connectDB from '../config/database.js';
import User from '../models/User.js';

dotenv.config();

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com';

const resetAdminPassword = async () => {
  try {
    console.log('Connecting to the database...');
    await connectDB();
    console.log('✅ Database connected.');

    // Generate a new secure, random password
    const newPassword = crypto.randomBytes(8).toString('hex');
    console.log(`\nGenerated new password: ${newPassword}`);

    // Hash the new password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    console.log('Hashed the new password.');

    // Find the admin user or create a new one
    let adminUser = await User.findOne({ email: ADMIN_EMAIL });

    if (adminUser) {
      console.log(`Found existing admin user: ${adminUser.email}`);
      adminUser.password = hashedPassword;
      adminUser.role = 'admin'; // Ensure the role is admin
      await adminUser.save();
      console.log('✅ Successfully updated the admin password.');
    } else {
      console.log(`No admin user found with email ${ADMIN_EMAIL}. Creating a new one...`);
      adminUser = new User({
        firstName: 'Admin',
        lastName: 'User',
        email: ADMIN_EMAIL,
        password: hashedPassword,
        role: 'admin',
        isVerified: true, // Pre-verify the admin user
      });
      await adminUser.save();
      console.log('✅ Successfully created a new admin user.');
    }

    console.log('\n--- [IMPORTANT] ---');
    console.log(`The new password for ${ADMIN_EMAIL} is:`);
    console.log(`\n    ${newPassword}\n`);
    console.log('Please update your .env file with this new password.');
    console.log('---------------------\n');

  } catch (error) {
    console.error('❌ An error occurred during the admin password reset:', error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log('Database connection closed.');
  }
};

resetAdminPassword();
