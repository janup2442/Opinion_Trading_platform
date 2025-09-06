// File: d:\dev\project\server\scripts\recalculateEvent.js

import axios from 'axios';
import dotenv from 'dotenv';

// Load environment variables from the .env file in the server directory
dotenv.config();

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:5000';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

/**
 * Logs in as an admin and returns the auth token.
 */
const getAuthToken = async () => {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set in your .env file.');
  }
  console.log(`Attempting to log in as admin: ${ADMIN_EMAIL}...`);
  try {
    const response = await axios.post(`${API_BASE_URL}/api/auth/login`, {
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
    });
    // The token might be in response.data.token or response.data.data.token
    const token = response.data.token || response.data.data?.token;
    if (!token) {
      throw new Error('Login successful, but no token was returned.');
    }
    console.log('✅ Login successful. Token received.');
    return token;
  } catch (error) {
    console.error('❌ Failed to log in as admin:', error.response?.data?.message || error.message);
    throw error;
  }
};

/**
 * Hits the recalculate endpoint for a given eventId.
 */
const recalculateEvent = async (token, eventId) => {
  console.log(`\nTriggering recalculation for Event ID: ${eventId}...`);
  try {
    const response = await axios.post(
      `${API_BASE_URL}/api/admin/events/${eventId}/recalculate`,
      {}, // Empty body for this POST request
      {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      }
    );
    console.log('✅ Recalculation successful!');
    console.log('Server response:', response.data.message);
    console.log('\n--- Updated Event Data ---');
    console.log(JSON.stringify(response.data.updatedEvent, null, 2));
    console.log('--------------------------');
  } catch (error) {
    console.error('❌ Failed to recalculate event:', error.response?.data?.message || error.message);
    throw error;
  }
};

/**
 * Main function to run the script.
 */
const run = async () => {
  const eventId = process.argv[2];
  if (!eventId) {
    console.error('❌ Please provide an Event ID as a command-line argument.');
    console.log('Usage: node scripts/recalculateEvent.js <your-event-id>');
    return;
  }

  try {
    const token = await getAuthToken();
    await recalculateEvent(token, eventId);
  } catch (error) {
    console.error('\nScript failed to complete.');
    process.exit(1);
  }
};

run();
